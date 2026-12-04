CREATE OR REPLACE FUNCTION public.review_coach_kta_application(
	_profile_id uuid,
	_decision text,
	_rejection_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_profile public.coach_apssi_profiles%ROWTYPE;
	v_kta_number text;
	v_token text;
BEGIN
	IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
		RAISE EXCEPTION 'Hanya admin asosiasi yang dapat meninjau pengajuan KTA' USING ERRCODE = '42501';
	END IF;

	IF _decision NOT IN ('approved', 'rejected') THEN
		RAISE EXCEPTION 'Keputusan tidak valid' USING ERRCODE = '22023';
	END IF;

	SELECT * INTO v_profile
	FROM public.coach_apssi_profiles
	WHERE id = _profile_id
	FOR UPDATE;

	IF v_profile.id IS NULL THEN
		RAISE EXCEPTION 'Profil KTA tidak ditemukan' USING ERRCODE = 'P0002';
	END IF;

	IF _decision = 'approved' THEN
		v_kta_number := public.next_coach_kta_number(v_profile.chapter_id);
		v_token := 'BOLAID:KTA:' || encode(extensions.gen_random_bytes(16), 'hex');

		UPDATE public.coach_apssi_profiles
		SET kta_number = coalesce(kta_number, v_kta_number),
			verification_token = v_token,
			issued_at = now(),
			valid_until = now() + interval '3 years',
			registration_status = 'registered',
			rejection_reason = NULL,
			updated_at = now()
		WHERE id = _profile_id
		RETURNING * INTO v_profile;
	ELSE
		UPDATE public.coach_apssi_profiles
		SET registration_status = 'rejected',
			rejection_reason = coalesce(nullif(btrim(_rejection_reason), ''), 'Persyaratan belum memenuhi standar'),
			verification_token = NULL,
			issued_at = NULL,
			valid_until = NULL,
			updated_at = now()
		WHERE id = _profile_id
		RETURNING * INTO v_profile;
	END IF;

	RETURN jsonb_build_object(
		'id', v_profile.id,
		'coach_user_id', v_profile.coach_user_id,
		'chapter_id', v_profile.chapter_id,
		'kta_number', v_profile.kta_number,
		'full_name', v_profile.full_name,
		'registration_status', v_profile.registration_status,
		'verification_token', v_profile.verification_token,
		'issued_at', v_profile.issued_at,
		'valid_until', v_profile.valid_until,
		'rejection_reason', v_profile.rejection_reason
	);
END;
$$;

REVOKE ALL ON FUNCTION public.review_coach_kta_application(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_coach_kta_application(uuid, text, text) TO authenticated;
