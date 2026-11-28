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