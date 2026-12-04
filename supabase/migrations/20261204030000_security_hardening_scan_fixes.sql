-- Security hardening from deep scan findings

DROP POLICY IF EXISTS "Club members read assessments" ON public.player_assessments;
DROP POLICY IF EXISTS "Club coaches and linked parents read assessments" ON public.player_assessments;
CREATE POLICY "Club coaches and linked parents read assessments" ON public.player_assessments
FOR SELECT TO authenticated
USING (
	EXISTS (
		SELECT 1 FROM public.players AS p
		WHERE p.id = player_assessments.player_id
			AND (
				public.is_club_member(p.club_id, 'coach')
				OR public.is_club_member(p.club_id, 'admin')
				OR public.is_club_member(p.club_id, 'owner')
				OR EXISTS (
					SELECT 1 FROM public.player_links AS pl
					WHERE pl.player_id = p.id
						AND pl.user_id = (SELECT auth.uid())
						AND pl.relation IN ('parent', 'guardian')
				)
			)
	)
);

DROP POLICY IF EXISTS "Club members read training attendance" ON public.training_attendance;
DROP POLICY IF EXISTS "Linked accounts read attendance" ON public.training_attendance;
DROP POLICY IF EXISTS "Organizers read training attendance" ON public.training_attendance;
CREATE POLICY "Club members read training attendance" ON public.training_attendance
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.players p JOIN public.training_sessions s ON s.id = training_attendance.session_id
  WHERE p.id = training_attendance.player_id AND p.club_id = s.club_id
		AND (
			public.is_club_member(s.club_id, 'admin')
			OR public.is_club_member(s.club_id, 'owner')
			OR public.is_club_member(s.club_id, 'coach')
			OR EXISTS (
				SELECT 1 FROM public.player_links AS pl
				WHERE pl.player_id = p.id
					AND pl.user_id = (SELECT auth.uid())
					AND pl.relation IN ('parent', 'guardian')
			)
		)
));

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT auth.uid() IS NOT NULL AND _user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_coach(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT auth.uid() IS NOT NULL AND _user_id = auth.uid()
    AND (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role::text = 'coach')
      OR EXISTS (SELECT 1 FROM public.club_members WHERE user_id = _user_id AND role = 'coach'))
$$;
REVOKE EXECUTE ON FUNCTION public.is_coach(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_coach(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_linked_to_club(_user_id uuid, _club_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT auth.uid() IS NOT NULL AND _user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.player_links l JOIN public.players p ON p.id = l.player_id
                WHERE l.user_id = _user_id AND p.club_id = _club_id)
$$;
REVOKE EXECUTE ON FUNCTION public.is_linked_to_club(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_linked_to_club(uuid, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Coach or club staff update match evaluations" ON public.match_evaluations;
CREATE POLICY "Coach or club staff update match evaluations" ON public.match_evaluations
FOR UPDATE TO authenticated
USING (
	(coach_id = (SELECT auth.uid()) AND public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'coach'))
	OR public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'admin')
	OR public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'owner')
	OR public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'staff'))
WITH CHECK (
       (
	       (coach_id = (SELECT auth.uid()) AND public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'coach'))
	       OR public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'admin')
	       OR public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'owner')
	       OR public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'staff')
       )
       AND EXISTS (
	       SELECT 1 FROM public.match_lineups AS ml
	       WHERE ml.match_id = match_evaluations.match_id
		       AND ml.player_id = match_evaluations.player_id
       )
);

DROP POLICY IF EXISTS "Coach or club staff insert match evaluations" ON public.match_evaluations;
CREATE POLICY "Coach or club staff insert match evaluations" ON public.match_evaluations
FOR INSERT TO authenticated
WITH CHECK (
  coach_id = (SELECT auth.uid())
  AND (public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'coach')
    OR public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'admin')
    OR public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'owner')
    OR public.is_club_member((SELECT p.club_id FROM public.players p WHERE p.id = match_evaluations.player_id), 'staff'))
  AND EXISTS (SELECT 1 FROM public.match_lineups ml WHERE ml.match_id = match_evaluations.match_id AND ml.player_id = match_evaluations.player_id));

