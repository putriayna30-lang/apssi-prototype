CREATE TABLE public.notifications (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	recipient_user_id uuid NOT NULL,
	created_by uuid NOT NULL,
	type text NOT NULL CHECK (type IN (
		'NOTIF_PARENT_CLAIM_APPROVED',
		'NOTIF_SCOUT_CONTACT_REQUEST',
		'NOTIF_KTA_STATUS_CHANGED',
		'NOTIF_FINE_DUE_WARNING'
	)),
	title text NOT NULL,
	message text NOT NULL,
	action_url text,
	metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX notifications_recipient_created_at_idx
	ON public.notifications (recipient_user_id, created_at DESC);
CREATE UNIQUE INDEX notifications_recipient_type_source_idx
	ON public.notifications (recipient_user_id, type, (metadata ->> 'source_id'))
	WHERE metadata ? 'source_id';

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.notifications TO authenticated;
GRANT ALL ON TABLE public.notifications TO service_role;

CREATE POLICY "Recipients read their notifications"
	ON public.notifications FOR SELECT TO authenticated
	USING (recipient_user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.dispatch_notification(
	p_recipient_user_id uuid,
	p_type text,
	p_title text,
	p_message text,
	p_action_url text DEFAULT NULL,
	p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_actor_id uuid := auth.uid();
	v_source_id uuid;
	v_player_id uuid;
	v_club_id uuid;
	v_notification_id uuid;
	v_request_scout_id uuid;
BEGIN
	IF v_actor_id IS NULL OR p_recipient_user_id IS NULL
		OR p_type NOT IN (
			'NOTIF_PARENT_CLAIM_APPROVED',
			'NOTIF_SCOUT_CONTACT_REQUEST',
			'NOTIF_KTA_STATUS_CHANGED',
			'NOTIF_FINE_DUE_WARNING'
		)
		OR NULLIF(btrim(p_title), '') IS NULL
		OR NULLIF(btrim(p_message), '') IS NULL THEN
		RAISE EXCEPTION 'Data notifikasi tidak valid' USING ERRCODE = '22023';
	END IF;

	v_source_id := NULLIF(p_metadata ->> 'source_id', '')::uuid;
	IF v_source_id IS NULL THEN
		RAISE EXCEPTION 'ID sumber notifikasi wajib diisi' USING ERRCODE = '22023';
	END IF;

	IF p_type = 'NOTIF_PARENT_CLAIM_APPROVED' THEN
		SELECT p.id, p.club_id INTO v_player_id, v_club_id
		FROM public.parent_link_claims AS claim
		JOIN public.players AS p ON p.id = claim.player_id
		WHERE claim.id = v_source_id
			AND claim.claimant_user_id = p_recipient_user_id
			AND claim.status = 'approved';
		IF v_player_id IS NULL OR NOT EXISTS (
			SELECT 1 FROM public.club_members AS member
			WHERE member.user_id = v_actor_id
				AND member.club_id = v_club_id
				AND member.role = 'admin'
		) THEN
			RAISE EXCEPTION 'Aktor tidak berwenang mengirim notifikasi klaim ini' USING ERRCODE = '42501';
		END IF;
	ELSIF p_type = 'NOTIF_SCOUT_CONTACT_REQUEST' THEN
		SELECT request.player_id, request.scout_user_id
		INTO v_player_id, v_request_scout_id
		FROM public.scout_contact_requests AS request
		WHERE request.id = v_source_id AND request.status = 'pending';
		IF v_player_id IS NULL OR v_actor_id NOT IN (p_recipient_user_id, v_request_scout_id)
			OR NOT EXISTS (
				SELECT 1 FROM public.player_links AS link
				WHERE link.player_id = v_player_id
					AND link.user_id = p_recipient_user_id
					AND link.relation = 'parent'
			) THEN
			RAISE EXCEPTION 'Notifikasi permintaan kontak tidak valid' USING ERRCODE = '42501';
		END IF;
	ELSIF p_type = 'NOTIF_KTA_STATUS_CHANGED' THEN
		IF NOT public.has_role(v_actor_id, 'admin'::public.app_role)
			OR NOT EXISTS (
				SELECT 1 FROM public.coach_apssi_profiles AS profile
				WHERE profile.id = v_source_id
					AND profile.coach_user_id = p_recipient_user_id
					AND profile.registration_status IN ('registered', 'rejected')
			) THEN
			RAISE EXCEPTION 'Aktor tidak berwenang mengirim notifikasi KTA ini' USING ERRCODE = '42501';
		END IF;
	ELSIF p_type = 'NOTIF_FINE_DUE_WARNING' THEN
		SELECT invoice.player_id, invoice.club_id INTO v_player_id, v_club_id
		FROM public.invoices AS invoice
		WHERE invoice.id = v_source_id
			AND invoice.category = 'denda_kartu'
			AND invoice.status = 'pending'
			AND invoice.due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 7;
		IF v_player_id IS NULL OR NOT EXISTS (
			SELECT 1 FROM public.club_members AS member
			WHERE member.user_id = v_actor_id
				AND member.club_id = v_club_id
				AND member.role IN ('admin', 'owner', 'staff')
		) OR NOT EXISTS (
			SELECT 1 FROM public.player_links AS link
			WHERE link.player_id = v_player_id
				AND link.user_id = p_recipient_user_id
				AND link.relation = 'parent'
		) THEN
			RAISE EXCEPTION 'Denda belum dekat jatuh tempo atau aktor tidak berwenang' USING ERRCODE = '42501';
		END IF;
	END IF;

	INSERT INTO public.notifications (
		recipient_user_id, created_by, type, title, message, action_url, metadata
	) VALUES (
		p_recipient_user_id, v_actor_id, p_type, btrim(p_title), btrim(p_message),
		p_action_url, coalesce(p_metadata, '{}'::jsonb)
	)
	ON CONFLICT DO NOTHING
	RETURNING id INTO v_notification_id;

	IF v_notification_id IS NULL THEN
		SELECT notification.id INTO v_notification_id
		FROM public.notifications AS notification
		WHERE notification.recipient_user_id = p_recipient_user_id
			AND notification.type = p_type
			AND notification.metadata ->> 'source_id' = v_source_id::text;
	END IF;

	RETURN v_notification_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_fine_notification_recipients(p_invoice_id uuid)
RETURNS TABLE (recipient_user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_actor_id uuid := auth.uid();
	v_player_id uuid;
	v_club_id uuid;
BEGIN
	SELECT invoice.player_id, invoice.club_id INTO v_player_id, v_club_id
	FROM public.invoices AS invoice
	WHERE invoice.id = p_invoice_id
		AND invoice.category = 'denda_kartu'
		AND invoice.status = 'pending'
		AND invoice.due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 7;

	IF v_actor_id IS NULL OR v_player_id IS NULL OR NOT EXISTS (
		SELECT 1 FROM public.club_members AS member
		WHERE member.user_id = v_actor_id
			AND member.club_id = v_club_id
			AND member.role IN ('admin', 'owner', 'staff')
	) THEN
		RAISE EXCEPTION 'Tagihan tidak memenuhi syarat peringatan atau akses ditolak' USING ERRCODE = '42501';
	END IF;

	RETURN QUERY
	SELECT link.user_id
	FROM public.player_links AS link
	WHERE link.player_id = v_player_id AND link.relation = 'parent';
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_notification(uuid, text, text, text, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_fine_notification_recipients(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_notification(uuid, text, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_fine_notification_recipients(uuid) TO authenticated;
