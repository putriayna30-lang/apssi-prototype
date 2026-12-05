ALTER TABLE public.coach_apssi_profiles
  ADD COLUMN IF NOT EXISTS nik text,
  ADD COLUMN IF NOT EXISTS birth_date date,
  ADD COLUMN IF NOT EXISTS birth_place text,
  ADD COLUMN IF NOT EXISTS gender text CHECK (gender IN ('male', 'female')),
  ADD COLUMN IF NOT EXISTS photo_url text,
  ADD COLUMN IF NOT EXISTS id_card_url text,
  ADD COLUMN IF NOT EXISTS license_doc_url text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('coach-documents', 'coach-documents', false, 10485760,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

DROP POLICY IF EXISTS "Coaches upload own documents" ON storage.objects;
CREATE POLICY "Coaches upload own documents"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'coach-documents'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Coaches and admins read own documents" ON storage.objects;
CREATE POLICY "Coaches and admins read own documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'coach-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    )
  );

DROP FUNCTION IF EXISTS public.submit_coach_kta_application(uuid, text);
CREATE OR REPLACE FUNCTION public.submit_coach_kta_application(
  _chapter_id uuid,
  _full_name text,
  _nik text DEFAULT NULL,
  _birth_date date DEFAULT NULL,
  _birth_place text DEFAULT NULL,
  _gender text DEFAULT NULL,
  _photo_url text DEFAULT NULL,
  _id_card_url text DEFAULT NULL,
  _phone_contact text DEFAULT NULL,
  _license_doc_url text DEFAULT NULL
)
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
  IF coalesce(_nik, '') !~ '^[0-9]{16}$' THEN
    RAISE EXCEPTION 'NIK harus terdiri dari 16 angka' USING ERRCODE = '22023';
  END IF;
  IF _birth_date IS NULL OR _birth_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Tanggal lahir wajib diisi dengan benar' USING ERRCODE = '22023';
  END IF;
  IF btrim(coalesce(_birth_place, '')) = '' OR _gender IS NULL OR _gender NOT IN ('male', 'female') THEN
    RAISE EXCEPTION 'Tempat lahir dan jenis kelamin wajib diisi' USING ERRCODE = '22023';
  END IF;
  IF btrim(coalesce(_phone_contact, '')) = '' THEN
    RAISE EXCEPTION 'Nomor WhatsApp wajib diisi' USING ERRCODE = '22023';
  END IF;
  IF coalesce(split_part(_photo_url, '/', 1), '') <> v_user_id::text
    OR coalesce(split_part(_id_card_url, '/', 1), '') <> v_user_id::text THEN
    RAISE EXCEPTION 'Pas foto dan identitas harus diunggah ke penyimpanan akun Anda' USING ERRCODE = '22023';
  END IF;
  IF _license_doc_url IS NOT NULL AND split_part(_license_doc_url, '/', 1) <> v_user_id::text THEN
    RAISE EXCEPTION 'Dokumen lisensi harus berasal dari penyimpanan akun Anda' USING ERRCODE = '22023';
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
          nik = _nik,
          birth_date = _birth_date,
          birth_place = btrim(_birth_place),
          gender = _gender,
          photo_url = _photo_url,
          id_card_url = _id_card_url,
          license_doc_url = _license_doc_url,
          phone_contact = btrim(_phone_contact),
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
      coach_user_id, chapter_id, full_name, nik, birth_date, birth_place, gender,
      photo_url, id_card_url, license_doc_url, phone_contact,
      registration_status, created_at, updated_at
    ) VALUES (
      v_user_id, _chapter_id, btrim(_full_name), _nik, _birth_date, btrim(_birth_place), _gender,
      _photo_url, _id_card_url, _license_doc_url, btrim(_phone_contact), 'pending', now(), now()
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
  SELECT * INTO v_profile FROM public.coach_apssi_profiles WHERE id = _profile_id FOR UPDATE;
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
    WHERE id = _profile_id RETURNING * INTO v_profile;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_profile.coach_user_id, 'coach'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    UPDATE public.coach_apssi_profiles
    SET registration_status = 'rejected',
        rejection_reason = coalesce(nullif(btrim(_rejection_reason), ''), 'Persyaratan belum memenuhi standar'),
        verification_token = NULL,
        issued_at = NULL,
        valid_until = NULL,
        updated_at = now()
    WHERE id = _profile_id RETURNING * INTO v_profile;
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

REVOKE ALL ON FUNCTION public.submit_coach_kta_application(uuid, text, text, date, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_coach_kta_application(uuid, text, text, date, text, text, text, text, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.review_coach_kta_application(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_coach_kta_application(uuid, text, text) TO authenticated;