CREATE TABLE public.phone_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL CHECK (phone ~ '^[+]628[1-9][0-9]{6,10}$'),
  otp_hash text NOT NULL,
  purpose text NOT NULL DEFAULT 'auth'
    CHECK (purpose IN ('auth', 'phone_verification', 'password_reset')),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts > 0),
  expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX phone_otps_phone_active_idx
  ON public.phone_otps (phone, expires_at DESC)
  WHERE verified_at IS NULL;
CREATE INDEX phone_otps_created_at_idx
  ON public.phone_otps (created_at DESC);
CREATE INDEX phone_otps_phone_created_at_idx
  ON public.phone_otps (phone, created_at DESC);

ALTER TABLE public.phone_otps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.phone_otps FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.phone_otps TO service_role;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone_number text,
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz;

CREATE INDEX IF NOT EXISTS profiles_phone_number_idx
  ON public.profiles (phone_number);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_verified_phone_number_uidx
  ON public.profiles (phone_number)
  WHERE phone_number IS NOT NULL AND phone_verified_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.reserve_phone_otp_request(
  _phone text,
  _otp_hash text,
  _purpose text,
  _user_id uuid
)
RETURNS TABLE (allowed boolean, retry_after_seconds integer, expires_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_latest timestamptz;
  v_oldest timestamptz;
  v_hourly_count integer;
  v_expires_at timestamptz;
BEGIN
  IF _purpose NOT IN ('auth', 'phone_verification', 'password_reset') THEN
    RAISE EXCEPTION 'Invalid OTP purpose' USING ERRCODE = '22023';
  END IF;
  IF _phone !~ '^[+]628[1-9][0-9]{6,10}$' OR coalesce(_otp_hash, '') = '' THEN
    RAISE EXCEPTION 'Invalid OTP request' USING ERRCODE = '22023';
  END IF;
    IF (_purpose = 'auth' AND _user_id IS NOT NULL)
      OR (_purpose IN ('phone_verification', 'password_reset') AND _user_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid OTP user binding' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(_phone, 0));

  SELECT otp.created_at
  INTO v_latest
  FROM public.phone_otps AS otp
  WHERE otp.phone = _phone
  ORDER BY otp.created_at DESC
  LIMIT 1;

  IF v_latest IS NOT NULL AND v_latest > v_now - interval '60 seconds' THEN
    RETURN QUERY SELECT
      false,
      greatest(1, ceil(extract(epoch FROM (v_latest + interval '60 seconds' - v_now)))::integer),
      NULL::timestamptz;
    RETURN;
  END IF;

  SELECT count(*)::integer, min(otp.created_at)
  INTO v_hourly_count, v_oldest
  FROM public.phone_otps AS otp
  WHERE otp.phone = _phone
    AND otp.created_at >= v_now - interval '1 hour';

  IF v_hourly_count >= 4 THEN
    RETURN QUERY SELECT
      false,
      greatest(1, ceil(extract(epoch FROM (v_oldest + interval '1 hour' - v_now)))::integer),
      NULL::timestamptz;
    RETURN;
  END IF;

  INSERT INTO public.phone_otps (phone, otp_hash, purpose, user_id, expires_at)
  VALUES (_phone, _otp_hash, _purpose, _user_id, v_now + interval '5 minutes')
  RETURNING phone_otps.expires_at INTO v_expires_at;

  RETURN QUERY SELECT true, 0, v_expires_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_phone_otp_attempt(
  _phone text,
  _purpose text,
  _user_id uuid
)
RETURNS TABLE (
  otp_id uuid,
  stored_hash text,
  attempt_count integer,
  attempt_limit integer,
  stored_user_id uuid,
  is_locked boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_otp public.phone_otps%ROWTYPE;
BEGIN
  IF _purpose NOT IN ('auth', 'phone_verification', 'password_reset') THEN
    RETURN;
  END IF;
  IF (_purpose = 'auth' AND _user_id IS NOT NULL)
     OR (_purpose IN ('phone_verification', 'password_reset') AND _user_id IS NULL) THEN
    RETURN;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(_phone, 0));

  SELECT otp.*
  INTO v_otp
  FROM public.phone_otps AS otp
  WHERE otp.phone = _phone
    AND otp.purpose = _purpose
    AND otp.verified_at IS NULL
    AND otp.expires_at > clock_timestamp()
    AND (
      (_purpose = 'auth' AND otp.user_id IS NULL)
      OR (_purpose IN ('phone_verification', 'password_reset') AND otp.user_id = _user_id)
    )
  ORDER BY otp.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_otp.attempts >= v_otp.max_attempts THEN
    RETURN QUERY SELECT v_otp.id, v_otp.otp_hash, v_otp.attempts,
      v_otp.max_attempts, v_otp.user_id, true;
    RETURN;
  END IF;

  UPDATE public.phone_otps AS otp
  SET attempts = otp.attempts + 1
  WHERE otp.id = v_otp.id
  RETURNING otp.* INTO v_otp;

  RETURN QUERY SELECT v_otp.id, v_otp.otp_hash, v_otp.attempts,
    v_otp.max_attempts, v_otp.user_id, false;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_phone_otp(
  _otp_id uuid,
  _phone text,
  _purpose text,
  _user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_otp public.phone_otps%ROWTYPE;
  v_now timestamptz := clock_timestamp();
BEGIN
  SELECT otp.*
  INTO v_otp
  FROM public.phone_otps AS otp
  WHERE otp.id = _otp_id
    AND otp.phone = _phone
    AND otp.purpose = _purpose
    AND otp.verified_at IS NULL
    AND otp.expires_at > v_now
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF (_purpose = 'auth' AND (v_otp.user_id IS NOT NULL OR _user_id IS NOT NULL))
     OR (_purpose IN ('phone_verification', 'password_reset')
       AND (v_otp.user_id IS NULL OR v_otp.user_id IS DISTINCT FROM _user_id)) THEN
    RETURN false;
  END IF;

  IF _purpose = 'phone_verification' THEN
    UPDATE public.profiles
    SET phone_number = _phone,
        phone_verified_at = v_now
    WHERE id = _user_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  UPDATE public.phone_otps
  SET verified_at = v_now
  WHERE id = v_otp.id;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_expired_phone_otps()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.phone_otps
  WHERE created_at < (now() - interval '24 hours');
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_phone_otp_request(text, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_phone_otp_attempt(text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_phone_otp(uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cleanup_expired_phone_otps() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_phone_otp_request(text, text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_phone_otp_attempt(text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_phone_otp(uuid, text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_phone_otps() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    EXECUTE $schedule$
      SELECT cron.schedule(
        'cleanup-expired-phone-otps',
        '17 * * * *',
        'SELECT public.cleanup_expired_phone_otps();'
      )
    $schedule$;
  END IF;
EXCEPTION
  WHEN undefined_function OR insufficient_privilege THEN
    RAISE NOTICE 'OTP cleanup function is installed; schedule it with pg_cron when available.';
END;
$$;