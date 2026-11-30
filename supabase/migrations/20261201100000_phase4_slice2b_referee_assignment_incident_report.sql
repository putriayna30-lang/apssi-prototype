ALTER TABLE public.matches
	ADD COLUMN IF NOT EXISTS incident_report text DEFAULT NULL,
	ADD COLUMN IF NOT EXISTS referee_notes text DEFAULT NULL,
	ADD COLUMN IF NOT EXISTS referee_confirmed_at timestamptz DEFAULT NULL,
	ADD COLUMN IF NOT EXISTS match_report_submitted_at timestamptz DEFAULT NULL;

ALTER TABLE public.disciplinary_sanctions
	DROP CONSTRAINT IF EXISTS disciplinary_sanctions_target_type_check;
ALTER TABLE public.disciplinary_sanctions
	ADD CONSTRAINT disciplinary_sanctions_target_type_check
	CHECK (target_type IN ('coach', 'club', 'referee'));

CREATE OR REPLACE FUNCTION public.assign_match_referee(
	p_match_id uuid,
	p_referee_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
BEGIN
	IF v_uid IS NULL OR NOT (
		coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
		OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
	) THEN
		RAISE EXCEPTION 'Only organizers or admins may assign match referees'
			USING ERRCODE = '42501';
	END IF;

	IF p_referee_user_id IS NOT NULL THEN
		IF NOT EXISTS (
			SELECT 1
			FROM public.referee_licenses AS license
			WHERE license.referee_user_id = p_referee_user_id
				AND license.status = 'verified'
				AND (license.expiry_date IS NULL OR license.expiry_date >= CURRENT_DATE)
		) THEN
			RAISE EXCEPTION 'Wasit belum terakreditasi asosiasi atau lisensi telah kedaluwarsa'
				USING ERRCODE = '22023';
		END IF;

		IF EXISTS (
			SELECT 1
			FROM public.disciplinary_sanctions AS sanction
			WHERE sanction.target_type = 'referee'
				AND sanction.target_id = p_referee_user_id
				AND sanction.status = 'active'
		) THEN
			RAISE EXCEPTION 'Wasit sedang dalam masa sanksi Komdis dan tidak dapat ditugaskan'
				USING ERRCODE = '42501';
		END IF;
	END IF;

	UPDATE public.matches
	SET referee_id = p_referee_user_id,
		referee_confirmed_at = NULL
	WHERE id = p_match_id;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Match not found: %', p_match_id
			USING ERRCODE = 'P0002';
	END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_match_assignment(p_match_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_referee_id uuid;
BEGIN
	SELECT referee_id INTO v_referee_id
	FROM public.matches
	WHERE id = p_match_id;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Match not found: %', p_match_id
			USING ERRCODE = 'P0002';
	END IF;

	IF v_uid IS NULL OR NOT (
		coalesce(v_uid = v_referee_id, false)
		OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
	) THEN
		RAISE EXCEPTION 'Only the assigned referee or an admin may confirm the assignment'
			USING ERRCODE = '42501';
	END IF;

	UPDATE public.matches
	SET referee_confirmed_at = now()
	WHERE id = p_match_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_match_referee_report(
	p_match_id uuid,
	p_referee_notes text,
	p_incident_report text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_referee_id uuid;
BEGIN
	SELECT referee_id INTO v_referee_id
	FROM public.matches
	WHERE id = p_match_id;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Match not found: %', p_match_id
			USING ERRCODE = 'P0002';
	END IF;

	IF v_uid IS NULL OR NOT (
		coalesce(v_uid = v_referee_id, false)
		OR coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
		OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
	) THEN
		RAISE EXCEPTION 'Only the assigned referee, organizers, or admins may submit a match report'
			USING ERRCODE = '42501';
	END IF;

	UPDATE public.matches
	SET referee_notes = btrim(p_referee_notes),
		incident_report = btrim(p_incident_report),
		match_report_submitted_at = now(),
		status = CASE
			WHEN status IN ('in_progress', 'scheduled') THEN 'completed'
			ELSE status
		END
	WHERE id = p_match_id;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_match_referee(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_match_assignment(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_match_referee_report(uuid, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.assign_match_referee(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_match_assignment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_match_referee_report(uuid, text, text) TO authenticated;