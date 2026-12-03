ALTER TABLE public.players
	ADD COLUMN IF NOT EXISTS dominant_foot text
		CHECK (dominant_foot IN ('left', 'right', 'both'));

ALTER TABLE public.disciplinary_sanctions
	DROP CONSTRAINT IF EXISTS disciplinary_sanctions_target_type_check;
ALTER TABLE public.disciplinary_sanctions
	ADD CONSTRAINT disciplinary_sanctions_target_type_check
	CHECK (target_type IN ('coach', 'club', 'referee', 'player'));

CREATE TABLE public.scout_profiles (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id uuid NOT NULL UNIQUE,
	full_name text NOT NULL,
	organization_name text NOT NULL,
	license_number text,
	phone text,
	verification_status text NOT NULL DEFAULT 'verified'
		CHECK (verification_status IN ('pending', 'verified', 'rejected')),
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.scout_watchlists (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	scout_user_id uuid NOT NULL,
	player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
	priority text NOT NULL DEFAULT 'medium'
		CHECK (priority IN ('low', 'medium', 'high')),
	notes text NOT NULL DEFAULT '',
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (scout_user_id, player_id)
);

CREATE TABLE public.scout_contact_requests (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	scout_user_id uuid NOT NULL,
	player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
	purpose text NOT NULL,
	message text NOT NULL,
	status text NOT NULL DEFAULT 'pending'
		CHECK (status IN ('pending', 'approved', 'rejected')),
	response_note text,
	created_at timestamptz NOT NULL DEFAULT now(),
	responded_at timestamptz
);

CREATE INDEX scout_watchlists_scout_user_id_idx
	ON public.scout_watchlists (scout_user_id, player_id);
CREATE INDEX scout_contact_requests_scout_player_created_idx
	ON public.scout_contact_requests (scout_user_id, player_id, created_at DESC);
CREATE INDEX scout_contact_requests_player_status_idx
	ON public.scout_contact_requests (player_id, status);

ALTER TABLE public.scout_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scout_watchlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scout_contact_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.scout_profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.scout_watchlists FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.scout_contact_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE (full_name, organization_name, license_number, phone)
	ON TABLE public.scout_profiles TO authenticated;
GRANT SELECT ON TABLE public.scout_watchlists TO authenticated;
GRANT SELECT ON TABLE public.scout_contact_requests TO authenticated;
GRANT UPDATE (status, response_note, responded_at)
	ON TABLE public.scout_contact_requests TO authenticated;
GRANT ALL ON TABLE public.scout_profiles TO service_role;
GRANT ALL ON TABLE public.scout_watchlists TO service_role;
GRANT ALL ON TABLE public.scout_contact_requests TO service_role;

DROP POLICY IF EXISTS "Scouts read own profiles and admins read all" ON public.scout_profiles;
CREATE POLICY "Scouts read own profiles and admins read all"
	ON public.scout_profiles FOR SELECT TO authenticated
	USING (
		user_id = (SELECT auth.uid())
		OR coalesce(public.has_role((SELECT auth.uid()), 'admin'::public.app_role), false)
	);

DROP POLICY IF EXISTS "Scouts update own profile details" ON public.scout_profiles;
CREATE POLICY "Scouts update own profile details"
	ON public.scout_profiles FOR UPDATE TO authenticated
	USING (user_id = (SELECT auth.uid()))
	WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Verified scouts read own watchlists" ON public.scout_watchlists;
CREATE POLICY "Verified scouts read own watchlists"
	ON public.scout_watchlists FOR SELECT TO authenticated
	USING (
		scout_user_id = (SELECT auth.uid())
		AND EXISTS (
			SELECT 1 FROM public.scout_profiles AS sp
			WHERE sp.user_id = (SELECT auth.uid())
				AND sp.verification_status = 'verified'
		)
	);

DROP POLICY IF EXISTS "Verified scouts insert own watchlists" ON public.scout_watchlists;
CREATE POLICY "Verified scouts insert own watchlists"
	ON public.scout_watchlists FOR INSERT TO authenticated
	WITH CHECK (
		scout_user_id = (SELECT auth.uid())
		AND EXISTS (
			SELECT 1 FROM public.scout_profiles AS sp
			WHERE sp.user_id = (SELECT auth.uid())
				AND sp.verification_status = 'verified'
		)
	);

DROP POLICY IF EXISTS "Verified scouts update own watchlists" ON public.scout_watchlists;
CREATE POLICY "Verified scouts update own watchlists"
	ON public.scout_watchlists FOR UPDATE TO authenticated
	USING (
		scout_user_id = (SELECT auth.uid())
		AND EXISTS (
			SELECT 1 FROM public.scout_profiles AS sp
			WHERE sp.user_id = (SELECT auth.uid())
				AND sp.verification_status = 'verified'
		)
	)
	WITH CHECK (
		scout_user_id = (SELECT auth.uid())
		AND EXISTS (
			SELECT 1 FROM public.scout_profiles AS sp
			WHERE sp.user_id = (SELECT auth.uid())
				AND sp.verification_status = 'verified'
		)
	);

DROP POLICY IF EXISTS "Verified scouts delete own watchlists" ON public.scout_watchlists;
CREATE POLICY "Verified scouts delete own watchlists"
	ON public.scout_watchlists FOR DELETE TO authenticated
	USING (
		scout_user_id = (SELECT auth.uid())
		AND EXISTS (
			SELECT 1 FROM public.scout_profiles AS sp
			WHERE sp.user_id = (SELECT auth.uid())
				AND sp.verification_status = 'verified'
		)
	);

DROP POLICY IF EXISTS "Scouts and linked parents read contact requests" ON public.scout_contact_requests;
CREATE POLICY "Scouts and linked parents read contact requests"
	ON public.scout_contact_requests FOR SELECT TO authenticated
	USING (
		scout_user_id = (SELECT auth.uid())
		OR EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = scout_contact_requests.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	);

DROP POLICY IF EXISTS "Linked parents respond to pending contact requests" ON public.scout_contact_requests;
CREATE POLICY "Linked parents respond to pending contact requests"
	ON public.scout_contact_requests FOR UPDATE TO authenticated
	USING (
		status = 'pending'
		AND EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = scout_contact_requests.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	)
	WITH CHECK (
		status IN ('approved', 'rejected')
		AND EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = scout_contact_requests.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	);

CREATE OR REPLACE FUNCTION public.touch_scout_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	NEW.updated_at := now();
	RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_scout_updated_at() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS scout_profiles_touch_updated_at ON public.scout_profiles;
CREATE TRIGGER scout_profiles_touch_updated_at
	BEFORE UPDATE ON public.scout_profiles
	FOR EACH ROW EXECUTE FUNCTION public.touch_scout_updated_at();
DROP TRIGGER IF EXISTS scout_watchlists_touch_updated_at ON public.scout_watchlists;
CREATE TRIGGER scout_watchlists_touch_updated_at
	BEFORE UPDATE ON public.scout_watchlists
	FOR EACH ROW EXECUTE FUNCTION public.touch_scout_updated_at();

CREATE OR REPLACE FUNCTION public.get_scouting_talent_pool(
	p_age_group text,
	p_position text,
	p_dominant_foot text,
	p_min_matches integer
)
RETURNS TABLE (
	player_id uuid,
	masked_football_id text,
	initials text,
	birth_year integer,
	age integer,
	category text,
	"position" text,
	dominant_foot text,
	region text,
	club_name text,
	official_matches_count integer,
	goals_count integer,
	yellow_cards_count integer,
	red_cards_count integer,
	development_score numeric(3, 1),
	trend text,
	is_in_watchlist boolean,
	contact_request_status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
	WITH caller AS (
		SELECT (SELECT auth.uid()) AS user_id
	), verified_scout AS (
		SELECT sp.user_id
		FROM public.scout_profiles AS sp
		JOIN caller AS c ON c.user_id = sp.user_id
		WHERE sp.verification_status = 'verified'
	), official_match_counts AS (
		SELECT ml.player_id, count(DISTINCT ml.match_id)::integer AS match_count
		FROM public.match_lineups AS ml
		JOIN public.matches AS m ON m.id = ml.match_id
		JOIN public.tournaments AS t ON t.id = m.tournament_id
		WHERE ml.checked_in_at IS NOT NULL
			AND m.status = 'completed'
			AND t.sanction_status = 'approved'
		GROUP BY ml.player_id
	), official_event_counts AS (
		SELECT me.player_id,
			count(*) FILTER (WHERE me.event_type IN ('goal', 'penalty_goal'))::integer AS goals,
			count(*) FILTER (WHERE me.event_type = 'yellow_card')::integer AS yellow_cards,
			count(*) FILTER (WHERE me.event_type = 'red_card')::integer AS red_cards
		FROM public.match_events AS me
		JOIN public.matches AS m ON m.id = me.match_id
		JOIN public.tournaments AS t ON t.id = m.tournament_id
		WHERE me.player_id IS NOT NULL
			AND m.status = 'completed'
			AND t.sanction_status = 'approved'
		GROUP BY me.player_id
	), evaluation_scores AS (
		SELECT me.player_id,
			me.created_at,
			(avg(rating.value)::numeric / 10)::numeric(3, 1) AS score
		FROM public.match_evaluations AS me
		CROSS JOIN LATERAL (VALUES
			(me.technique_rating),
			(me.tactics_rating),
			(me.physical_rating),
			(me.mental_rating)
		) AS rating(value)
		WHERE rating.value IS NOT NULL
		GROUP BY me.id, me.player_id, me.created_at
	), ranked_evaluations AS (
		SELECT es.player_id, es.score,
			row_number() OVER (PARTITION BY es.player_id ORDER BY es.created_at DESC, es.score DESC) AS evaluation_rank
		FROM evaluation_scores AS es
	), evaluation_summary AS (
		SELECT re.player_id,
			round(avg(re.score), 1)::numeric(3, 1) AS score,
			max(re.score) FILTER (WHERE re.evaluation_rank = 1) AS latest_score,
			max(re.score) FILTER (WHERE re.evaluation_rank = 2) AS previous_score
		FROM ranked_evaluations AS re
		GROUP BY re.player_id
	)
	SELECT
		p.id AS player_id,
		'IDN-FB-' || split_part(p.football_id, '-', 3) || '-••••' || right(split_part(p.football_id, '-', 4), 2) AS masked_football_id,
		upper(left(name_parts.parts[1], 1) || left(name_parts.parts[array_length(name_parts.parts, 1)], 1)) AS initials,
		p.birth_year,
		(CASE WHEN p.birth_year IS NULL THEN NULL ELSE extract(year FROM CURRENT_DATE)::integer - p.birth_year END) AS age,
		p.category,
		p.position,
		p.dominant_foot,
		c.city AS region,
		c.name AS club_name,
		coalesce(omc.match_count, 0)::integer AS official_matches_count,
		coalesce(oec.goals, 0)::integer AS goals_count,
		coalesce(oec.yellow_cards, 0)::integer AS yellow_cards_count,
		coalesce(oec.red_cards, 0)::integer AS red_cards_count,
		es.score AS development_score,
		CASE
			WHEN es.previous_score IS NULL THEN '0.0'
			WHEN es.latest_score > es.previous_score THEN '+' || to_char(es.latest_score - es.previous_score, 'FM0.0')
			WHEN es.latest_score < es.previous_score THEN to_char(es.latest_score - es.previous_score, 'FM0.0')
			ELSE '0.0'
		END AS trend,
		EXISTS (
			SELECT 1 FROM public.scout_watchlists AS sw
			JOIN caller AS current_scout ON current_scout.user_id = sw.scout_user_id
			WHERE sw.player_id = p.id
		) AS is_in_watchlist,
		contact_request.status AS contact_request_status
	FROM public.players AS p
	JOIN public.clubs AS c ON c.id = p.club_id
	CROSS JOIN LATERAL (
		SELECT regexp_split_to_array(btrim(p.full_name), '\s+') AS parts
	) AS name_parts
	CROSS JOIN caller
	LEFT JOIN official_match_counts AS omc ON omc.player_id = p.id
	LEFT JOIN official_event_counts AS oec ON oec.player_id = p.id
	LEFT JOIN evaluation_summary AS es ON es.player_id = p.id
	LEFT JOIN LATERAL (
		SELECT scr.status
		FROM public.scout_contact_requests AS scr
		WHERE scr.scout_user_id = caller.user_id
			AND scr.player_id = p.id
		ORDER BY scr.created_at DESC
		LIMIT 1
	) AS contact_request ON true
	WHERE EXISTS (SELECT 1 FROM verified_scout)
		AND EXISTS (
			SELECT 1 FROM public.player_consents AS pc
			WHERE pc.player_id = p.id
				AND pc.scouting_allowed = true
		)
		AND NOT EXISTS (
			SELECT 1 FROM public.disciplinary_sanctions AS sanction
			WHERE sanction.target_type = 'player'
				AND sanction.target_id = p.id
				AND sanction.status = 'active'
				AND sanction.start_date <= CURRENT_DATE
				AND (sanction.end_date IS NULL OR sanction.end_date >= CURRENT_DATE)
		)
		AND (p_age_group IS NULL OR p.category = p_age_group)
		AND (p_position IS NULL OR p.position = p_position)
		AND (p_dominant_foot IS NULL OR p.dominant_foot = p_dominant_foot)
		AND coalesce(omc.match_count, 0) >= greatest(coalesce(p_min_matches, 0), 0)
	ORDER BY es.score DESC NULLS LAST, official_matches_count DESC, p.category, p.id;
$$;

CREATE OR REPLACE FUNCTION public.toggle_scout_watchlist(
	p_player_id uuid,
	p_priority text,
	p_notes text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_user_id uuid := auth.uid();
BEGIN
	IF v_user_id IS NULL OR NOT EXISTS (
		SELECT 1 FROM public.scout_profiles AS sp
		WHERE sp.user_id = v_user_id AND sp.verification_status = 'verified'
	) THEN
		RAISE EXCEPTION 'Only verified scouts may manage watchlists'
			USING ERRCODE = '42501';
	END IF;

	IF p_priority IS NULL OR p_priority NOT IN ('low', 'medium', 'high') THEN
		RAISE EXCEPTION 'Invalid scouting priority: %', p_priority
			USING ERRCODE = '22023';
	END IF;

	DELETE FROM public.scout_watchlists AS sw
	WHERE sw.scout_user_id = v_user_id AND sw.player_id = p_player_id;
	IF FOUND THEN
		RETURN false;
	END IF;

	IF NOT EXISTS (
		SELECT 1 FROM public.player_consents AS pc
		WHERE pc.player_id = p_player_id AND pc.scouting_allowed = true
	) THEN
		RAISE EXCEPTION 'Player has not enabled scouting consent'
			USING ERRCODE = '42501';
	END IF;

	INSERT INTO public.scout_watchlists (scout_user_id, player_id, priority, notes)
	VALUES (v_user_id, p_player_id, p_priority, coalesce(p_notes, ''));
	RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_scout_contact(
	p_player_id uuid,
	p_purpose text,
	p_message text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_user_id uuid := auth.uid();
	v_request_id uuid;
BEGIN
	IF v_user_id IS NULL OR NOT EXISTS (
		SELECT 1 FROM public.scout_profiles AS sp
		WHERE sp.user_id = v_user_id AND sp.verification_status = 'verified'
	) THEN
		RAISE EXCEPTION 'Only verified scouts may request player contact'
			USING ERRCODE = '42501';
	END IF;

	IF nullif(btrim(p_purpose), '') IS NULL OR nullif(btrim(p_message), '') IS NULL THEN
		RAISE EXCEPTION 'Contact request purpose and message are required'
			USING ERRCODE = '22023';
	END IF;

	IF NOT EXISTS (
		SELECT 1 FROM public.player_consents AS pc
		WHERE pc.player_id = p_player_id AND pc.scouting_allowed = true
	) THEN
		RAISE EXCEPTION 'Player has not enabled scouting consent'
			USING ERRCODE = '42501';
	END IF;

	INSERT INTO public.scout_contact_requests (scout_user_id, player_id, purpose, message)
	VALUES (v_user_id, p_player_id, btrim(p_purpose), btrim(p_message))
	RETURNING id INTO v_request_id;
	RETURN v_request_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_scout_contact(
	p_request_id uuid,
	p_status text,
	p_note text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_user_id uuid := auth.uid();
BEGIN
	IF v_user_id IS NULL OR p_status IS NULL OR p_status NOT IN ('approved', 'rejected') THEN
		RAISE EXCEPTION 'A linked parent and a valid response status are required'
			USING ERRCODE = '22023';
	END IF;

	UPDATE public.scout_contact_requests AS scr
	SET status = p_status,
		response_note = nullif(btrim(p_note), ''),
		responded_at = now()
	WHERE scr.id = p_request_id
		AND scr.status = 'pending'
		AND EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = scr.player_id
				AND pl.user_id = v_user_id
				AND pl.relation = 'parent'
		);

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Contact request not found, already answered, or not linked to this parent'
			USING ERRCODE = '42501';
	END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.get_scouting_talent_pool(text, text, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.toggle_scout_watchlist(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_scout_contact(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_scout_contact(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_scouting_talent_pool(text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_scout_watchlist(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_scout_contact(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_scout_contact(uuid, text, text) TO authenticated;
