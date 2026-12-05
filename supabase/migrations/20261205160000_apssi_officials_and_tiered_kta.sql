ALTER TABLE public.apssi_chapters
  DROP CONSTRAINT IF EXISTS apssi_chapters_level_check;
ALTER TABLE public.apssi_chapters
  ADD CONSTRAINT apssi_chapters_level_check
  CHECK (level IN ('pusat', 'provinsi', 'kab_kota', 'korwil', 'komisariat'));

INSERT INTO public.apssi_chapters (code, name, level, city_regency, province)
VALUES ('APSSI-PUSAT', 'DPP APSSI', 'pusat', 'Nasional', 'Indonesia')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    level = EXCLUDED.level,
    city_regency = EXCLUDED.city_regency,
    province = EXCLUDED.province;

UPDATE public.apssi_chapters AS province
SET parent_id = pusat.id
FROM public.apssi_chapters AS pusat
WHERE pusat.code = 'APSSI-PUSAT'
  AND province.level = 'provinsi'
  AND province.parent_id IS NULL;

CREATE TABLE IF NOT EXISTS public.apssi_officials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.apssi_chapters(id) ON DELETE CASCADE,
  position text NOT NULL CHECK (position IN (
    'ketua', 'wakil_ketua', 'sekretaris', 'bendahara', 'komisi_diklat',
    'komisi_organisasi', 'komisi_disiplin', 'staf_admin'
  )),
  sk_number text NOT NULL,
  sk_document_url text DEFAULT NULL,
  tenure_start date NOT NULL,
  tenure_end date NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'demisioner', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT apssi_officials_tenure_check CHECK (tenure_end >= tenure_start),
  CONSTRAINT apssi_officials_user_chapter_position_start_key
    UNIQUE (user_id, chapter_id, position, tenure_start)
);

CREATE INDEX IF NOT EXISTS apssi_officials_active_user_idx
  ON public.apssi_officials (user_id, tenure_start, tenure_end)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS apssi_officials_chapter_status_idx
  ON public.apssi_officials (chapter_id, status, tenure_start, tenure_end);

ALTER TABLE public.apssi_officials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.apssi_officials FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.apssi_officials TO anon, authenticated;
GRANT ALL ON TABLE public.apssi_officials TO service_role;

DROP POLICY IF EXISTS "Public can read APSSI officials" ON public.apssi_officials;
CREATE POLICY "Public can read APSSI officials"
  ON public.apssi_officials FOR SELECT TO anon, authenticated
  USING (true);

GRANT SELECT (id, display_name) ON public.profiles TO anon;
DROP POLICY IF EXISTS "Public reads APSSI official names" ON public.profiles;
CREATE POLICY "Public reads APSSI official names"
  ON public.profiles FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.apssi_officials AS official
      WHERE official.user_id = profiles.id
        AND official.status IN ('active', 'demisioner')
    )
  );

