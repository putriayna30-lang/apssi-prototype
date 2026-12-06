CREATE OR REPLACE FUNCTION public.get_user_active_roles(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_roles text[] := ARRAY[]::text[];
  v_preferences jsonb := '{}'::jsonb;
  v_primary_role text;
  v_club_names jsonb := '[]'::jsonb;
  v_official_position text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID wajib diisi';
  END IF;

  IF auth.uid() IS DISTINCT FROM p_user_id
    AND coalesce(auth.jwt() ->> 'role', '') <> 'service_role' THEN
    RAISE EXCEPTION 'Tidak diizinkan membaca peran pengguna lain';
  END IF;

  SELECT coalesce(profile.preferences, '{}'::jsonb)
  INTO v_preferences
  FROM public.profiles AS profile
  WHERE profile.id = p_user_id;

  IF EXISTS (
    SELECT 1 FROM public.user_roles AS user_role
    WHERE user_role.user_id = p_user_id AND user_role.role::text = 'admin'
  ) THEN v_roles := array_append(v_roles, 'association'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_roles AS user_role
    WHERE user_role.user_id = p_user_id AND user_role.role::text = 'organizer'
  ) THEN v_roles := array_append(v_roles, 'organizer'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_roles AS user_role
    WHERE user_role.user_id = p_user_id AND user_role.role::text = 'coach'
  ) OR EXISTS (
    SELECT 1 FROM public.coach_apssi_profiles AS coach_profile
    WHERE coach_profile.coach_user_id = p_user_id
      AND coach_profile.registration_status = 'registered'
  ) OR EXISTS (
    SELECT 1 FROM public.club_members AS membership
    WHERE membership.user_id = p_user_id AND membership.role = 'coach'
  ) THEN v_roles := array_append(v_roles, 'coach'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.apssi_officials AS official
    WHERE official.user_id = p_user_id
      AND official.status = 'active'
      AND official.tenure_start <= current_date
      AND official.tenure_end >= current_date
  ) THEN v_roles := array_append(v_roles, 'apssi_officer'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.club_members AS membership
    WHERE membership.user_id = p_user_id
      AND membership.role IN ('admin', 'owner', 'staff')
  ) THEN v_roles := array_append(v_roles, 'ssb'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.player_links AS link
    WHERE link.user_id = p_user_id AND link.relation = 'parent'
  ) THEN v_roles := array_append(v_roles, 'parent'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.player_links AS link
    WHERE link.user_id = p_user_id AND link.relation = 'self'
  ) THEN v_roles := array_append(v_roles, 'player'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.referee_licenses AS license
    WHERE license.referee_user_id = p_user_id AND license.status = 'verified'
  ) THEN v_roles := array_append(v_roles, 'referee'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.scout_profiles AS scout
    WHERE scout.user_id = p_user_id AND scout.verification_status = 'verified'
  ) THEN v_roles := array_append(v_roles, 'scout'); END IF;

  SELECT coalesce(jsonb_agg(club.name ORDER BY club.name), '[]'::jsonb)
  INTO v_club_names
  FROM public.club_members AS membership
  JOIN public.clubs AS club ON club.id = membership.club_id
  WHERE membership.user_id = p_user_id
    AND membership.role IN ('admin', 'owner', 'staff');

  SELECT official.position
  INTO v_official_position
  FROM public.apssi_officials AS official
  WHERE official.user_id = p_user_id
    AND official.status = 'active'
    AND official.tenure_start <= current_date
    AND official.tenure_end >= current_date
  ORDER BY official.tenure_start DESC
  LIMIT 1;

  IF v_preferences ->> 'last_active_role' = ANY(v_roles) THEN
    v_primary_role := v_preferences ->> 'last_active_role';
  ELSIF v_preferences ->> 'default_role' = ANY(v_roles) THEN
    v_primary_role := v_preferences ->> 'default_role';
  ELSE
    v_primary_role := v_roles[1];
  END IF;

  RETURN jsonb_build_object(
    'roles', to_jsonb(v_roles),
    'primary_role', v_primary_role,
    'club_names', v_club_names,
    'official_position', v_official_position
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_user_active_roles(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_active_roles(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_user_active_role(p_role text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_active_roles jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan';
  END IF;

  v_active_roles := public.get_user_active_roles(v_user_id);
  IF NOT coalesce((v_active_roles -> 'roles') ? p_role, false) THEN
    RAISE EXCEPTION 'Role tidak sah untuk akun ini';
  END IF;

  UPDATE public.profiles
  SET preferences = coalesce(preferences, '{}'::jsonb)
    || jsonb_build_object('last_active_role', p_role)
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil pengguna tidak ditemukan';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_user_active_role(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_user_active_role(text) TO authenticated;