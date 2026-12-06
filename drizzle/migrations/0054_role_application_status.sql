CREATE TABLE IF NOT EXISTS public.account_role_applications (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role_key text NOT NULL CHECK (
    role_key IN ('parent', 'player', 'scout', 'coach', 'club_admin', 'referee', 'general')
  ),
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'verified', 'rejected', 'suspended')
  ),
  authority_type text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id),
  rejection_reason text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.account_role_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.account_role_applications FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.account_role_applications TO authenticated;
GRANT ALL ON TABLE public.account_role_applications TO service_role;

CREATE POLICY "Users read own role application"
  ON public.account_role_applications
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE INDEX IF NOT EXISTS account_role_applications_status_idx
  ON public.account_role_applications (status, submitted_at DESC);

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
  v_status text;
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

  IF p_selected_intent = 'general' THEN
    v_status := 'verified';
  ELSE
    v_status := 'pending';
  END IF;

  INSERT INTO public.account_role_applications (
    user_id,
    role_key,
    status,
    submitted_at,
    updated_at
  )
  VALUES (
    v_user_id,
    p_selected_intent,
    v_status,
    now(),
    now()
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN jsonb_build_object(
    'completed', v_completed_at IS NOT NULL,
    'selected_intent', v_selected_intent,
    'application_status', v_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_account_onboarding(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_account_onboarding(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_account_role_status(p_user_id uuid DEFAULT auth.uid())
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'role_key', application.role_key,
    'status', application.status,
    'authority_type', application.authority_type,
    'submitted_at', application.submitted_at,
    'reviewed_at', application.reviewed_at,
    'rejection_reason', application.rejection_reason
  )
  FROM public.account_role_applications AS application
  WHERE application.user_id = p_user_id
    AND (
      auth.uid() = p_user_id
      OR coalesce(auth.jwt() ->> 'role', '') = 'service_role'
    );
$$;

REVOKE ALL ON FUNCTION public.get_account_role_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_account_role_status(uuid) TO authenticated, service_role;
