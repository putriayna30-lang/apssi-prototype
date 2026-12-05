-- Baseline source: .\drizzle\migrations\0000_match_qr_checkin.sql
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE TYPE public.app_role AS ENUM ('organizer', 'admin');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE POLICY "Users read own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Organizers read organizer profiles" ON public.profiles
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'organizer') AND public.has_role(id, 'organizer')
  );
CREATE POLICY "Users insert own profile" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
      NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
      split_part(COALESCE(NEW.email, ''), '@', 1)
    )
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user_profile() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_profile();

CREATE TABLE public.players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  football_id text NOT NULL UNIQUE,
  full_name text NOT NULL,
  team text NOT NULL,
  category text NOT NULL,
  passport_token text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(12), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.players TO authenticated;
GRANT ALL ON public.players TO service_role;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organizers read players" ON public.players
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'organizer'));

CREATE TABLE public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_name text NOT NULL,
  category text NOT NULL,
  home_team text NOT NULL,
  away_team text NOT NULL,
  kickoff_at timestamptz NOT NULL,
  venue text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.matches TO authenticated;
GRANT ALL ON public.matches TO service_role;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organizers read matches" ON public.matches
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'organizer'));

CREATE TABLE public.match_roster (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  team text NOT NULL,
  shirt_number integer,
  UNIQUE (match_id, player_id)
);
GRANT SELECT ON public.match_roster TO authenticated;
GRANT ALL ON public.match_roster TO service_role;
ALTER TABLE public.match_roster ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organizers read rosters" ON public.match_roster
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'organizer'));

CREATE TABLE public.match_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  method text NOT NULL DEFAULT 'qr' CHECK (method IN ('qr', 'manual')),
  checked_in_by uuid NOT NULL,
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (match_id, player_id)
);
GRANT SELECT ON public.match_checkins TO authenticated;
GRANT ALL ON public.match_checkins TO service_role;
ALTER TABLE public.match_checkins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organizers read check-ins" ON public.match_checkins
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'organizer'));

CREATE INDEX match_roster_match_idx ON public.match_roster (match_id);
CREATE INDEX match_checkins_match_idx ON public.match_checkins (match_id);

