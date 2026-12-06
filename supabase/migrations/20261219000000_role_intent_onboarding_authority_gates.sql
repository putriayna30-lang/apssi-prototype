CREATE OR REPLACE FUNCTION public.complete_account_onboarding(p_selected_intent text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_email_confirmed_at timestamptz;
  v_completed_at timestamptz;
  v_selected_intent text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan';
  END IF;

  IF p_selected_intent IS NULL OR p_selected_intent NOT IN (
    'parent', 'player', 'scout', 'coach', 'club_admin', 'referee', 'general'
  ) THEN
    RAISE EXCEPTION 'Pilihan peran tidak valid' USING ERRCODE = '22023';
  END IF;

  SELECT auth_user.email_confirmed_at
  INTO v_email_confirmed_at
  FROM auth.users AS auth_user
  WHERE auth_user.id = v_user_id;

  IF v_email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Konfirmasi email diperlukan sebelum aktivasi';
  END IF;

  UPDATE public.account_onboarding AS onboarding
  SET selected_intent = p_selected_intent,
      completed_at = now()
  WHERE onboarding.user_id = v_user_id
    AND onboarding.completed_at IS NULL
  RETURNING onboarding.selected_intent, onboarding.completed_at
  INTO v_selected_intent, v_completed_at;

  IF NOT FOUND THEN
    SELECT onboarding.selected_intent, onboarding.completed_at
    INTO v_selected_intent, v_completed_at
    FROM public.account_onboarding AS onboarding
    WHERE onboarding.user_id = v_user_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data aktivasi akun tidak ditemukan';
    END IF;

    IF v_selected_intent IS DISTINCT FROM p_selected_intent THEN
      RAISE EXCEPTION 'Pilihan peran sudah dikunci setelah onboarding';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'completed', v_completed_at IS NOT NULL,
    'selected_intent', v_selected_intent,
    'account_status', 'active'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_account_onboarding(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_account_onboarding(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_link_account_entities()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN (SELECT auth.uid()) IS NULL THEN false
    ELSE (
      EXISTS (
        SELECT 1
        FROM auth.users AS auth_user
        WHERE auth_user.id = (SELECT auth.uid())
          AND auth_user.email_confirmed_at IS NOT NULL
      )
      AND EXISTS (
        SELECT 1
        FROM public.account_onboarding AS onboarding
        WHERE onboarding.user_id = (SELECT auth.uid())
          AND onboarding.completed_at IS NOT NULL
      )
    )
    OR EXISTS (
      SELECT 1
      FROM public.account_role_applications AS application
      WHERE application.user_id = (SELECT auth.uid())
        AND application.status = 'verified'
    )
    OR jsonb_array_length(coalesce(
      public.get_user_active_roles((SELECT auth.uid())) -> 'roles',
      '[]'::jsonb
    )) > 0
  END;
$$;

REVOKE ALL ON FUNCTION public.can_link_account_entities() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_link_account_entities() TO authenticated;

CREATE OR REPLACE FUNCTION public.require_verified_account_for_parent_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.can_link_account_entities() THEN
    RAISE EXCEPTION 'Aktivasi akun diperlukan sebelum mengajukan tautan pemain'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.require_verified_account_for_parent_link() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.register_club_application(
  _name text,
  _city text,
  _contact_name text,
  _contact_phone text,
  _address text DEFAULT NULL,
  _founded_year integer DEFAULT NULL,
  _legal_entity_type text DEFAULT 'Perkumpulan',
  _registration_number text DEFAULT NULL,
  _document_url text DEFAULT NULL,
  _logo_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_club_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM auth.users AS auth_user
    JOIN public.account_onboarding AS onboarding ON onboarding.user_id = auth_user.id
    WHERE auth_user.id = v_user_id
      AND auth_user.email_confirmed_at IS NOT NULL
      AND onboarding.completed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Aktivasi akun diperlukan sebelum mendaftarkan SSB' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(btrim(_name), '') IS NULL OR NULLIF(btrim(_city), '') IS NULL THEN
    RAISE EXCEPTION 'Nama klub dan kota wajib diisi' USING ERRCODE = '22023';
  END IF;
  IF NULLIF(btrim(_contact_name), '') IS NULL OR NULLIF(btrim(_contact_phone), '') IS NULL THEN
    RAISE EXCEPTION 'Nama penanggung jawab dan nomor WhatsApp resmi wajib diisi' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.clubs (
    name, city, applicant_user_id, contact_name, contact_phone,
    address, founded_year, legal_entity_type, registration_number,
    document_url, logo_url, legal_status, verified
  ) VALUES (
    btrim(_name), btrim(_city), v_user_id, btrim(_contact_name), btrim(_contact_phone),
    NULLIF(btrim(_address), ''), _founded_year, coalesce(NULLIF(btrim(_legal_entity_type), ''), 'Perkumpulan'),
    NULLIF(btrim(_registration_number), ''), NULLIF(btrim(_document_url), ''), NULLIF(btrim(_logo_url), ''),
    'pending', false
  )
  RETURNING id INTO v_club_id;

  INSERT INTO public.club_members (club_id, user_id, role)
  VALUES (v_club_id, v_user_id, 'admin')
  ON CONFLICT (club_id, user_id) DO UPDATE SET role = 'admin';

  RETURN jsonb_build_object('club_id', v_club_id, 'name', btrim(_name), 'status', 'pending');
END;
$$;

REVOKE ALL ON FUNCTION public.register_club_application FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_club_application TO authenticated, service_role;

ALTER TABLE public.scout_profiles
  ALTER COLUMN verification_status SET DEFAULT 'pending';