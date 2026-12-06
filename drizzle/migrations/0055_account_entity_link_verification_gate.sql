CREATE OR REPLACE FUNCTION public.can_link_account_entities()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN (SELECT auth.uid()) IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.account_role_applications AS application
      WHERE application.user_id = (SELECT auth.uid())
        AND application.status = 'verified'
    ) OR jsonb_array_length(coalesce(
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
    RAISE EXCEPTION 'Verifikasi akun atau peran aktif diperlukan sebelum menautkan pemain'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.require_verified_account_for_parent_link() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER parent_link_claim_requires_verified_account
  BEFORE INSERT ON public.parent_link_claims
  FOR EACH ROW
  EXECUTE FUNCTION public.require_verified_account_for_parent_link();