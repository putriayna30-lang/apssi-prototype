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
	),
	totals AS (
		SELECT
			tr.registration_id,
			COUNT(*)::integer AS played,
			SUM(tr.won)::integer AS won,
			SUM(tr.drawn)::integer AS drawn,
			SUM(tr.lost)::integer AS lost,
			SUM(tr.goals_for)::integer AS goals_for,
			SUM(tr.goals_against)::integer AS goals_against,
			SUM(tr.points)::integer AS points
		FROM team_results AS tr
		GROUP BY tr.registration_id
	)
	SELECT
		t.registration_id,
		t.club_id,
		t.club_name,
		COALESCE(x.played, 0) AS played,
		COALESCE(x.won, 0) AS won,
		COALESCE(x.drawn, 0) AS drawn,
		COALESCE(x.lost, 0) AS lost,
		COALESCE(x.goals_for, 0) AS goals_for,
		COALESCE(x.goals_against, 0) AS goals_against,
		(COALESCE(x.goals_for, 0) - COALESCE(x.goals_against, 0)) AS goal_difference,
		COALESCE(x.points, 0) AS points
	FROM teams AS t
	LEFT JOIN totals AS x ON x.registration_id = t.registration_id
	ORDER BY points DESC, goal_difference DESC, goals_for DESC, t.club_name ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_standings(uuid, text) TO anon, authenticated, service_role;
