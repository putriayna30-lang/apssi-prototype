ALTER TABLE public.coach_licenses
  ADD COLUMN IF NOT EXISTS certificate_url text;

ALTER TABLE public.coach_licenses
  DROP CONSTRAINT IF EXISTS coach_licenses_status_check;
ALTER TABLE public.coach_licenses
  ADD CONSTRAINT coach_licenses_status_check
  CHECK (status IN ('pending', 'verified', 'rejected'));

ALTER TABLE public.coach_apssi_profiles
  ADD COLUMN IF NOT EXISTS license_level text,
  ADD COLUMN IF NOT EXISTS license_number text,
  ADD COLUMN IF NOT EXISTS license_year integer,
  ADD COLUMN IF NOT EXISTS dpc_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS dpc_verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dpc_notes text;

ALTER TABLE public.coach_apssi_profiles
  DROP CONSTRAINT IF EXISTS coach_apssi_profiles_license_level_check;
ALTER TABLE public.coach_apssi_profiles
  ADD CONSTRAINT coach_apssi_profiles_license_level_check
  CHECK (
    license_level IS NULL
    OR license_level IN ('AFC_PRO', 'AFC_A', 'AFC_B', 'AFC_C', 'PSSI_D', 'GRASSROOTS')
  );

ALTER TABLE public.coach_apssi_profiles
  DROP CONSTRAINT IF EXISTS coach_apssi_profiles_registration_status_check;
ALTER TABLE public.coach_apssi_profiles
  ADD CONSTRAINT coach_apssi_profiles_registration_status_check
  CHECK (registration_status IN (
    'draft', 'pending', 'pending_dpc', 'verified_dpc', 'registered', 'rejected',
    'suspended', 'banned'
  ));

