DROP FUNCTION IF EXISTS public.review_tournament_sanction(uuid, text, text, text);

CREATE FUNCTION public.review_tournament_sanction(
	p_tournament_id uuid,
	p_status text,
	p_sanction_number text DEFAULT NULL,
	p_reason text DEFAULT NULL,
	p_referee_assignment_authority text DEFAULT 'association'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	IF auth.uid() IS NULL OR NOT coalesce(
		public.has_role(auth.uid(), 'admin'::public.app_role), false
	) THEN
		RAISE EXCEPTION 'Only association admins may review tournament sanctions'
			USING ERRCODE = '42501';
	END IF;

	IF p_status IS NULL OR p_status NOT IN ('approved', 'rejected') THEN
		RAISE EXCEPTION 'Invalid tournament sanction status: %', p_status
			USING ERRCODE = '22023';
	END IF;

	IF p_referee_assignment_authority IS NULL OR p_referee_assignment_authority NOT IN ('association', 'delegated_organizer') THEN
		RAISE EXCEPTION 'Nilai delegasi tidak valid: %', p_referee_assignment_authority
			USING ERRCODE = '22023';
	END IF;

	IF p_status = 'approved' AND NULLIF(btrim(p_sanction_number), '') IS NULL THEN
		RAISE EXCEPTION 'A sanction number is required for approval'
			USING ERRCODE = '22023';
	END IF;

	IF p_status = 'rejected' AND NULLIF(btrim(p_reason), '') IS NULL THEN
		RAISE EXCEPTION 'A rejection reason is required'
			USING ERRCODE = '22023';
	END IF;

	UPDATE public.tournaments
	SET sanction_status = p_status,
		sanction_number = CASE WHEN p_status = 'approved' THEN btrim(p_sanction_number) ELSE sanction_number END,
		referee_assignment_authority = CASE
			WHEN p_status = 'approved' THEN p_referee_assignment_authority
			ELSE referee_assignment_authority
		END,
		sanctioned_at = now(),
		sanctioned_by = auth.uid(),
		rejection_reason = CASE WHEN p_status = 'rejected' THEN btrim(p_reason) ELSE NULL END
	WHERE id = p_tournament_id AND sanction_status = 'submitted';

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Tournament not found or sanction is not submitted';
	END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_tournament_referee_delegation(
	p_tournament_id uuid,
	p_authority text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	IF auth.uid() IS NULL OR NOT coalesce(
		public.has_role(auth.uid(), 'admin'::public.app_role), false
	) THEN
		RAISE EXCEPTION 'Hanya admin asosiasi yang berwenang mengubah delegasi wasit turnamen.'
			USING ERRCODE = '42501';
	END IF;

	IF p_authority IS NULL OR p_authority NOT IN ('association', 'delegated_organizer') THEN
		RAISE EXCEPTION 'Nilai delegasi tidak valid: %', p_authority
			USING ERRCODE = '22023';
	END IF;

	UPDATE public.tournaments
	SET referee_assignment_authority = p_authority
	WHERE id = p_tournament_id;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Turnamen tidak ditemukan: %', p_tournament_id
			USING ERRCODE = 'P0002';
	END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_tournament_sanction(uuid, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_tournament_referee_delegation(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_tournament_sanction(uuid, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_tournament_referee_delegation(uuid, text) TO authenticated;