CREATE OR REPLACE FUNCTION public.can_manage_apssi_chapter(
  _user_id uuid,
  _target_chapter_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _user_id IS NULL OR _target_chapter_id IS NULL THEN
    RETURN false;
  END IF;

  IF auth.uid() IS NOT NULL
    AND auth.uid() <> _user_id
    AND NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RETURN false;
  END IF;

  IF public.has_role(_user_id, 'admin'::public.app_role) THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    WITH RECURSIVE subordinates(chapter_id) AS (
      SELECT official.chapter_id
      FROM public.apssi_officials AS official
      WHERE official.user_id = _user_id
        AND official.status = 'active'
        AND CURRENT_DATE BETWEEN official.tenure_start AND official.tenure_end
      UNION
      SELECT child.id
      FROM public.apssi_chapters AS child
      JOIN subordinates AS parent ON child.parent_id = parent.chapter_id
    )
    SELECT 1
    FROM subordinates
    WHERE subordinates.chapter_id = _target_chapter_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.can_manage_apssi_chapter(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_apssi_chapter(uuid, uuid) TO authenticated;

ALTER TABLE public.coach_apssi_profiles
  ADD COLUMN IF NOT EXISTS dpc_reviewed_by uuid REFERENCES auth.users(id) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS dpc_reviewed_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS dpc_notes text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS rejection_reason text DEFAULT NULL;

UPDATE public.coach_apssi_profiles
SET registration_status = 'rejected',
    rejection_reason = coalesce(rejection_reason, 'Pengajuan lama perlu dilengkapi dan diajukan kembali.')
WHERE registration_status = 'draft';

ALTER TABLE public.coach_apssi_profiles
  DROP CONSTRAINT IF EXISTS coach_apssi_profiles_registration_status_check;
ALTER TABLE public.coach_apssi_profiles
  ADD CONSTRAINT coach_apssi_profiles_registration_status_check
  CHECK (registration_status IN (
    'pending', 'verified_dpc', 'registered', 'rejected', 'suspended', 'banned'
  ));

DROP POLICY IF EXISTS "Coaches and association admins read APSSI profiles"
  ON public.coach_apssi_profiles;
CREATE POLICY "Coaches and APSSI chapter managers read profiles"
  ON public.coach_apssi_profiles FOR SELECT TO authenticated
  USING (
    coach_user_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (SELECT public.can_manage_apssi_chapter((SELECT auth.uid()), chapter_id))
  );

DROP POLICY IF EXISTS "Coaches and admins read own documents" ON storage.objects;
CREATE POLICY "Coaches and APSSI chapter managers read coach documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'coach-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
      OR EXISTS (
        SELECT 1
        FROM public.coach_apssi_profiles AS profile
        WHERE profile.coach_user_id::text = (storage.foldername(name))[1]
          AND public.can_manage_apssi_chapter((SELECT auth.uid()), profile.chapter_id)
      )
    )
  );