DROP FUNCTION IF EXISTS public.submit_coach_kta_application(
  uuid, text, text, date, text, text, text, text, text, text
);
CREATE FUNCTION public.submit_coach_kta_application(
  _chapter_id uuid,
  _full_name text,
  _nik text DEFAULT NULL,
  _birth_date date DEFAULT NULL,
  _birth_place text DEFAULT NULL,
  _gender text DEFAULT NULL,
  _photo_url text DEFAULT NULL,
  _id_card_url text DEFAULT NULL,
  _phone_contact text DEFAULT NULL,
  _license_doc_url text DEFAULT NULL,
  _license_level text DEFAULT NULL,
  _license_number text DEFAULT NULL,
  _issued_year integer DEFAULT NULL,
  _expiry_date date DEFAULT NULL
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
  v_license_id uuid;
  v_license_number text := nullif(btrim(_license_number), '');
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
  IF split_part(coalesce(_photo_url, ''), '/', 1) <> v_user_id::text
    OR split_part(coalesce(_photo_url, ''), '/', 2) <> 'photo'
    OR split_part(coalesce(_id_card_url, ''), '/', 1) <> v_user_id::text
    OR split_part(coalesce(_id_card_url, ''), '/', 2) <> 'identity' THEN
    RAISE EXCEPTION 'Pas foto dan identitas harus diunggah ke folder akun Anda' USING ERRCODE = '22023';
  END IF;
  IF _license_doc_url IS NOT NULL AND (
    split_part(_license_doc_url, '/', 1) <> v_user_id::text
    OR split_part(_license_doc_url, '/', 2) <> 'license'
  ) THEN
    RAISE EXCEPTION 'Dokumen lisensi harus diunggah ke folder akun Anda' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.apssi_chapters WHERE id = _chapter_id) THEN
    RAISE EXCEPTION 'Chapter APSSI tidak ditemukan' USING ERRCODE = '22023';
  END IF;

  IF _license_level IS NOT NULL THEN
    IF _license_level NOT IN ('AFC_PRO', 'AFC_A', 'AFC_B', 'AFC_C', 'PSSI_D', 'GRASSROOTS') THEN
      RAISE EXCEPTION 'Tingkat lisensi tidak valid' USING ERRCODE = '22023';
    END IF;
    IF v_license_number IS NULL THEN
      RAISE EXCEPTION 'Nomor sertifikat lisensi wajib diisi' USING ERRCODE = '22023';
    END IF;
    IF _issued_year IS NULL
      OR _issued_year < 1950
      OR _issued_year > extract(year FROM CURRENT_DATE)::integer THEN
      RAISE EXCEPTION 'Tahun terbit lisensi tidak valid' USING ERRCODE = '22023';
    END IF;
  ELSIF v_license_number IS NOT NULL OR _issued_year IS NOT NULL OR _expiry_date IS NOT NULL THEN
    RAISE EXCEPTION 'Pilih tingkat lisensi sebelum mengisi detail lisensi' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
  SELECT * INTO v_profile
  FROM public.coach_apssi_profiles
  WHERE coach_user_id = v_user_id
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_profile.id IS NOT NULL THEN
    IF v_profile.registration_status = 'registered' THEN
      RAISE EXCEPTION 'KTA Anda sudah aktif dan terdaftar';
    END IF;
    IF v_profile.registration_status IN ('pending', 'pending_dpc', 'verified_dpc') THEN
      RAISE EXCEPTION 'Pengajuan KTA Anda sedang dalam proses peninjauan';
    END IF;
    IF v_profile.registration_status NOT IN ('draft', 'rejected') THEN
      RAISE EXCEPTION 'Status KTA saat ini tidak dapat mengajukan ulang';
    END IF;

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
        license_level = _license_level,
        license_number = v_license_number,
        license_year = _issued_year,
        phone_contact = btrim(_phone_contact),
        registration_status = 'pending_dpc',
        dpc_verified_at = NULL,
        dpc_verified_by = NULL,
        dpc_notes = NULL,
        dpc_reviewed_at = NULL,
        dpc_reviewed_by = NULL,
        rejection_reason = NULL,
        verification_token = NULL,
        issued_at = NULL,
        valid_until = NULL,
        updated_at = now()
    WHERE id = v_profile.id
    RETURNING id INTO v_profile_id;
  ELSE
    INSERT INTO public.coach_apssi_profiles (
      coach_user_id, chapter_id, full_name, nik, birth_date, birth_place, gender,
      photo_url, id_card_url, license_doc_url, license_level, license_number,
      license_year, phone_contact, registration_status, created_at, updated_at
    ) VALUES (
      v_user_id, _chapter_id, btrim(_full_name), _nik, _birth_date, btrim(_birth_place), _gender,
      _photo_url, _id_card_url, _license_doc_url, _license_level, v_license_number,
      _issued_year, btrim(_phone_contact), 'pending_dpc', now(), now()
    )
    RETURNING id INTO v_profile_id;
  END IF;

  IF _license_level IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_user_id::text || ':' || v_license_number, 0));
    SELECT id INTO v_license_id
    FROM public.coach_licenses
    WHERE coach_user_id = v_user_id
      AND license_number = v_license_number
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF v_license_id IS NULL THEN
      INSERT INTO public.coach_licenses (
        coach_user_id, coach_name, license_level, license_number, issued_year,
        expiry_date, status, certificate_url
      ) VALUES (
        v_user_id, btrim(_full_name), _license_level, v_license_number, _issued_year,
        _expiry_date, 'pending', _license_doc_url
      );
    ELSE
      UPDATE public.coach_licenses
      SET coach_name = btrim(_full_name),
          license_level = _license_level,
          issued_year = _issued_year,
          expiry_date = _expiry_date,
          status = 'pending',
          certificate_url = _license_doc_url,
          verified_at = NULL,
          verified_by = NULL,
          rejection_reason = NULL
      WHERE id = v_license_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'profile_id', v_profile_id,
    'registration_status', 'pending_dpc'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_coach_kta_application(
  uuid, text, text, date, text, text, text, text, text, text, text, text, integer, date
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_coach_kta_application(
  uuid, text, text, date, text, text, text, text, text, text, text, text, integer, date
) TO authenticated;

DROP FUNCTION IF EXISTS public.review_coach_kta_application(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.review_coach_kta_application(uuid, text, text);
CREATE FUNCTION public.review_coach_kta_application(
  _profile_id uuid,
  _action text,
  _rejection_reason text DEFAULT NULL,
  _notes text DEFAULT NULL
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
  v_is_admin boolean;
  v_authorized_dpc boolean;
  v_authorized_dpd boolean;
  v_rejection text := coalesce(nullif(btrim(_rejection_reason), ''), nullif(btrim(_notes), ''));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;
  IF _action IS NULL OR _action NOT IN ('verify_dpc', 'approve_dpd', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'Aksi peninjauan tidak valid' USING ERRCODE = '22023';
  END IF;
  IF _action = 'rejected' AND v_rejection IS NULL THEN
    RAISE EXCEPTION 'Alasan penolakan wajib diisi' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile
  FROM public.coach_apssi_profiles
  WHERE id = _profile_id
  FOR UPDATE;
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Profil KTA tidak ditemukan' USING ERRCODE = 'P0002';
  END IF;

  v_is_admin := coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false);
  v_authorized_dpc := v_is_admin OR EXISTS (
    SELECT 1
    FROM public.apssi_officials AS official
    JOIN public.apssi_chapters AS chapter ON chapter.id = official.chapter_id
    WHERE official.user_id = auth.uid()
      AND official.status = 'active'
      AND CURRENT_DATE BETWEEN official.tenure_start AND official.tenure_end
      AND chapter.level = 'kab_kota'
      AND public.can_manage_apssi_chapter(auth.uid(), v_profile.chapter_id)
  );
  v_authorized_dpd := v_is_admin OR EXISTS (
    SELECT 1
    FROM public.apssi_officials AS official
    JOIN public.apssi_chapters AS chapter ON chapter.id = official.chapter_id
    WHERE official.user_id = auth.uid()
      AND official.status = 'active'
      AND CURRENT_DATE BETWEEN official.tenure_start AND official.tenure_end
      AND chapter.level IN ('pusat', 'provinsi')
      AND public.can_manage_apssi_chapter(auth.uid(), v_profile.chapter_id)
  );

  IF _action = 'verify_dpc' THEN
    IF NOT v_authorized_dpc THEN
      RAISE EXCEPTION 'Verifikasi administrasi hanya untuk DPC wilayah terkait atau admin' USING ERRCODE = '42501';
    END IF;
    IF v_profile.registration_status NOT IN ('pending', 'pending_dpc') THEN
      RAISE EXCEPTION 'Pengajuan tidak menunggu verifikasi DPC' USING ERRCODE = '22023';
    END IF;

    UPDATE public.coach_apssi_profiles
    SET registration_status = 'verified_dpc',
        dpc_verified_at = now(),
        dpc_verified_by = auth.uid(),
        dpc_reviewed_at = now(),
        dpc_reviewed_by = auth.uid(),
        dpc_notes = nullif(btrim(_notes), ''),
        rejection_reason = NULL,
        updated_at = now()
    WHERE id = _profile_id
    RETURNING * INTO v_profile;
  ELSIF _action IN ('approve_dpd', 'approved') THEN
    IF NOT v_authorized_dpd THEN
      RAISE EXCEPTION 'Pengesahan akhir hanya untuk DPD/DPP yang membawahi wilayah terkait atau admin' USING ERRCODE = '42501';
    END IF;
    IF v_profile.registration_status <> 'verified_dpc' THEN
      RAISE EXCEPTION 'Pengajuan belum diverifikasi DPC' USING ERRCODE = '22023';
    END IF;

    v_kta_number := public.next_coach_kta_number(v_profile.chapter_id);
    v_token := 'BOLAID:KTA:' || encode(extensions.gen_random_bytes(16), 'hex');
    UPDATE public.coach_apssi_profiles
    SET registration_status = 'registered',
        kta_number = coalesce(kta_number, v_kta_number),
        verification_token = v_token,
        issued_at = now(),
        valid_until = now() + interval '3 years',
        rejection_reason = NULL,
        updated_at = now()
    WHERE id = _profile_id
    RETURNING * INTO v_profile;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_profile.coach_user_id, 'coach'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;

    UPDATE public.coach_licenses
    SET status = 'verified',
        verified_at = now(),
        verified_by = auth.uid(),
        rejection_reason = NULL
    WHERE coach_user_id = v_profile.coach_user_id
      AND license_number = v_profile.license_number;
  ELSE
    IF v_profile.registration_status IN ('pending', 'pending_dpc') THEN
      IF NOT v_authorized_dpc THEN
        RAISE EXCEPTION 'Penolakan tahap DPC hanya untuk DPC wilayah terkait atau admin' USING ERRCODE = '42501';
      END IF;
    ELSIF v_profile.registration_status = 'verified_dpc' THEN
      IF NOT v_authorized_dpd THEN
        RAISE EXCEPTION 'Penolakan tahap DPD hanya untuk DPD/DPP wilayah terkait atau admin' USING ERRCODE = '42501';
      END IF;
    ELSE
      RAISE EXCEPTION 'Pengajuan tidak berada pada tahap yang dapat ditolak' USING ERRCODE = '22023';
    END IF;

    UPDATE public.coach_apssi_profiles
    SET registration_status = 'rejected',
        rejection_reason = v_rejection,
        verification_token = NULL,
        issued_at = NULL,
        valid_until = NULL,
        updated_at = now()
    WHERE id = _profile_id
    RETURNING * INTO v_profile;

    UPDATE public.coach_licenses
    SET status = 'rejected',
        verified_at = now(),
        verified_by = auth.uid(),
        rejection_reason = v_rejection
    WHERE coach_user_id = v_profile.coach_user_id
      AND license_number = v_profile.license_number;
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
    'rejection_reason', v_profile.rejection_reason,
    'dpc_verified_at', v_profile.dpc_verified_at,
    'dpc_verified_by', v_profile.dpc_verified_by,
    'dpc_notes', v_profile.dpc_notes,
    'license_level', v_profile.license_level,
    'license_number', v_profile.license_number,
    'license_year', v_profile.license_year
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_coach_kta_application(uuid, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_coach_kta_application(uuid, text, text, text)
  TO authenticated;