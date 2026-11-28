ALTER TABLE public.matches
	ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'scheduled'
		CHECK (status IN ('scheduled', 'in_progress', 'completed')),
	ADD COLUMN IF NOT EXISTS home_score integer NOT NULL DEFAULT 0,
	ADD COLUMN IF NOT EXISTS away_score integer NOT NULL DEFAULT 0,
	ADD COLUMN IF NOT EXISTS referee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS matches_status_kickoff_idx
	ON public.matches (status, kickoff_at);

DROP POLICY IF EXISTS "Public read matches" ON public.matches;
CREATE POLICY "Public read matches"
	ON public.matches FOR SELECT TO anon, authenticated
	USING (true);

DROP POLICY IF EXISTS "Referees and organizers update matches" ON public.matches;
CREATE POLICY "Referees and organizers update matches"
	ON public.matches FOR UPDATE TO authenticated
	USING (
		referee_id = (SELECT auth.uid())
		OR (SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	)
	WITH CHECK (
		referee_id = (SELECT auth.uid())
		OR (SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	);

CREATE TABLE public.match_events (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
	team_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE RESTRICT,
	player_id uuid REFERENCES public.players(id) ON DELETE RESTRICT,
	assisted_by_player_id uuid REFERENCES public.players(id) ON DELETE RESTRICT,
	sub_in_player_id uuid REFERENCES public.players(id) ON DELETE RESTRICT,
	event_type text NOT NULL CHECK (event_type IN (
		'goal', 'own_goal', 'penalty_goal', 'yellow_card', 'red_card', 'substitution'
	)),
	minute integer NOT NULL CHECK (minute BETWEEN 0 AND 180),
	notes text,
	created_at timestamptz NOT NULL DEFAULT now(),
	CHECK (
		(event_type = 'substitution' AND sub_in_player_id IS NOT NULL)
		OR (event_type != 'substitution' AND sub_in_player_id IS NULL)
	),
	CHECK (
		(event_type IN ('yellow_card', 'red_card'))
		OR assisted_by_player_id IS NULL
		OR event_type IN ('goal', 'penalty_goal')
	)
);

CREATE INDEX match_events_match_time_idx
	ON public.match_events (match_id, minute, created_at);
CREATE INDEX match_events_team_idx
	ON public.match_events (team_id);

REVOKE ALL ON TABLE public.match_events FROM anon, authenticated;
GRANT SELECT ON TABLE public.match_events TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.match_events TO authenticated;
GRANT ALL ON TABLE public.match_events TO service_role;
ALTER TABLE public.match_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read match events"
	ON public.match_events FOR SELECT TO anon, authenticated
	USING (true);

CREATE POLICY "Assigned referee or organizer insert match events"
	ON public.match_events FOR INSERT TO authenticated
	WITH CHECK (
		EXISTS (
			SELECT 1 FROM public.matches AS m
			WHERE m.id = match_id
				AND m.status != 'completed'
				AND (
					m.referee_id = (SELECT auth.uid())
					OR (SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
					OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
				)
		)
		AND (
			(event_type = 'own_goal' AND player_id IS NULL)
			OR EXISTS (
				SELECT 1
				FROM public.tournament_registrations AS tr
				JOIN public.match_lineups AS ml ON ml.registration_id = tr.id
				WHERE tr.club_id = team_id
					AND ml.match_id = match_id
					AND ml.player_id = match_events.player_id
					AND ml.checked_in_at IS NOT NULL
					AND (event_type != 'substitution' OR ml.lineup_type = 'starter')
			)
		)
		AND (
			assisted_by_player_id IS NULL
			OR EXISTS (
				SELECT 1
				FROM public.tournament_registrations AS tr
				JOIN public.match_lineups AS ml ON ml.registration_id = tr.id
				WHERE tr.club_id = team_id
					AND ml.match_id = match_id
					AND ml.player_id = assisted_by_player_id
					AND ml.checked_in_at IS NOT NULL
			)
		)
		AND (
			sub_in_player_id IS NULL
			OR EXISTS (
				SELECT 1
				FROM public.tournament_registrations AS tr
				JOIN public.match_lineups AS ml ON ml.registration_id = tr.id
				WHERE tr.club_id = team_id
					AND ml.match_id = match_id
					AND ml.player_id = sub_in_player_id
					AND ml.lineup_type = 'substitute'
					AND ml.checked_in_at IS NOT NULL
			)
		)
	);

CREATE POLICY "Assigned referee or organizer update match events"
	ON public.match_events FOR UPDATE TO authenticated
	USING (
		EXISTS (
			SELECT 1 FROM public.matches AS m
			WHERE m.id = match_events.match_id
				AND m.status != 'completed'
				AND (
					m.referee_id = (SELECT auth.uid())
					OR (SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
					OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
				)
		)
	)
	WITH CHECK (
		EXISTS (
			SELECT 1 FROM public.matches AS m
			WHERE m.id = match_events.match_id
				AND m.status != 'completed'
				AND (
					m.referee_id = (SELECT auth.uid())
					OR (SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
					OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
				)
		)
	);

CREATE POLICY "Assigned referee or organizer delete match events"
	ON public.match_events FOR DELETE TO authenticated
	USING (
		EXISTS (
			SELECT 1 FROM public.matches AS m
			WHERE m.id = match_events.match_id
				AND m.status != 'completed'
				AND (
					m.referee_id = (SELECT auth.uid())
					OR (SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
					OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
				)
		)
	);

CREATE OR REPLACE FUNCTION public.recalculate_match_score(p_match_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_match public.matches%ROWTYPE;
	v_team text;
	v_home_score integer := 0;
	v_away_score integer := 0;
	event record;
BEGIN
	SELECT * INTO v_match FROM public.matches WHERE id = p_match_id;
	IF v_match.id IS NULL THEN
		RETURN;
	END IF;

	FOR event IN
		SELECT me.event_type, c.name AS team_name
		FROM public.match_events AS me
		JOIN public.clubs AS c ON c.id = me.team_id
		WHERE me.match_id = p_match_id
	LOOP
		IF event.event_type NOT IN ('goal', 'penalty_goal', 'own_goal') THEN
			CONTINUE;
		END IF;

		v_team := event.team_name;
		IF event.event_type = 'own_goal' THEN
			IF v_team = v_match.home_team THEN
				v_away_score := v_away_score + 1;
			ELSIF v_team = v_match.away_team THEN
				v_home_score := v_home_score + 1;
			END IF;
		ELSE
			IF v_team = v_match.home_team THEN
				v_home_score := v_home_score + 1;
			ELSIF v_team = v_match.away_team THEN
				v_away_score := v_away_score + 1;
			END IF;
		END IF;
	END LOOP;

	UPDATE public.matches
	SET home_score = v_home_score, away_score = v_away_score
	WHERE id = p_match_id;
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_match_score(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recalculate_match_score(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.recalculate_match_score_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	IF TG_OP = 'DELETE' THEN
		PERFORM public.recalculate_match_score(OLD.match_id);
		RETURN OLD;
	END IF;
	PERFORM public.recalculate_match_score(NEW.match_id);
	IF TG_OP = 'UPDATE' AND OLD.match_id IS DISTINCT FROM NEW.match_id THEN
		PERFORM public.recalculate_match_score(OLD.match_id);
	END IF;
	RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_match_score_trigger() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS match_events_recalculate_score ON public.match_events;
CREATE TRIGGER match_events_recalculate_score
	AFTER INSERT OR UPDATE OR DELETE ON public.match_events
	FOR EACH ROW EXECUTE FUNCTION public.recalculate_match_score_trigger();