REVOKE ALL ON FUNCTION public.upsert_match_evaluations(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_match_evaluations(jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.upsert_match_evaluations(p_evaluations jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
	v_uid uuid := auth.uid();
	v_item jsonb;
	v_count integer := 0;
	v_match_id uuid;
	v_player_id uuid;
	v_club_id uuid;
BEGIN
	IF v_uid IS NULL THEN
		RAISE EXCEPTION 'Only coach or club staff may save match evaluations' USING ERRCODE = '42501';
	END IF;
	IF p_evaluations IS NULL OR jsonb_typeof(p_evaluations) <> 'array' THEN
		RAISE EXCEPTION 'Evaluations must be a JSON array' USING ERRCODE = '22023';
	END IF;
	FOR v_item IN SELECT * FROM jsonb_array_elements(p_evaluations) LOOP
		v_match_id := (v_item->>'match_id')::uuid;
		v_player_id := (v_item->>'player_id')::uuid;
		IF v_match_id IS NULL OR v_player_id IS NULL THEN RAISE EXCEPTION 'match_id and player_id are required' USING ERRCODE = '22023'; END IF;
		SELECT p.club_id INTO v_club_id FROM public.players AS p WHERE p.id = v_player_id;
		IF v_club_id IS NULL THEN RAISE EXCEPTION 'Player not found' USING ERRCODE = 'P0002'; END IF;
		IF NOT (public.is_club_member(v_club_id, 'coach') OR public.is_club_member(v_club_id, 'admin') OR public.is_club_member(v_club_id, 'owner') OR public.is_club_member(v_club_id, 'staff')) THEN
			RAISE EXCEPTION 'Not authorized for this player club' USING ERRCODE = '42501';
		END IF;
		IF NOT EXISTS (SELECT 1 FROM public.match_lineups AS ml WHERE ml.match_id = v_match_id AND ml.player_id = v_player_id) THEN
			RAISE EXCEPTION 'Player is not in match lineup' USING ERRCODE = 'P0001';
		END IF;
		INSERT INTO public.match_evaluations (match_id, player_id, coach_id, technique_rating, tactics_rating, physical_rating, mental_rating, coach_notes, strengths, improvements)
		VALUES (v_match_id, v_player_id, v_uid,
			NULLIF(v_item->>'technique_rating', '')::integer, NULLIF(v_item->>'tactics_rating', '')::integer,
			NULLIF(v_item->>'physical_rating', '')::integer, NULLIF(v_item->>'mental_rating', '')::integer,
			NULLIF(v_item->>'coach_notes', ''),
			COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_item->'strengths', '[]'::jsonb))), '{}'),
			COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_item->'improvements', '[]'::jsonb))), '{}'))
		ON CONFLICT (match_id, player_id) DO UPDATE SET
			coach_id = EXCLUDED.coach_id, technique_rating = EXCLUDED.technique_rating, tactics_rating = EXCLUDED.tactics_rating,
			physical_rating = EXCLUDED.physical_rating, mental_rating = EXCLUDED.mental_rating, coach_notes = EXCLUDED.coach_notes,
			strengths = EXCLUDED.strengths, improvements = EXCLUDED.improvements, updated_at = now();
		v_count := v_count + 1;
	END LOOP;
	RETURN v_count;
END;
$function$;

REVOKE SELECT ON public.clubs FROM anon, authenticated;
GRANT SELECT (id, name, city, verified, created_at, legal_status, verified_at, verified_by, rejection_reason, verification_status) ON public.clubs TO authenticated;