CREATE OR REPLACE FUNCTION public.check_in_player(_match_id uuid, _code text, _method text DEFAULT 'qr')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_raw text := btrim(COALESCE(_code, ''));
  v_player public.players%ROWTYPE;
  v_team text;
  v_at timestamptz;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'organizer') THEN
    RETURN jsonb_build_object('status', 'forbidden');
  END IF;
  IF _method NOT IN ('qr', 'manual') THEN
    RETURN jsonb_build_object('status', 'invalid_method');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.matches WHERE id = _match_id) THEN
    RETURN jsonb_build_object('status', 'no_match');
  END IF;

  IF upper(v_raw) LIKE 'BOLAID:P:%' THEN
    SELECT * INTO v_player FROM public.players
      WHERE passport_token = lower(substr(v_raw, 10));
  ELSIF _method = 'manual' THEN
    SELECT * INTO v_player FROM public.players
      WHERE upper(football_id) = upper(v_raw);
  END IF;

  IF v_player.id IS NULL THEN
    RETURN jsonb_build_object('status', 'unknown');
  END IF;

  SELECT team INTO v_team FROM public.match_roster
    WHERE match_id = _match_id AND player_id = v_player.id;
  IF v_team IS NULL THEN
    RETURN jsonb_build_object(
      'status', 'not_in_roster',
      'player_name', v_player.full_name,
      'football_id', v_player.football_id,
      'team', v_player.team
    );
  END IF;

  INSERT INTO public.match_checkins (match_id, player_id, method, checked_in_by)
  VALUES (_match_id, v_player.id, _method, v_uid)
  ON CONFLICT (match_id, player_id) DO NOTHING
  RETURNING checked_in_at INTO v_at;

  IF v_at IS NULL THEN
    SELECT checked_in_at INTO v_at FROM public.match_checkins
      WHERE match_id = _match_id AND player_id = v_player.id;
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'player_name', v_player.full_name,
      'football_id', v_player.football_id,
      'team', v_team,
      'checked_in_at', v_at
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok',
    'player_name', v_player.full_name,
    'football_id', v_player.football_id,
    'team', v_team,
    'checked_in_at', v_at
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_in_player(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_in_player(uuid, text, text) TO authenticated, service_role;

INSERT INTO public.players (id, football_id, full_name, team, category, passport_token) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'IDN-FB-2016-000123', 'Rizky Pratama', 'SSB Garuda Muda', 'U10', '7f3c9a2e51d84b06c1e2a9d4'),
  ('a1000000-0000-4000-8000-000000000002', 'IDN-FB-2016-000141', 'Fajar Nugraha', 'SSB Garuda Muda', 'U10', '2b8e41f0c7a95d13e6f04b72'),
  ('a1000000-0000-4000-8000-000000000003', 'IDN-FB-2016-000157', 'Andi Saputra', 'SSB Garuda Muda', 'U10', '9d05c3a7e2f1486b0a3c5e91'),
  ('a1000000-0000-4000-8000-000000000004', 'IDN-FB-2016-000208', 'Dimas Arya', 'SSB Pelita Gowa', 'U10', 'c46a1e9f03b7d28e5f19a0c3'),
  ('a1000000-0000-4000-8000-000000000005', 'IDN-FB-2016-000219', 'Bayu Kurnia', 'SSB Pelita Gowa', 'U10', '5e7b2d0a9c48f1e36b0d7a24'),
  ('a1000000-0000-4000-8000-000000000006', 'IDN-FB-2014-000318', 'Muhammad Akbar', 'SSB Hasanuddin', 'U12', 'e1f09b3c6a2d47805c9e3b16'),
  ('a1000000-0000-4000-8000-000000000007', 'IDN-FB-2014-000342', 'Rafi Ananda', 'SSB Karebosi', 'U12', '83a6d4e0b1c95f27d0e4a6b8');

INSERT INTO public.matches (id, tournament_name, category, home_team, away_team, kickoff_at, venue) VALUES
  ('b2000000-0000-4000-8000-000000000001', 'Makassar Youth Cup 2027', 'U10', 'SSB Garuda Muda', 'SSB Pelita Gowa', '2027-02-13 01:00:00+00', 'Lap. A'),
  ('b2000000-0000-4000-8000-000000000002', 'Makassar Youth Cup 2027', 'U12', 'SSB Hasanuddin', 'SSB Karebosi', '2027-02-13 05:00:00+00', 'Lap. B');

INSERT INTO public.match_roster (match_id, player_id, team, shirt_number) VALUES
  ('b2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'SSB Garuda Muda', 8),
  ('b2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'SSB Garuda Muda', 10),
  ('b2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'SSB Garuda Muda', 4),
  ('b2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000004', 'SSB Pelita Gowa', 7),
  ('b2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000005', 'SSB Pelita Gowa', 1),
  ('b2000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000006', 'SSB Hasanuddin', 5),
  ('b2000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000007', 'SSB Karebosi', 9);

-- Baseline source: .\drizzle\migrations\0001_fix_passport_token_default.sql
ALTER TABLE public.players ALTER COLUMN passport_token SET DEFAULT replace(gen_random_uuid()::text, '-', '');

-- Baseline source: .\drizzle\migrations\0002_training_qr_attendance.sql
CREATE TABLE public.training_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team text NOT NULL,
  title text NOT NULL,
  starts_at timestamptz NOT NULL,
  venue text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.training_sessions TO authenticated;
GRANT ALL ON public.training_sessions TO service_role;
ALTER TABLE public.training_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organizers read training sessions" ON public.training_sessions
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'organizer'));

CREATE TABLE public.training_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.training_sessions(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  method text NOT NULL DEFAULT 'qr' CHECK (method IN ('qr','manual')),
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, player_id)
);
GRANT SELECT ON public.training_attendance TO authenticated;
GRANT ALL ON public.training_attendance TO service_role;
ALTER TABLE public.training_attendance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organizers read training attendance" ON public.training_attendance
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'organizer'));
CREATE INDEX training_attendance_session_idx ON public.training_attendance (session_id);

