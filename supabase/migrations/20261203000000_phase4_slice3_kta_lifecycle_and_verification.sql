CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER TABLE public.coach_apssi_profiles
  ADD COLUMN IF NOT EXISTS verification_token text UNIQUE,
  ADD COLUMN IF NOT EXISTS issued_at timestamptz,
  ADD COLUMN IF NOT EXISTS valid_until timestamptz,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS draft_name text;

ALTER TABLE public.coach_apssi_profiles
  DROP CONSTRAINT IF EXISTS coach_apssi_profiles_registration_status_check;
ALTER TABLE public.coach_apssi_profiles
  ADD CONSTRAINT coach_apssi_profiles_registration_status_check
  CHECK (registration_status IN ('draft', 'pending', 'registered', 'rejected', 'suspended', 'banned'));

UPDATE public.coach_apssi_profiles
SET registration_status = 'registered'
WHERE registration_status NOT IN ('draft', 'pending', 'registered', 'rejected', 'suspended', 'banned');

CREATE INDEX IF NOT EXISTS coach_apssi_profiles_token_idx
  ON public.coach_apssi_profiles (verification_token)
  WHERE verification_token IS NOT NULL;

CREATE SEQUENCE IF NOT EXISTS public.coach_kta_sequence START WITH 1;

CREATE OR REPLACE FUNCTION public.next_coach_kta_number(_chapter_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_suffix integer;
  v_next text;
BEGIN
  SELECT c.code INTO v_code
  FROM public.apssi_chapters AS c
  WHERE c.id = _chapter_id;

  IF v_code IS NULL THEN
    RAISE EXCEPTION 'Chapter APSSI tidak ditemukan';
  END IF;

  v_suffix := nextval('public.coach_kta_sequence')::integer;
  v_next := '73.' || substr(regexp_replace(v_code, '[^0-9]', '', 'g'), 3, 2)
    || '.' || lpad(v_suffix::text, 4, '0');

  WHILE EXISTS (
    SELECT 1 FROM public.coach_apssi_profiles
    WHERE kta_number = v_next
  ) LOOP
    v_suffix := nextval('public.coach_kta_sequence')::integer;
    v_next := '73.' || substr(regexp_replace(v_code, '[^0-9]', '', 'g'), 3, 2)
      || '.' || lpad(v_suffix::text, 4, '0');
  END LOOP;

  RETURN v_next;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_coach_kta_application(_chapter_id uuid, _full_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.coach_apssi_profiles%ROWTYPE;
  v_profile_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;

  IF btrim(coalesce(_full_name, '')) = '' THEN
    RAISE EXCEPTION 'Nama lengkap wajib diisi' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.apssi_chapters WHERE id = _chapter_id) THEN
    RAISE EXCEPTION 'Chapter APSSI tidak ditemukan' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile
  FROM public.coach_apssi_profiles
  WHERE coach_user_id = v_user_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_profile.id IS NOT NULL THEN
    IF v_profile.registration_status = 'registered' THEN
      RAISE EXCEPTION 'KTA Anda sudah aktif dan terdaftar';
    END IF;
    IF v_profile.registration_status = 'pending' THEN
      RAISE EXCEPTION 'Pengajuan KTA Anda sedang dalam proses peninjauan';
    END IF;

    IF v_profile.registration_status IN ('draft', 'rejected') THEN
      UPDATE public.coach_apssi_profiles
      SET chapter_id = _chapter_id,
          full_name = btrim(_full_name),
          registration_status = 'pending',
          rejection_reason = NULL,
          verification_token = NULL,
          issued_at = NULL,
          valid_until = NULL,
          updated_at = now()
      WHERE id = v_profile.id
      RETURNING id INTO v_profile_id;
    ELSE
      RAISE EXCEPTION 'Status KTA saat ini tidak dapat mengajukan ulang';
    END IF;
  ELSE
    INSERT INTO public.coach_apssi_profiles (
      coach_user_id, chapter_id, full_name, registration_status, created_at, updated_at
    ) VALUES (
      v_user_id, _chapter_id, btrim(_full_name), 'pending', now(), now()
    )
    RETURNING id INTO v_profile_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'profile_id', v_profile_id);
END;
$$;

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

CREATE OR REPLACE FUNCTION public.verify_coach_kta(_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.coach_apssi_profiles%ROWTYPE;
  v_chapter public.apssi_chapters%ROWTYPE;
  v_license record;
  v_sanction record;
  v_is_expired boolean := false;
  v_chapter_code text;
BEGIN
  IF btrim(coalesce(_token, '')) = '' THEN
    RETURN jsonb_build_object('valid', false, 'message', 'KTA tidak ditemukan atau belum terdaftar resmi');
  END IF;

  SELECT * INTO v_profile
  FROM public.coach_apssi_profiles
  WHERE verification_token = _token
    AND registration_status = 'registered'
  LIMIT 1;

  IF v_profile.id IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'message', 'KTA tidak ditemukan atau belum terdaftar resmi');
  END IF;

  SELECT * INTO v_chapter
  FROM public.apssi_chapters
  WHERE id = v_profile.chapter_id;

  SELECT l.license_level INTO v_license
  FROM public.coach_licenses AS l
  WHERE l.coach_user_id = v_profile.coach_user_id
  ORDER BY l.created_at DESC
  LIMIT 1;

  SELECT s.sanction_type, s.violation_category, s.sk_decision_number, s.end_date
  INTO v_sanction
  FROM public.disciplinary_sanctions AS s
  WHERE s.target_type = 'coach'
    AND s.target_id = v_profile.coach_user_id
    AND s.status = 'active'
    AND s.start_date <= CURRENT_DATE
    AND (s.end_date IS NULL OR s.end_date >= CURRENT_DATE)
  ORDER BY s.start_date DESC, s.created_at DESC
  LIMIT 1;

  v_is_expired := v_profile.valid_until IS NOT NULL AND v_profile.valid_until < now();
  v_chapter_code := regexp_replace(coalesce(v_chapter.code, ''), '[^0-9]', '', 'g');

  RETURN jsonb_build_object(
    'valid', (NOT v_is_expired),
    'full_name', v_profile.full_name,
    'kta_number', v_profile.kta_number,
    'chapter_name', v_chapter.name,
    'chapter_code', v_chapter_code,
    'license_level', v_license.license_level,
    'registration_status', v_profile.registration_status,
    'issued_at', v_profile.issued_at,
    'valid_until', v_profile.valid_until,
    'is_expired', v_is_expired,
    'is_sanctioned', v_sanction.sanction_type IS NOT NULL,
    'sanction_info', CASE WHEN v_sanction.sanction_type IS NULL THEN NULL ELSE jsonb_build_object(
      'sanction_type', v_sanction.sanction_type,
      'violation_category', v_sanction.violation_category,
      'sk_decision_number', v_sanction.sk_decision_number,
      'end_date', v_sanction.end_date
    ) END,
    'message', CASE WHEN v_is_expired THEN 'Masa berlaku KTA telah berakhir' ELSE 'KTA terverifikasi' END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.next_coach_kta_number(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_coach_kta_application(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_coach_kta_application(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_coach_kta_application(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_coach_kta_application(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_coach_kta(text) TO anon, authenticated;

REVOKE SELECT ON TABLE public.coach_apssi_profiles FROM anon;
