ALTER TABLE public.disciplinary_sanctions
  DROP CONSTRAINT IF EXISTS disciplinary_sanctions_target_type_check;

ALTER TABLE public.disciplinary_sanctions
  ADD CONSTRAINT disciplinary_sanctions_target_type_check
  CHECK (target_type IN ('coach', 'club', 'referee', 'player'));

CREATE OR REPLACE FUNCTION public.issue_disciplinary_sanction(
  p_target_type text,
  p_target_id uuid,
  p_target_name text,
  p_issuer_org text,
  p_violation_category text,
  p_sanction_type text,
  p_sk_decision_number text,
  p_reason text,
  p_end_date date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sanction_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only association admins may issue disciplinary sanctions'
      USING ERRCODE = '42501';
  END IF;

  IF p_target_type IS NULL OR p_target_type NOT IN ('coach', 'club', 'referee') THEN
    RAISE EXCEPTION 'Invalid disciplinary target type' USING ERRCODE = '22023';
  END IF;
  IF p_target_id IS NULL OR NULLIF(btrim(p_target_name), '') IS NULL THEN
    RAISE EXCEPTION 'A target ID and name are required' USING ERRCODE = '22023';
  END IF;
  IF NULLIF(btrim(p_sk_decision_number), '') IS NULL OR NULLIF(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'A decision number and reason are required' USING ERRCODE = '22023';
  END IF;
  IF p_end_date IS NOT NULL AND p_end_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'Sanction end date cannot be in the past' USING ERRCODE = '22023';
  END IF;

  IF p_target_type = 'coach' AND NOT EXISTS (
    SELECT 1 FROM public.coach_apssi_profiles WHERE coach_user_id = p_target_id
  ) THEN
    RAISE EXCEPTION 'Target coach not found' USING ERRCODE = '22023';
  END IF;
  IF p_target_type = 'club' AND NOT EXISTS (
    SELECT 1 FROM public.clubs WHERE id = p_target_id
  ) THEN
    RAISE EXCEPTION 'Target club not found' USING ERRCODE = '22023';
  END IF;
  IF p_target_type = 'referee' AND NOT EXISTS (
    SELECT 1 FROM public.referee_licenses WHERE referee_user_id = p_target_id
  ) THEN
    RAISE EXCEPTION 'Target referee not found' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.disciplinary_sanctions (
    target_type, target_id, target_name, issuer_org, violation_category,
    sanction_type, sk_decision_number, end_date, reason, created_by
  )
  VALUES (
    p_target_type, p_target_id, btrim(p_target_name), p_issuer_org, p_violation_category,
    p_sanction_type, btrim(p_sk_decision_number), p_end_date, btrim(p_reason), auth.uid()
  )
  RETURNING id INTO v_sanction_id;

  IF p_target_type = 'coach' AND p_sanction_type IN ('skorsing_sementara', 'banned_permanen') THEN
    UPDATE public.coach_apssi_profiles
    SET registration_status = CASE
      WHEN p_sanction_type = 'banned_permanen' THEN 'banned'
      ELSE 'suspended'
    END,
    updated_at = now()
    WHERE coach_user_id = p_target_id;
  ELSIF p_target_type = 'club'
    AND p_violation_category IN ('pencurian_umur', 'pemalsuan_dokumen') THEN
    UPDATE public.clubs
    SET verification_status = 'suspended'
    WHERE id = p_target_id;
  END IF;

  RETURN v_sanction_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_association_delegated_matches(p_tournament_id uuid DEFAULT NULL)
RETURNS TABLE (
  match_id uuid,
  tournament_id uuid,
  tournament_name text,
  category_code text,
  home_team_name text,
  away_team_name text,
  match_date date,
  kickoff_time time,
  venue text,
  referee_id uuid,
  referee_name text,
  referee_license_level text,
  status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Akses hanya untuk admin asosiasi' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    m.id AS match_id,
    t.id AS tournament_id,
    t.name AS tournament_name,
    tc.code AS category_code,
    c_home.name AS home_team_name,
    c_away.name AS away_team_name,
    m.match_date,
    m.kickoff_time,
    m.venue,
    m.referee_id,
    rl.referee_name,
    rl.license_level,
    m.status
  FROM public.matches m
  JOIN public.tournaments t ON t.id = m.tournament_id
  LEFT JOIN public.tournament_categories tc ON tc.id = m.category_id
  JOIN public.clubs c_home ON c_home.id = m.home_team_id
  JOIN public.clubs c_away ON c_away.id = m.away_team_id
  LEFT JOIN public.referee_licenses rl ON rl.referee_user_id = m.referee_id
  WHERE t.referee_assignment_authority = 'association'
    AND (p_tournament_id IS NULL OR t.id = p_tournament_id)
  ORDER BY m.match_date ASC, m.kickoff_time ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_eligible_referees_for_assignment()
RETURNS TABLE (
  referee_user_id uuid,
  referee_name text,
  referee_id_code text,
  license_level text,
  region text,
  expiry_date date
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (
    coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR coalesce(public.has_role(auth.uid(), 'organizer'::public.app_role), false)
  ) THEN
    RAISE EXCEPTION 'Akses tidak diizinkan' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    rl.referee_user_id,
    rl.referee_name,
    rl.referee_id_code,
    rl.license_level,
    rl.region,
    rl.expiry_date
  FROM public.referee_licenses rl
  WHERE rl.status = 'verified'
    AND (rl.expiry_date IS NULL OR rl.expiry_date >= CURRENT_DATE)
    AND NOT EXISTS (
      SELECT 1
      FROM public.disciplinary_sanctions ds
      WHERE ds.target_type = 'referee'
        AND ds.target_id = rl.referee_user_id
        AND ds.status = 'active'
    )
  ORDER BY rl.referee_name ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_disciplinary_sanction(text, uuid, text, text, text, text, text, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_disciplinary_sanction(text, uuid, text, text, text, text, text, text, date) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_association_delegated_matches(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_eligible_referees_for_assignment() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_association_delegated_matches(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_eligible_referees_for_assignment() TO authenticated, service_role;