CREATE OR REPLACE FUNCTION public.record_training_attendance(_session_id uuid, _code text, _method text DEFAULT 'qr')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_raw text := btrim(COALESCE(_code, ''));
  v_player public.players%ROWTYPE;
  v_team text;
  v_at timestamptz;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'organizer') THEN
    RETURN jsonb_build_object('status','forbidden');
  END IF;
  IF _method NOT IN ('qr','manual') THEN RETURN jsonb_build_object('status','invalid_method'); END IF;
  SELECT team INTO v_team FROM public.training_sessions WHERE id = _session_id;
  IF v_team IS NULL THEN RETURN jsonb_build_object('status','no_match'); END IF;
  IF upper(v_raw) LIKE 'BOLAID:P:%' THEN
    SELECT * INTO v_player FROM public.players WHERE passport_token = lower(substr(v_raw, 10));
  ELSIF _method = 'manual' THEN
    SELECT * INTO v_player FROM public.players WHERE upper(football_id) = upper(v_raw);
  END IF;
  IF v_player.id IS NULL THEN RETURN jsonb_build_object('status','unknown'); END IF;
  IF v_player.team <> v_team THEN
    RETURN jsonb_build_object('status','not_in_roster','player_name',v_player.full_name,'football_id',v_player.football_id,'team',v_player.team);
  END IF;
  INSERT INTO public.training_attendance (session_id, player_id, method, recorded_by)
  VALUES (_session_id, v_player.id, _method, v_uid)
  ON CONFLICT (session_id, player_id) DO NOTHING
  RETURNING recorded_at INTO v_at;
  IF v_at IS NULL THEN
    SELECT recorded_at INTO v_at FROM public.training_attendance WHERE session_id=_session_id AND player_id=v_player.id;
    RETURN jsonb_build_object('status','duplicate','player_name',v_player.full_name,'football_id',v_player.football_id,'team',v_team,'checked_in_at',v_at);
  END IF;
  RETURN jsonb_build_object('status','ok','player_name',v_player.full_name,'football_id',v_player.football_id,'team',v_team,'checked_in_at',v_at);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_training_attendance(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_training_attendance(uuid, text, text) TO authenticated, service_role;

INSERT INTO public.training_sessions (id, team, title, starts_at, venue) VALUES
  ('c3000000-0000-4000-8000-000000000001','SSB Garuda Muda','U10 Â· Passing & kontrol bola','2027-02-10 09:00:00+00','Lap. Latihan Garuda'),
  ('c3000000-0000-4000-8000-000000000002','SSB Pelita Gowa','U10 Â· Small-sided game','2027-02-10 09:30:00+00','Lap. Pelita');

-- Baseline source: .\drizzle\migrations\0003_coach_assessments_and_plans.sql
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'coach';

ALTER TABLE public.players ADD COLUMN IF NOT EXISTS birth_year integer;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS position text NOT NULL DEFAULT '';

CREATE SEQUENCE IF NOT EXISTS public.player_football_seq START 1000;

CREATE OR REPLACE FUNCTION public.is_coach(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role::text = 'coach')
$$;
REVOKE EXECUTE ON FUNCTION public.is_coach(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_coach(uuid) TO authenticated, service_role;

CREATE POLICY "Coaches read players" ON public.players
  FOR SELECT TO authenticated USING (public.is_coach(auth.uid()));
CREATE POLICY "Coaches read training sessions" ON public.training_sessions
  FOR SELECT TO authenticated USING (public.is_coach(auth.uid()));
CREATE POLICY "Coaches read training attendance" ON public.training_attendance
  FOR SELECT TO authenticated USING (public.is_coach(auth.uid()));

CREATE OR REPLACE FUNCTION public.register_player(
  _full_name text, _team text, _category text, _birth_year integer, _position text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text := btrim(COALESCE(_full_name, ''));
  v_team text := btrim(COALESCE(_team, ''));
  v_cat text := upper(btrim(COALESCE(_category, '')));
  v_pos text := upper(btrim(COALESCE(_position, '')));
  v_fid text;
  v_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT (public.is_coach(v_uid) OR public.has_role(v_uid, 'organizer')) THEN
    RETURN jsonb_build_object('status', 'forbidden');
  END IF;
  IF char_length(v_name) < 2 OR char_length(v_name) > 80
     OR char_length(v_team) < 2 OR char_length(v_team) > 80
     OR v_cat !~ '^U[0-9]{1,2}$'
     OR _birth_year IS NULL OR _birth_year < 2005 OR _birth_year > 2024
     OR char_length(v_pos) > 10 THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  v_fid := 'IDN-FB-' || _birth_year::text || '-' || lpad(nextval('public.player_football_seq')::text, 6, '0');
  INSERT INTO public.players (football_id, full_name, team, category, birth_year, position)
  VALUES (v_fid, v_name, v_team, v_cat, _birth_year, v_pos)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status', 'ok', 'id', v_id, 'football_id', v_fid);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_player(text, text, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_player(text, text, text, integer, text) TO authenticated, service_role;

CREATE TABLE public.player_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  coach_id uuid NOT NULL,
  period text NOT NULL CHECK (char_length(period) BETWEEN 2 AND 40),
  scores jsonb NOT NULL CHECK (jsonb_typeof(scores) = 'object'),
  average numeric(4,2) NOT NULL CHECK (average BETWEEN 1 AND 10),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.player_assessments TO authenticated;
GRANT ALL ON public.player_assessments TO service_role;
ALTER TABLE public.player_assessments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coaches read assessments" ON public.player_assessments
  FOR SELECT TO authenticated USING (public.is_coach(auth.uid()));
CREATE POLICY "Coaches add own assessments" ON public.player_assessments
  FOR INSERT TO authenticated WITH CHECK (public.is_coach(auth.uid()) AND coach_id = auth.uid());
CREATE INDEX player_assessments_player_idx ON public.player_assessments (player_id, created_at DESC);

CREATE TABLE public.development_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  assessment_id uuid REFERENCES public.player_assessments(id) ON DELETE SET NULL,
  created_by uuid NOT NULL,
  plan jsonb NOT NULL CHECK (jsonb_typeof(plan) = 'object'),
  model text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.development_plans TO authenticated;
GRANT ALL ON public.development_plans TO service_role;
ALTER TABLE public.development_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coaches read development plans" ON public.development_plans
  FOR SELECT TO authenticated USING (public.is_coach(auth.uid()));
CREATE POLICY "Coaches add own development plans" ON public.development_plans
  FOR INSERT TO authenticated WITH CHECK (public.is_coach(auth.uid()) AND created_by = auth.uid());
CREATE INDEX development_plans_player_idx ON public.development_plans (player_id, created_at DESC);

-- Baseline source: .\drizzle\migrations\0004_clubs_and_player_links.sql
CREATE TABLE public.clubs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  city text NOT NULL DEFAULT '',
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.clubs TO authenticated;
GRANT ALL ON public.clubs TO service_role;
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read clubs" ON public.clubs FOR SELECT TO authenticated USING (true);

INSERT INTO public.clubs (name, city, verified) VALUES
  ('SSB Garuda Muda', 'Makassar', true),
  ('SSB Pelita Gowa', 'Gowa', true),
  ('SSB Hasanuddin', 'Makassar', true),
  ('SSB Karebosi', 'Makassar', false)
ON CONFLICT (name) DO NOTHING;
INSERT INTO public.clubs (name) SELECT DISTINCT team FROM public.players ON CONFLICT (name) DO NOTHING;
INSERT INTO public.clubs (name) SELECT DISTINCT team FROM public.training_sessions ON CONFLICT (name) DO NOTHING;

ALTER TABLE public.players ADD COLUMN club_id uuid REFERENCES public.clubs(id);
ALTER TABLE public.training_sessions ADD COLUMN club_id uuid REFERENCES public.clubs(id);
UPDATE public.players p SET club_id = c.id FROM public.clubs c WHERE c.name = p.team;
UPDATE public.training_sessions s SET club_id = c.id FROM public.clubs c WHERE c.name = s.team;
CREATE INDEX players_club_id_idx ON public.players (club_id);
CREATE INDEX training_sessions_club_id_idx ON public.training_sessions (club_id);

-- keep club_id in sync with team for new rows (register_player writes team)
CREATE OR REPLACE FUNCTION public.set_club_from_team()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.club_id IS NULL AND NEW.team IS NOT NULL THEN
    INSERT INTO public.clubs (name) VALUES (NEW.team) ON CONFLICT (name) DO NOTHING;
    SELECT id INTO NEW.club_id FROM public.clubs WHERE name = NEW.team;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER players_set_club BEFORE INSERT OR UPDATE OF team ON public.players
  FOR EACH ROW EXECUTE FUNCTION public.set_club_from_team();
CREATE TRIGGER training_sessions_set_club BEFORE INSERT OR UPDATE OF team ON public.training_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_club_from_team();

CREATE TABLE public.player_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  relation text NOT NULL DEFAULT 'parent' CHECK (relation IN ('parent','self')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, player_id)
);
CREATE INDEX player_links_player_id_idx ON public.player_links (player_id);
GRANT SELECT ON public.player_links TO authenticated;
GRANT ALL ON public.player_links TO service_role;
ALTER TABLE public.player_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own player links" ON public.player_links FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.is_linked_to_player(_user_id uuid, _player_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.player_links WHERE user_id = _user_id AND player_id = _player_id)
$$;
CREATE OR REPLACE FUNCTION public.is_linked_to_club(_user_id uuid, _club_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.player_links l JOIN public.players p ON p.id = l.player_id
                 WHERE l.user_id = _user_id AND p.club_id = _club_id)
$$;
CREATE OR REPLACE FUNCTION public.is_linked_to_match(_user_id uuid, _match_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.player_links l JOIN public.match_roster r ON r.player_id = l.player_id
                 WHERE l.user_id = _user_id AND r.match_id = _match_id)
$$;

CREATE POLICY "Linked accounts read their players" ON public.players FOR SELECT TO authenticated
  USING (public.is_linked_to_player(auth.uid(), id));
CREATE POLICY "Linked accounts read assessments" ON public.player_assessments FOR SELECT TO authenticated
  USING (public.is_linked_to_player(auth.uid(), player_id));
CREATE POLICY "Linked accounts read development plans" ON public.development_plans FOR SELECT TO authenticated
  USING (public.is_linked_to_player(auth.uid(), player_id));
CREATE POLICY "Linked accounts read attendance" ON public.training_attendance FOR SELECT TO authenticated
  USING (public.is_linked_to_player(auth.uid(), player_id));
CREATE POLICY "Linked accounts read club sessions" ON public.training_sessions FOR SELECT TO authenticated
  USING (club_id IS NOT NULL AND public.is_linked_to_club(auth.uid(), club_id));
CREATE POLICY "Linked accounts read match check-ins" ON public.match_checkins FOR SELECT TO authenticated
  USING (public.is_linked_to_player(auth.uid(), player_id));
CREATE POLICY "Linked accounts read match roster" ON public.match_roster FOR SELECT TO authenticated
  USING (public.is_linked_to_player(auth.uid(), player_id));
CREATE POLICY "Linked accounts read their matches" ON public.matches FOR SELECT TO authenticated
  USING (public.is_linked_to_match(auth.uid(), id));