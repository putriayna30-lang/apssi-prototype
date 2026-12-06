CREATE OR REPLACE FUNCTION public.review_coach_license(
  p_license_id uuid,
  p_status text,
  p_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_license public.coach_licenses%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(
    public.has_role(auth.uid(), 'admin'::public.app_role), false
  ) THEN
    RAISE EXCEPTION 'Only association admins may review coach licenses'
      USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('verified', 'rejected') THEN
    RAISE EXCEPTION 'Invalid coach license review status: %', p_status
      USING ERRCODE = '22023';
  END IF;

  IF p_status = 'rejected' AND NULLIF(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'A rejection reason is required'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.coach_licenses
  SET status = p_status,
      verified_at = now(),
      verified_by = auth.uid(),
      rejection_reason = CASE
        WHEN p_status = 'rejected' THEN btrim(p_reason)
        ELSE NULL
      END
  WHERE id = p_license_id
  RETURNING * INTO v_license;

  IF v_license.id IS NULL THEN
    RAISE EXCEPTION 'Coach license not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_status = 'verified' THEN
    UPDATE public.coach_apssi_profiles
    SET license_level = v_license.license_level,
        license_number = v_license.license_number,
        license_year = v_license.issued_year,
        registration_status = CASE
          WHEN registration_status IN ('verified_dpc', 'pending') THEN 'registered'
          ELSE registration_status
        END,
        dpc_notes = coalesce(dpc_notes, '') || CASE
          WHEN dpc_notes IS NULL OR btrim(dpc_notes) = '' THEN
            'Lisensi PSSI terverifikasi otomatis pada ' || to_char(now(), 'YYYY-MM-DD')
          ELSE
            '; Lisensi PSSI terverifikasi otomatis pada ' || to_char(now(), 'YYYY-MM-DD')
        END,
        updated_at = now()
    WHERE coach_user_id = v_license.coach_user_id;
  ELSE
    UPDATE public.coach_apssi_profiles
    SET dpc_notes = coalesce(dpc_notes, '') || CASE
          WHEN dpc_notes IS NULL OR btrim(dpc_notes) = '' THEN
            'Lisensi PSSI ditolak: ' || btrim(p_reason)
          ELSE
            '; Lisensi PSSI ditolak: ' || btrim(p_reason)
        END,
        updated_at = now()
    WHERE coach_user_id = v_license.coach_user_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_coach_license(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_coach_license(uuid, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.check_coach_match_eligibility(
  p_coach_user_id uuid,
  p_club_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_member_role text;
  v_profile public.coach_apssi_profiles%ROWTYPE;
  v_license public.coach_licenses%ROWTYPE;
  v_sanction public.disciplinary_sanctions%ROWTYPE;
  v_reasons text[] := '{}'::text[];
  v_club_valid boolean;
  v_kta_valid boolean;
  v_license_valid boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT (
    v_uid = p_coach_user_id
    OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
    OR coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
  ) THEN
    RAISE EXCEPTION 'Akses pemeriksaan kelayakan tidak diizinkan'
      USING ERRCODE = '42501';
  END IF;

  SELECT cm.role INTO v_member_role
  FROM public.club_members cm
  WHERE cm.club_id = p_club_id
    AND cm.user_id = p_coach_user_id
    AND cm.role IN ('coach', 'admin')
  LIMIT 1;

  v_club_valid := v_member_role IS NOT NULL;
  IF NOT v_club_valid THEN
    v_reasons := array_append(v_reasons, 'Pelatih tidak terdaftar sebagai coach/admin aktif di SSB.');
  END IF;

  SELECT cp.* INTO v_profile
  FROM public.coach_apssi_profiles cp
  WHERE cp.coach_user_id = p_coach_user_id
  ORDER BY cp.created_at DESC
  LIMIT 1;

  v_kta_valid := v_profile.id IS NOT NULL
    AND v_profile.registration_status = 'registered';
  IF v_profile.id IS NULL THEN
    v_reasons := array_append(v_reasons, 'Profil KTA APSSI belum tersedia.');
  ELSIF v_profile.registration_status <> 'registered' THEN
    v_reasons := array_append(v_reasons, 'KTA APSSI belum aktif atau sedang ' || v_profile.registration_status || '.');
  END IF;

  SELECT cl.* INTO v_license
  FROM public.coach_licenses cl
  WHERE cl.coach_user_id = p_coach_user_id
    AND cl.status = 'verified'
    AND (cl.expiry_date IS NULL OR cl.expiry_date >= CURRENT_DATE)
  ORDER BY
    CASE cl.license_level
      WHEN 'AFC_PRO' THEN 1
      WHEN 'AFC_A' THEN 2
      WHEN 'AFC_B' THEN 3
      WHEN 'AFC_C' THEN 4
      WHEN 'PSSI_D' THEN 5
      WHEN 'GRASSROOTS' THEN 6
      ELSE 7
    END,
    cl.expiry_date DESC NULLS LAST
  LIMIT 1;

  v_license_valid := v_license.id IS NOT NULL;
  IF NOT v_license_valid THEN
    v_reasons := array_append(v_reasons, 'Lisensi PSSI belum terverifikasi atau telah kedaluwarsa.');
  END IF;

  SELECT ds.* INTO v_sanction
  FROM public.disciplinary_sanctions ds
  WHERE ds.target_type = 'coach'
    AND ds.target_id = p_coach_user_id
    AND ds.status = 'active'
    AND ds.start_date <= CURRENT_DATE
    AND (ds.end_date IS NULL OR ds.end_date >= CURRENT_DATE)
  ORDER BY ds.created_at DESC
  LIMIT 1;

  IF v_sanction.id IS NOT NULL THEN
    v_reasons := array_append(v_reasons, 'Pelatih sedang terkena sanksi Komdis ' || coalesce(v_sanction.sk_decision_number, '') || '.');
  END IF;

  RETURN jsonb_build_object(
    'is_eligible', v_club_valid AND v_kta_valid AND v_license_valid AND v_sanction.id IS NULL,
    'club_member', jsonb_build_object('is_valid', v_club_valid, 'role', v_member_role),
    'apssi_kta', jsonb_build_object(
      'is_valid', v_kta_valid,
      'status', v_profile.registration_status,
      'kta_number', v_profile.kta_number
    ),
    'pssi_license', jsonb_build_object(
      'is_valid', v_license_valid,
      'level', v_license.license_level,
      'number', v_license.license_number
    ),
    'sanction', jsonb_build_object(
      'is_banned', v_sanction.id IS NOT NULL,
      'sk_number', v_sanction.sk_decision_number,
      'end_date', v_sanction.end_date
    ),
    'ineligibility_reasons', v_reasons
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_coach_match_eligibility(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_coach_match_eligibility(uuid, uuid) TO authenticated, service_role;
