DROP FUNCTION IF EXISTS public.get_tournament_standings(uuid, text);
CREATE OR REPLACE FUNCTION public.get_tournament_standings(p_tournament_id uuid, p_category text DEFAULT NULL)
RETURNS TABLE (
	registration_id uuid,
	club_id uuid,
	club_name text,
	played integer,
	won integer,
	drawn integer,
	lost integer,
	goals_for integer,
	goals_against integer,
	goal_difference integer,
	points integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
	WITH tournament_row AS (
		SELECT id, name FROM public.tournaments WHERE id = p_tournament_id
	),
	teams AS (
		SELECT tr.id AS registration_id, tr.club_id, c.name AS club_name
		FROM public.tournament_registrations AS tr
		JOIN public.clubs AS c ON c.id = tr.club_id
		WHERE tr.tournament_id = p_tournament_id
			AND tr.status = 'approved'
	),
	completed_matches AS (
		SELECT m.*
		FROM public.matches AS m
		JOIN tournament_row AS t ON t.name = m.tournament_name
		WHERE m.status = 'completed'
			AND (p_category IS NULL OR m.category = p_category)
	),
	team_results AS (
		SELECT
			t.registration_id,
			t.club_id,
			t.club_name,
			CASE WHEN m.home_score > m.away_score THEN 3 WHEN m.home_score = m.away_score THEN 1 ELSE 0 END AS points,
			CASE WHEN m.home_score > m.away_score THEN 1 ELSE 0 END AS won,
			CASE WHEN m.home_score = m.away_score THEN 1 ELSE 0 END AS drawn,
			CASE WHEN m.home_score < m.away_score THEN 1 ELSE 0 END AS lost,
			m.home_score AS goals_for,
			m.away_score AS goals_against
		FROM teams AS t
		JOIN completed_matches AS m ON m.home_team = t.club_name
		UNION ALL
		SELECT
			t.registration_id,
			t.club_id,
			t.club_name,
			CASE WHEN m.away_score > m.home_score THEN 3 WHEN m.away_score = m.home_score THEN 1 ELSE 0 END AS points,
			CASE WHEN m.away_score > m.home_score THEN 1 ELSE 0 END AS won,
			CASE WHEN m.away_score = m.home_score THEN 1 ELSE 0 END AS drawn,
			CASE WHEN m.away_score < m.home_score THEN 1 ELSE 0 END AS lost,
			m.away_score AS goals_for,
			m.home_score AS goals_against
		FROM teams AS t
		JOIN completed_matches AS m ON m.away_team = t.club_name
	)
	SELECT
		tr.registration_id,
		tr.club_id,
		tr.club_name,
		COUNT(*)::integer AS played,
		SUM(tr.won)::integer AS won,
		SUM(tr.drawn)::integer AS drawn,
		SUM(tr.lost)::integer AS lost,
		SUM(tr.goals_for)::integer AS goals_for,
		SUM(tr.goals_against)::integer AS goals_against,
		(SUM(tr.goals_for) - SUM(tr.goals_against))::integer AS goal_difference,
		SUM(tr.points)::integer AS points
	FROM team_results AS tr
	GROUP BY tr.registration_id, tr.club_id, tr.club_name
	ORDER BY points DESC, goal_difference DESC, goals_for DESC, tr.club_name ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_standings(uuid, text) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.get_tournament_top_scorers(uuid);
CREATE OR REPLACE FUNCTION public.get_tournament_top_scorers(p_tournament_id uuid)
RETURNS TABLE (
	player_id uuid,
	player_name text,
	football_id text,
	club_name text,
	goals integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
	SELECT
		p.id AS player_id,
		p.full_name AS player_name,
		p.football_id,
		c.name AS club_name,
		COUNT(*) FILTER (WHERE me.event_type IN ('goal', 'penalty_goal'))::integer AS goals
	FROM public.match_events AS me
	JOIN public.matches AS m ON m.id = me.match_id
	JOIN public.tournaments AS t ON t.id = p_tournament_id AND t.name = m.tournament_name
	JOIN public.players AS p ON p.id = me.player_id
	JOIN public.clubs AS c ON c.id = me.team_id
	WHERE m.status = 'completed'
		AND me.event_type IN ('goal', 'penalty_goal')
	GROUP BY p.id, p.full_name, p.football_id, c.name
	HAVING COUNT(*) > 0
	ORDER BY goals DESC, p.full_name ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_top_scorers(uuid) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.get_player_career_stats(uuid);
CREATE OR REPLACE FUNCTION public.get_player_career_stats(p_player_id uuid)
RETURNS TABLE (
	caps integer,
	minutes_played integer,
	goals integer,
	assists integer,
	yellow_cards integer,
	red_cards integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
	WITH completed_lineups AS (
		SELECT ml.*, m.status
		FROM public.match_lineups AS ml
		JOIN public.matches AS m ON m.id = ml.match_id
		WHERE ml.player_id = p_player_id
			AND ml.checked_in_at IS NOT NULL
			AND m.status = 'completed'
	),
	appearance AS (
		SELECT ml.match_id,
			CASE
				WHEN ml.lineup_type = 'starter' THEN
					GREATEST(0, 90 - COALESCE((
						SELECT MIN(me.minute)
						FROM public.match_events AS me
						WHERE me.match_id = ml.match_id
							AND me.event_type = 'substitution'
							AND me.player_id = ml.player_id
					), 90))
				WHEN EXISTS (
					SELECT 1 FROM public.match_events AS me
					WHERE me.match_id = ml.match_id
						AND me.event_type = 'substitution'
						AND me.sub_in_player_id = ml.player_id
				) THEN
					GREATEST(0, 90 - (
						SELECT MIN(me.minute)
						FROM public.match_events AS me
						WHERE me.match_id = ml.match_id
							AND me.event_type = 'substitution'
							AND me.sub_in_player_id = ml.player_id
					))
				ELSE 0
			END AS minutes_played,
			CASE
				WHEN ml.lineup_type = 'starter' THEN true
				WHEN EXISTS (
					SELECT 1 FROM public.match_events AS me
					WHERE me.match_id = ml.match_id
						AND me.event_type = 'substitution'
						AND me.sub_in_player_id = ml.player_id
				) THEN true
				ELSE false
			END AS counted_cap
		FROM completed_lineups AS ml
	),
	event_stats AS (
		SELECT
			COUNT(*) FILTER (WHERE me.event_type IN ('goal', 'penalty_goal'))::integer AS goals,
			COUNT(*) FILTER (WHERE me.assisted_by_player_id = p_player_id)::integer AS assists,
			COUNT(*) FILTER (WHERE me.event_type = 'yellow_card')::integer AS yellow_cards,
			COUNT(*) FILTER (WHERE me.event_type = 'red_card')::integer AS red_cards
		FROM public.match_events AS me
		JOIN public.matches AS m ON m.id = me.match_id
		WHERE m.status = 'completed'
			AND (
				me.player_id = p_player_id
				OR me.assisted_by_player_id = p_player_id
			)
	)
	SELECT
		COALESCE((SELECT COUNT(*)::integer FROM appearance WHERE counted_cap), 0) AS caps,
		COALESCE((SELECT SUM(minutes_played)::integer FROM appearance WHERE counted_cap), 0) AS minutes_played,
		COALESCE(es.goals, 0)::integer AS goals,
		COALESCE(es.assists, 0)::integer AS assists,
		COALESCE(es.yellow_cards, 0)::integer AS yellow_cards,
		COALESCE(es.red_cards, 0)::integer AS red_cards
	FROM event_stats AS es;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_career_stats(uuid) TO anon, authenticated, service_role;

CREATE INDEX IF NOT EXISTS match_events_match_type_player_idx
	ON public.match_events (match_id, event_type, player_id);
CREATE INDEX IF NOT EXISTS match_events_match_sub_in_idx
	ON public.match_events (match_id, sub_in_player_id)
	WHERE event_type = 'substitution';
CREATE INDEX IF NOT EXISTS match_lineups_player_match_checked_idx
	ON public.match_lineups (player_id, match_id)
	WHERE checked_in_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS matches_completed_tournament_idx
	ON public.matches (tournament_name, category)
	WHERE status = 'completed';
