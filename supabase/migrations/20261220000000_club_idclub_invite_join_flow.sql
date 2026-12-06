ALTER TABLE public.clubs ADD COLUMN IF NOT EXISTS club_code text;

UPDATE public.clubs
SET club_code = 'IDCLUB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
WHERE club_code IS NULL
  AND legal_status = 'verified'
  AND verified IS TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS clubs_club_code_uidx
  ON public.clubs (club_code)
  WHERE club_code IS NOT NULL;
ALTER TABLE public.clubs
  ADD CONSTRAINT clubs_club_code_format_check
  CHECK (club_code IS NULL OR club_code ~ '^IDCLUB-[A-F0-9]{12}$');

CREATE OR REPLACE FUNCTION public.sync_verified_club_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.legal_status = 'verified' AND NEW.verified IS TRUE THEN
    IF NEW.club_code IS NULL THEN
      NEW.club_code := 'IDCLUB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    END IF;
  ELSE
    NEW.club_code := NULL;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_verified_club_code() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER clubs_sync_verified_club_code
  BEFORE INSERT OR UPDATE ON public.clubs
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_verified_club_code();

CREATE TABLE public.club_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  requester_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requester_email text NOT NULL,
  requested_role text NOT NULL CHECK (requested_role IN ('admin', 'staff', 'coach')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX club_join_requests_one_pending_per_user_idx
  ON public.club_join_requests (club_id, requester_user_id)
  WHERE status = 'pending';
CREATE INDEX club_join_requests_admin_queue_idx
  ON public.club_join_requests (club_id, status, created_at DESC);

ALTER TABLE public.club_join_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.club_join_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.club_join_requests TO authenticated;
GRANT ALL ON TABLE public.club_join_requests TO service_role;

CREATE POLICY "Requesters and club admins read join requests"
  ON public.club_join_requests FOR SELECT TO authenticated
  USING (
    requester_user_id = (SELECT auth.uid())
    OR public.is_club_member(club_id, 'admin')
  );

CREATE TABLE public.club_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  invited_email text NOT NULL,
  invited_role text NOT NULL CHECK (invited_role IN ('admin', 'staff', 'coach')),
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid NOT NULL REFERENCES auth.users(id),
  accepted_by uuid REFERENCES auth.users(id),
  accepted_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX club_invitations_one_pending_email_idx
  ON public.club_invitations (club_id, invited_email)
  WHERE status = 'pending';

ALTER TABLE public.club_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.club_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.club_invitations TO authenticated;
GRANT ALL ON TABLE public.club_invitations TO service_role;

CREATE POLICY "Club admins read their invitations"
  ON public.club_invitations FOR SELECT TO authenticated
  USING (public.is_club_member(club_id, 'admin'));

CREATE OR REPLACE FUNCTION public.search_verified_clubs(p_club_code text)
RETURNS TABLE (club_code text, name text, city text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT club.club_code, club.name, club.city
  FROM public.clubs AS club
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND upper(club.club_code) = upper(btrim(coalesce(p_club_code, '')))
    AND club.legal_status = 'verified'
    AND club.verified IS TRUE
    AND coalesce(club.verification_status, 'active') = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.request_club_membership(
  p_club_code text,
  p_requested_role text DEFAULT 'admin'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text;
  v_club_id uuid;
  v_request_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;
  IF p_requested_role NOT IN ('admin', 'staff', 'coach') THEN
    RAISE EXCEPTION 'Peran klub tidak valid' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.account_onboarding AS onboarding
    WHERE onboarding.user_id = v_user_id AND onboarding.completed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Aktivasi akun diperlukan sebelum meminta bergabung' USING ERRCODE = '42501';
  END IF;
  SELECT lower(auth_user.email) INTO v_email
  FROM auth.users AS auth_user
  WHERE auth_user.id = v_user_id AND auth_user.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Email akun harus dikonfirmasi sebelum meminta bergabung' USING ERRCODE = '42501';
  END IF;

  SELECT club.id INTO v_club_id
  FROM public.clubs AS club
  WHERE upper(club.club_code) = upper(btrim(coalesce(p_club_code, '')))
    AND club.legal_status = 'verified'
    AND club.verified IS TRUE
    AND coalesce(club.verification_status, 'active') = 'active';
  IF v_club_id IS NULL THEN
    RAISE EXCEPTION 'IDClub tidak ditemukan atau klub belum terverifikasi' USING ERRCODE = 'P0002';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.club_members AS member
    WHERE member.club_id = v_club_id AND member.user_id = v_user_id
  ) THEN
    RETURN jsonb_build_object('status', 'already_member');
  END IF;

  INSERT INTO public.club_join_requests (club_id, requester_user_id, requester_email, requested_role)
  VALUES (v_club_id, v_user_id, v_email, p_requested_role)
  ON CONFLICT (club_id, requester_user_id) WHERE status = 'pending' DO NOTHING
  RETURNING id INTO v_request_id;

  IF v_request_id IS NULL THEN
    SELECT request.id INTO v_request_id
    FROM public.club_join_requests AS request
    WHERE request.club_id = v_club_id
      AND request.requester_user_id = v_user_id
      AND request.status = 'pending';
  END IF;

  RETURN jsonb_build_object('status', 'pending', 'request_id', v_request_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.review_club_membership_request(
  p_request_id uuid,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request public.club_join_requests%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR p_decision IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Autentikasi dan keputusan valid diperlukan' USING ERRCODE = '42501';
  END IF;

  SELECT request.* INTO v_request
  FROM public.club_join_requests AS request
  WHERE request.id = p_request_id
  FOR UPDATE;
  IF v_request.id IS NULL OR v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'Permintaan tidak ditemukan atau sudah ditinjau' USING ERRCODE = 'P0002';
  END IF;
  IF NOT public.is_club_member(v_request.club_id, 'admin') THEN
    RAISE EXCEPTION 'Hanya admin SSB terkait yang dapat meninjau permintaan' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.clubs AS club
    WHERE club.id = v_request.club_id
      AND club.legal_status = 'verified'
      AND club.verified IS TRUE
      AND coalesce(club.verification_status, 'active') = 'active'
  ) THEN
    RAISE EXCEPTION 'Klub harus terverifikasi sebelum menerima anggota' USING ERRCODE = '42501';
  END IF;
  IF p_decision = 'rejected' AND NULLIF(btrim(p_note), '') IS NULL THEN
    RAISE EXCEPTION 'Alasan penolakan wajib diisi' USING ERRCODE = '22023';
  END IF;

  IF p_decision = 'approved' THEN
    INSERT INTO public.club_members (club_id, user_id, role)
    VALUES (v_request.club_id, v_request.requester_user_id, v_request.requested_role)
    ON CONFLICT (club_id, user_id) DO NOTHING;
  END IF;

  UPDATE public.club_join_requests
  SET status = p_decision,
      review_note = NULLIF(btrim(p_note), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE id = p_request_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_club_invitation(
  p_club_id uuid,
  p_invited_email text,
  p_invited_role text DEFAULT 'admin'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires_at timestamptz := now() + interval '7 days';
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;
  IF p_invited_role NOT IN ('admin', 'staff', 'coach') THEN
    RAISE EXCEPTION 'Peran klub tidak valid' USING ERRCODE = '22023';
  END IF;
  IF NULLIF(btrim(p_invited_email), '') IS NULL OR position('@' IN p_invited_email) < 2 THEN
    RAISE EXCEPTION 'Email undangan tidak valid' USING ERRCODE = '22023';
  END IF;
  IF NOT public.is_club_member(p_club_id, 'admin') OR NOT EXISTS (
    SELECT 1 FROM public.clubs AS club
    WHERE club.id = p_club_id
      AND club.legal_status = 'verified'
      AND club.verified IS TRUE
      AND coalesce(club.verification_status, 'active') = 'active'
  ) THEN
    RAISE EXCEPTION 'Undangan hanya dapat dibuat admin SSB terverifikasi' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.club_invitations (
    club_id, invited_email, invited_role, token_hash, invited_by, expires_at
  ) VALUES (
    p_club_id,
    lower(btrim(p_invited_email)),
    p_invited_role,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    auth.uid(),
    v_expires_at
  )
  ON CONFLICT (club_id, invited_email) WHERE status = 'pending'
  DO UPDATE SET
    invited_role = EXCLUDED.invited_role,
    token_hash = EXCLUDED.token_hash,
    invited_by = EXCLUDED.invited_by,
    expires_at = EXCLUDED.expires_at,
    created_at = now();

  RETURN jsonb_build_object('token', v_token, 'expires_at', v_expires_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_club_invitation(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text;
  v_invitation public.club_invitations%ROWTYPE;
  v_club_name text;
BEGIN
  IF v_user_id IS NULL OR p_token IS NULL OR length(btrim(p_token)) <> 64 THEN
    RAISE EXCEPTION 'Autentikasi dan kode undangan diperlukan' USING ERRCODE = '42501';
  END IF;
  SELECT lower(auth_user.email) INTO v_email
  FROM auth.users AS auth_user
  WHERE auth_user.id = v_user_id AND auth_user.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.account_onboarding AS onboarding
    WHERE onboarding.user_id = v_user_id AND onboarding.completed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Akun harus aktif sebelum menerima undangan' USING ERRCODE = '42501';
  END IF;

  SELECT invitation.* INTO v_invitation
  FROM public.club_invitations AS invitation
  WHERE invitation.token_hash = encode(extensions.digest(btrim(p_token), 'sha256'), 'hex')
  FOR UPDATE;
  IF v_invitation.id IS NULL OR v_invitation.status <> 'pending' THEN
    RAISE EXCEPTION 'Undangan tidak ditemukan atau sudah digunakan' USING ERRCODE = 'P0002';
  END IF;
  IF v_invitation.expires_at <= now() THEN
    UPDATE public.club_invitations SET status = 'expired' WHERE id = v_invitation.id;
    RAISE EXCEPTION 'Undangan sudah kedaluwarsa' USING ERRCODE = 'P0002';
  END IF;
  IF v_invitation.invited_email <> v_email THEN
    RAISE EXCEPTION 'Undangan ini ditujukan ke email lain' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.clubs AS club
    WHERE club.id = v_invitation.club_id
      AND club.legal_status = 'verified'
      AND club.verified IS TRUE
      AND coalesce(club.verification_status, 'active') = 'active'
  ) THEN
    RAISE EXCEPTION 'SSB belum terverifikasi atau sedang dinonaktifkan' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.club_members (club_id, user_id, role)
  VALUES (v_invitation.club_id, v_user_id, v_invitation.invited_role)
  ON CONFLICT (club_id, user_id) DO NOTHING;

  UPDATE public.club_invitations
  SET status = 'accepted', accepted_by = v_user_id, accepted_at = now()
  WHERE id = v_invitation.id;

  SELECT club.name INTO v_club_name FROM public.clubs AS club WHERE club.id = v_invitation.club_id;
  RETURN jsonb_build_object(
    'club_id', v_invitation.club_id,
    'club_name', v_club_name,
    'role', v_invitation.invited_role,
    'status', 'accepted'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.search_verified_clubs(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_club_membership(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_club_membership_request(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_club_invitation(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_club_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_verified_clubs(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_club_membership(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_club_membership_request(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_club_invitation(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_club_invitation(text) TO authenticated;