CREATE OR REPLACE FUNCTION public.get_club_verification_queue()
RETURNS TABLE(id uuid, name text, city text, registration_number text, document_url text, legal_status text, verified boolean, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
	IF NOT public.has_role(auth.uid(), 'admin') THEN
		RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
	END IF;
	RETURN QUERY SELECT c.id, c.name, c.city, c.registration_number, c.document_url, c.legal_status, c.verified, c.created_at
	FROM public.clubs c WHERE c.legal_status IN ('pending', 'unverified') ORDER BY c.created_at;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_club_verification_queue() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_club_verification_queue() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sync_invoice_payment_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
	v_invoice public.invoices%ROWTYPE;
	v_paid numeric;
BEGIN
	SELECT * INTO v_invoice FROM public.invoices WHERE id = COALESCE(NEW.invoice_id, OLD.invoice_id) FOR UPDATE;
	IF v_invoice.id IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
	SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM public.invoice_payments WHERE invoice_id = v_invoice.id AND verified_by IS NOT NULL;
	IF v_invoice.status != 'cancelled' THEN
		UPDATE public.invoices SET status = CASE WHEN v_paid >= v_invoice.amount THEN 'paid' ELSE 'pending' END, updated_at = now() WHERE id = v_invoice.id;
	END IF;
	RETURN COALESCE(NEW, OLD);
END;
$function$;

CREATE OR REPLACE FUNCTION public.verify_invoice_payment(p_payment_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_club uuid;
BEGIN
	SELECT i.club_id INTO v_club FROM public.invoice_payments ip JOIN public.invoices i ON i.id = ip.invoice_id WHERE ip.id = p_payment_id;
	IF v_club IS NULL THEN RAISE EXCEPTION 'Payment not found' USING ERRCODE = 'P0002'; END IF;
	IF v_uid IS NULL OR NOT (public.is_club_member(v_club, 'admin') OR public.is_club_member(v_club, 'owner') OR public.is_club_member(v_club, 'staff')) THEN
		RAISE EXCEPTION 'Not authorized to verify this payment' USING ERRCODE = '42501';
	END IF;
	UPDATE public.invoice_payments
	SET verified_by = v_uid
	WHERE id = p_payment_id AND verified_by IS NULL;
	IF NOT FOUND THEN
		RAISE EXCEPTION 'Payment not found or already verified' USING ERRCODE = 'P0002';
	END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.verify_invoice_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_invoice_payment(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Club staff update invoices" ON public.invoices;
REVOKE UPDATE ON public.invoices FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.review_coach_job_application(_application_id uuid, _new_status text, _review_notes text DEFAULT NULL::text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
	v_application public.coach_job_applications%ROWTYPE;
	v_posting public.coach_job_postings%ROWTYPE;
BEGIN
	IF auth.uid() IS NULL THEN
		RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
	END IF;
	IF _new_status NOT IN ('shortlisted', 'interview', 'accepted', 'rejected') THEN
		RAISE EXCEPTION 'Status rekrutmen tidak valid' USING ERRCODE = '22023';
	END IF;
	SELECT * INTO v_application FROM public.coach_job_applications WHERE id = _application_id FOR UPDATE;
	IF v_application.id IS NULL THEN
		RAISE EXCEPTION 'Lamaran tidak ditemukan' USING ERRCODE = 'P0002';
	END IF;
	IF v_application.coach_user_id = auth.uid() THEN
		RAISE EXCEPTION 'Anda tidak dapat meninjau lamaran Anda sendiri' USING ERRCODE = '42501';
	END IF;
	SELECT * INTO v_posting FROM public.coach_job_postings WHERE id = v_application.job_id;
	IF NOT (public.is_club_member(v_posting.club_id, 'admin') OR public.is_club_member(v_posting.club_id, 'staff')) THEN
		RAISE EXCEPTION 'Anda bukan evaluator klub untuk lowongan ini' USING ERRCODE = '42501';
	END IF;
	UPDATE public.coach_job_applications
	SET status = _new_status, review_notes = NULLIF(btrim(_review_notes), ''), updated_at = now()
	WHERE id = _application_id
	RETURNING * INTO v_application;
	RETURN jsonb_build_object('id', v_application.id, 'job_id', v_application.job_id, 'coach_user_id', v_application.coach_user_id, 'kta_profile_id', v_application.kta_profile_id, 'applied_license_level', v_application.applied_license_level, 'cover_letter', v_application.cover_letter, 'portfolio_summary', v_application.portfolio_summary, 'status', v_application.status, 'review_notes', v_application.review_notes, 'created_at', v_application.created_at, 'updated_at', v_application.updated_at);
END;
$function$;

CREATE OR REPLACE FUNCTION public.apply_coach_job(_job_id uuid, _cover_letter text, _portfolio_summary text DEFAULT NULL::text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
	v_user_id uuid := auth.uid();
	v_posting public.coach_job_postings%ROWTYPE;
	v_profile public.coach_apssi_profiles%ROWTYPE;
	v_license_level text;
	v_application_id uuid;
BEGIN
	IF v_user_id IS NULL THEN RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501'; END IF;
	IF NULLIF(btrim(_cover_letter), '') IS NULL THEN RAISE EXCEPTION 'Surat motivasi wajib diisi' USING ERRCODE = '22023'; END IF;
	SELECT * INTO v_posting FROM public.coach_job_postings WHERE id = _job_id FOR SHARE;
	IF v_posting.id IS NULL THEN RAISE EXCEPTION 'Lowongan tidak ditemukan' USING ERRCODE = 'P0002'; END IF;
	IF v_posting.status <> 'open' OR v_posting.deadline < CURRENT_DATE THEN
		RAISE EXCEPTION 'Lowongan sudah ditutup atau kedaluwarsa' USING ERRCODE = '22023';
	END IF;
	SELECT * INTO v_profile FROM public.coach_apssi_profiles
	WHERE coach_user_id = v_user_id AND registration_status = 'registered' AND (valid_until IS NULL OR valid_until >= now())
	ORDER BY updated_at DESC LIMIT 1;
	IF v_profile.id IS NULL THEN RAISE EXCEPTION 'Wajib memiliki KTA APSSI aktif untuk melamar lowongan ini' USING ERRCODE = '42501'; END IF;
	IF EXISTS (SELECT 1 FROM public.disciplinary_sanctions AS sanction
		WHERE sanction.target_type = 'coach' AND sanction.target_id = v_user_id AND sanction.status = 'active'
			AND sanction.start_date <= CURRENT_DATE AND (sanction.end_date IS NULL OR sanction.end_date >= CURRENT_DATE)) THEN
		RAISE EXCEPTION 'Anda sedang dalam masa sanksi Komdis APSSI sehingga tidak dapat melamar' USING ERRCODE = '42501';
	END IF;
	SELECT license_level INTO v_license_level FROM public.coach_licenses
	WHERE coach_user_id = v_user_id AND status = 'verified' AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)
	ORDER BY verified_at DESC NULLS LAST, created_at DESC LIMIT 1;
	IF NULLIF(v_license_level, '') IS NULL THEN RAISE EXCEPTION 'Lisensi kepelatihan terverifikasi wajib tersedia' USING ERRCODE = '42501'; END IF;
	INSERT INTO public.coach_job_applications (job_id, coach_user_id, kta_profile_id, applied_license_level, cover_letter, portfolio_summary, status)
	VALUES (_job_id, v_user_id, v_profile.id, v_license_level, btrim(_cover_letter), NULLIF(btrim(_portfolio_summary), ''), 'submitted')
	ON CONFLICT (job_id, coach_user_id) DO NOTHING
	RETURNING id INTO v_application_id;
	IF v_application_id IS NULL THEN RAISE EXCEPTION 'Anda sudah melamar lowongan ini' USING ERRCODE = '23505'; END IF;
	RETURN jsonb_build_object('success', true, 'application_id', v_application_id);
END;
$function$;

REVOKE INSERT, UPDATE ON public.match_lineups FROM anon, authenticated;
GRANT INSERT (match_id, registration_id, player_id, lineup_type, jersey_number, position, is_captain) ON public.match_lineups TO authenticated;
GRANT UPDATE (lineup_type, jersey_number, position, is_captain) ON public.match_lineups TO authenticated;

REVOKE SELECT ON public.matches FROM anon, authenticated;
GRANT SELECT (id, tournament_name, category, home_team, away_team, kickoff_at, venue, created_at, status, home_score, away_score, referee_id, referee_confirmed_at, match_report_submitted_at, tournament_id, category_id, stage, group_name, round_number, match_order, next_match_id) ON public.matches TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_match_referee_reports(p_match_ids uuid[])
RETURNS TABLE(id uuid, referee_notes text, incident_report text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT m.id, m.referee_notes, m.incident_report
	FROM public.matches m
	WHERE m.id = ANY(p_match_ids)
		AND auth.uid() IS NOT NULL
		AND (m.referee_id = auth.uid()
			OR public.has_role(auth.uid(), 'organizer')
			OR public.has_role(auth.uid(), 'admin'))
$$;
REVOKE EXECUTE ON FUNCTION public.get_match_referee_reports(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_match_referee_reports(uuid[]) TO authenticated, service_role;

DO $do$
DECLARE v_def text;
BEGIN
	v_def := pg_get_functiondef('public.get_player_suspension_status(uuid,uuid)'::regprocedure);
	IF position('OR (v_match.referee_id = v_uid AND' IN v_def) = 0 THEN
		IF position('OR v_match.referee_id = v_uid' IN v_def) = 0 THEN
			RAISE EXCEPTION 'get_player_suspension_status referee clause not found';
		END IF;
		v_def := replace(v_def, 'OR v_match.referee_id = v_uid',
			'OR (v_match.referee_id = v_uid AND (EXISTS (SELECT 1 FROM public.match_lineups ml WHERE ml.match_id = p_match_id AND ml.player_id = p_player_id) OR EXISTS (SELECT 1 FROM public.match_roster mr WHERE mr.match_id = p_match_id AND mr.player_id = p_player_id)))');
		EXECUTE v_def;
	END IF;
END
$do$;