DROP FUNCTION IF EXISTS public.review_coach_kta_application(uuid, text, text);
DROP FUNCTION IF EXISTS public.review_coach_kta_application(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.review_coach_kta_application(
  uuid, text, text, date, text, text, text, text, text, text
);
CREATE FUNCTION public.review_coach_kta_application(
  _profile_id uuid,
  _stage text,
  _decision text,
  _notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.coach_apssi_profiles%ROWTYPE;
  v_token text;
  v_kta_number text;
  v_authorized_dpd boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;
  IF _stage IS NULL OR _stage NOT IN ('dpc', 'dpd') THEN
    RAISE EXCEPTION 'Tahap verifikasi tidak valid' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile
  FROM public.coach_apssi_profiles
  WHERE id = _profile_id
  FOR UPDATE;
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Profil KTA tidak ditemukan' USING ERRCODE = 'P0002';
  END IF;

  IF _stage = 'dpc' THEN
    IF _decision IS NULL OR _decision NOT IN ('recommend', 'reject') THEN
      RAISE EXCEPTION 'Keputusan DPC tidak valid' USING ERRCODE = '22023';
    END IF;
    IF NOT public.can_manage_apssi_chapter(auth.uid(), v_profile.chapter_id) THEN
      RAISE EXCEPTION 'Anda tidak berwenang mengelola wilayah pengajuan ini' USING ERRCODE = '42501';
    END IF;
    IF v_profile.registration_status <> 'pending' THEN
      RAISE EXCEPTION 'Pengajuan tidak lagi menunggu pemeriksaan DPC' USING ERRCODE = '22023';
    END IF;

    IF _decision = 'recommend' THEN
      UPDATE public.coach_apssi_profiles
      SET registration_status = 'verified_dpc',
          dpc_reviewed_by = auth.uid(),
          dpc_reviewed_at = now(),
          dpc_notes = nullif(btrim(_notes), ''),
          rejection_reason = NULL,
          updated_at = now()
      WHERE id = _profile_id
      RETURNING * INTO v_profile;
    ELSE
      UPDATE public.coach_apssi_profiles
      SET registration_status = 'rejected',
          dpc_reviewed_by = auth.uid(),
          dpc_reviewed_at = now(),
          dpc_notes = nullif(btrim(_notes), ''),
          rejection_reason = coalesce(nullif(btrim(_notes), ''), 'Berkas belum memenuhi persyaratan DPC'),
          updated_at = now()
      WHERE id = _profile_id
      RETURNING * INTO v_profile;
    END IF;
  ELSE
    IF _decision IS NULL OR _decision NOT IN ('approve', 'reject') THEN
      RAISE EXCEPTION 'Keputusan DPD tidak valid' USING ERRCODE = '22023';
    END IF;
    SELECT public.has_role(auth.uid(), 'admin'::public.app_role)
      OR EXISTS (
        SELECT 1
        FROM public.apssi_officials AS official
        JOIN public.apssi_chapters AS chapter ON chapter.id = official.chapter_id
        WHERE official.user_id = auth.uid()
          AND official.status = 'active'
          AND CURRENT_DATE BETWEEN official.tenure_start AND official.tenure_end
          AND chapter.level IN ('pusat', 'provinsi')
            AND public.can_manage_apssi_chapter(auth.uid(), v_profile.chapter_id)
      )
    INTO v_authorized_dpd;
    IF NOT coalesce(v_authorized_dpd, false) THEN
      RAISE EXCEPTION 'Pengesahan KTA hanya untuk pengurus DPD/DPP atau admin' USING ERRCODE = '42501';
    END IF;
    IF v_profile.registration_status <> 'verified_dpc' THEN
      RAISE EXCEPTION 'Pengajuan belum direkomendasikan oleh DPC' USING ERRCODE = '22023';
    END IF;

    IF _decision = 'approve' THEN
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

      INSERT INTO public.user_roles (user_id, role)
      VALUES (v_profile.coach_user_id, 'coach'::public.app_role)
      ON CONFLICT (user_id, role) DO NOTHING;
    ELSE
      UPDATE public.coach_apssi_profiles
      SET registration_status = 'rejected',
          rejection_reason = coalesce(nullif(btrim(_notes), ''), 'Pengajuan tidak disahkan oleh DPD'),
          updated_at = now()
      WHERE id = _profile_id
      RETURNING * INTO v_profile;
    END IF;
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
    'dpc_reviewed_by', v_profile.dpc_reviewed_by,
    'dpc_reviewed_at', v_profile.dpc_reviewed_at,
    'dpc_notes', v_profile.dpc_notes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_coach_kta_application(uuid, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_coach_kta_application(uuid, text, text, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.get_current_apssi_officer_context()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_context jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  IF public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RETURN jsonb_build_object(
      'chapter_id', NULL,
      'chapter_name', NULL,
      'chapter_level', NULL,
      'position', NULL,
      'sk_number', NULL,
      'is_admin', true
    );
  END IF;

  SELECT jsonb_build_object(
    'chapter_id', chapter.id,
    'chapter_name', chapter.name,
    'chapter_level', chapter.level,
    'position', official.position,
    'sk_number', official.sk_number,
    'is_admin', false
  )
  INTO v_context
  FROM public.apssi_officials AS official
  JOIN public.apssi_chapters AS chapter ON chapter.id = official.chapter_id
  WHERE official.user_id = auth.uid()
    AND official.status = 'active'
    AND CURRENT_DATE BETWEEN official.tenure_start AND official.tenure_end
  ORDER BY CASE chapter.level
    WHEN 'pusat' THEN 1
    WHEN 'provinsi' THEN 2
    WHEN 'kab_kota' THEN 3
    WHEN 'korwil' THEN 4
    ELSE 5
  END, official.tenure_start DESC
  LIMIT 1;

  RETURN v_context;
END;
$$;

REVOKE ALL ON FUNCTION public.get_current_apssi_officer_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_apssi_officer_context() TO authenticated;