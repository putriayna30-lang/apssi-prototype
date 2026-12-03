ALTER TABLE public.scout_contact_requests
	ADD COLUMN IF NOT EXISTS guardian_contact_email text;

ALTER TABLE public.scout_contact_requests
	DROP CONSTRAINT IF EXISTS scout_contact_requests_guardian_contact_approved_check;
ALTER TABLE public.scout_contact_requests
	ADD CONSTRAINT scout_contact_requests_guardian_contact_approved_check
	CHECK (guardian_contact_email IS NULL OR status = 'approved');

REVOKE SELECT ON TABLE public.scout_contact_requests FROM authenticated;
GRANT SELECT (id, scout_user_id, player_id, purpose, message, status, created_at, responded_at, guardian_contact_email)
	ON TABLE public.scout_contact_requests TO authenticated;
REVOKE UPDATE (status, response_note, responded_at)
	ON TABLE public.scout_contact_requests FROM authenticated;

DROP POLICY IF EXISTS "Scouts and linked parents read contact requests"
	ON public.scout_contact_requests;
CREATE POLICY "Verified scouts and linked parents read contact requests"
	ON public.scout_contact_requests FOR SELECT TO authenticated
	USING (
		(
			scout_user_id = (SELECT auth.uid())
			AND EXISTS (
				SELECT 1 FROM public.scout_profiles AS sp
				WHERE sp.user_id = (SELECT auth.uid())
					AND sp.verification_status = 'verified'
			)
		)
		OR EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = scout_contact_requests.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	);

CREATE OR REPLACE FUNCTION public.get_parent_scout_contact_requests(p_player_id uuid)
RETURNS TABLE (
	request_id uuid,
	player_id uuid,
	scout_name text,
	scout_organization text,
	scout_license_number text,
	scout_verified boolean,
	purpose text,
	message text,
	status text,
	created_at timestamptz,
	responded_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
	SELECT scr.id,
		scr.player_id,
		CASE WHEN sp.verification_status = 'verified' THEN sp.full_name ELSE 'Scout tidak terverifikasi' END,
		CASE WHEN sp.verification_status = 'verified' THEN sp.organization_name ELSE 'Organisasi tidak tersedia' END,
		CASE WHEN sp.verification_status = 'verified' THEN sp.license_number ELSE NULL END,
		coalesce(sp.verification_status = 'verified', false),
		scr.purpose,
		scr.message,
		scr.status,
		scr.created_at,
		scr.responded_at
	FROM public.scout_contact_requests AS scr
	LEFT JOIN public.scout_profiles AS sp ON sp.user_id = scr.scout_user_id
	WHERE scr.player_id = p_player_id
		AND (SELECT auth.uid()) IS NOT NULL
		AND EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = scr.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	ORDER BY scr.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_parent_scout_contact_requests(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_parent_scout_contact_requests(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_scout_contact(
	p_request_id uuid,
	p_status text,
	p_note text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_user_id uuid := auth.uid();
	v_guardian_email text;
BEGIN
	IF v_user_id IS NULL OR p_status IS NULL OR p_status NOT IN ('approved', 'rejected') THEN
		RAISE EXCEPTION 'A linked parent and a valid response status are required'
			USING ERRCODE = '22023';
	END IF;

	IF p_status = 'approved' THEN
		SELECT u.email INTO v_guardian_email
		FROM auth.users AS u
		WHERE u.id = v_user_id;
	END IF;

	UPDATE public.scout_contact_requests AS scr
	SET status = p_status,
		response_note = nullif(btrim(p_note), ''),
		guardian_contact_email = CASE WHEN p_status = 'approved' THEN v_guardian_email ELSE NULL END,
		responded_at = now()
	WHERE scr.id = p_request_id
		AND scr.status = 'pending'
		AND EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = scr.player_id
				AND pl.user_id = v_user_id
				AND pl.relation = 'parent'
		)
		AND (
			p_status = 'rejected'
			OR EXISTS (
				SELECT 1 FROM public.scout_profiles AS sp
				WHERE sp.user_id = scr.scout_user_id
					AND sp.verification_status = 'verified'
			)
		);

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Contact request not found, already answered, not linked to this parent, or scout is not verified'
			USING ERRCODE = '42501';
	END IF;
END;
$$;
