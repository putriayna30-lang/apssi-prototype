ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS bola_id text;

ALTER TABLE public.profiles
  ALTER COLUMN bola_id SET DEFAULT (
    'BID-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20))
  );

INSERT INTO public.profiles (id, display_name)
SELECT
  auth_user.id,
  COALESCE(
    NULLIF(auth_user.raw_user_meta_data ->> 'full_name', ''),
    NULLIF(auth_user.raw_user_meta_data ->> 'name', ''),
    split_part(COALESCE(auth_user.email, ''), '@', 1)
  )
FROM auth.users AS auth_user
LEFT JOIN public.profiles AS profile ON profile.id = auth_user.id
WHERE profile.id IS NULL
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles
SET bola_id = 'BID-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20))
WHERE bola_id IS NULL;

ALTER TABLE public.profiles
  ALTER COLUMN bola_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_bola_id_uidx
  ON public.profiles (bola_id);

CREATE OR REPLACE FUNCTION public.assign_and_protect_bola_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.bola_id := 'BID-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20));
  ELSIF NEW.bola_id IS DISTINCT FROM OLD.bola_id THEN
    RAISE EXCEPTION 'BolaID akun tidak dapat diubah';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.assign_and_protect_bola_id() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER profiles_assign_and_protect_bola_id
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.assign_and_protect_bola_id();

CREATE TABLE public.account_onboarding (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  selected_intent text CHECK (
    selected_intent IS NULL OR selected_intent IN (
      'parent', 'player', 'scout', 'coach', 'club_admin', 'referee', 'general'
    )
  ),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.account_onboarding ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.account_onboarding FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.account_onboarding TO authenticated;
GRANT ALL ON TABLE public.account_onboarding TO service_role;

CREATE POLICY "Users read own account onboarding"
  ON public.account_onboarding
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

INSERT INTO public.account_onboarding (user_id, completed_at)
SELECT auth_user.id, now()
FROM auth.users AS auth_user
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.handle_new_account_onboarding()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.account_onboarding (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_account_onboarding() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created_account_onboarding
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_account_onboarding();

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
  END IF;

  RETURN jsonb_build_object(
    'completed', v_completed_at IS NOT NULL,
    'selected_intent', v_selected_intent
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_account_onboarding(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_account_onboarding(text) TO authenticated;