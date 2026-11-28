CREATE TABLE public.tournament_awards (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
	category_id uuid NOT NULL REFERENCES public.tournament_categories(id) ON DELETE CASCADE,
	award_type text NOT NULL CHECK (award_type IN ('champion', 'runner_up', 'third_place', 'fair_play', 'top_scorer', 'best_player', 'best_goalkeeper')),
	registration_id uuid REFERENCES public.tournament_registrations(id) ON DELETE SET NULL,
	player_id uuid REFERENCES public.players(id) ON DELETE SET NULL,
	notes text,
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.player_certificates (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	certificate_no text NOT NULL UNIQUE,
	player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
	tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
	registration_id uuid NOT NULL REFERENCES public.tournament_registrations(id) ON DELETE CASCADE,
	award_title text NOT NULL,
	issue_date date NOT NULL DEFAULT CURRENT_DATE,
	metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
	created_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (player_id, tournament_id, award_title)
);

CREATE INDEX tournament_awards_tournament_category_idx
	ON public.tournament_awards (tournament_id, category_id);
CREATE INDEX tournament_awards_player_idx
	ON public.tournament_awards (player_id);
CREATE INDEX player_certificates_player_idx
	ON public.player_certificates (player_id, tournament_id);
CREATE INDEX player_certificates_tournament_idx
	ON public.player_certificates (tournament_id);

REVOKE ALL ON TABLE public.tournament_awards, public.player_certificates FROM anon, authenticated;
GRANT SELECT ON TABLE public.tournament_awards, public.player_certificates TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.tournament_awards, public.player_certificates TO authenticated;
GRANT ALL ON TABLE public.tournament_awards, public.player_certificates TO service_role;

ALTER TABLE public.tournament_awards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_certificates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read tournament awards"
	ON public.tournament_awards FOR SELECT TO anon, authenticated
	USING (true);

CREATE POLICY "Anyone can read player certificates"
	ON public.player_certificates FOR SELECT TO anon, authenticated
	USING (true);

CREATE POLICY "Organizers manage tournament awards"
	ON public.tournament_awards FOR INSERT TO authenticated
	WITH CHECK (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	);

CREATE POLICY "Organizers update tournament awards"
	ON public.tournament_awards FOR UPDATE TO authenticated
	USING (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	)
	WITH CHECK (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	);

CREATE POLICY "Organizers manage player certificates"
	ON public.player_certificates FOR INSERT TO authenticated
	WITH CHECK (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	);

CREATE POLICY "Organizers update player certificates"
	ON public.player_certificates FOR UPDATE TO authenticated
	USING (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	)
	WITH CHECK (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	);

CREATE OR REPLACE FUNCTION public.get_player_suspension_status(p_match_id uuid, p_player_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
	v_match public.matches%ROWTYPE;
	v_tournament public.tournaments%ROWTYPE;
	v_yellow integer := 0;
	v_red integer := 0;
	v_suspend_remaining integer := 0;
	v_reason text := null;
	r record;
BEGIN
	SELECT * INTO v_match FROM public.matches WHERE id = p_match_id;
	IF v_match.id IS NULL THEN
		RETURN jsonb_build_object('suspended', false, 'reason', null, 'yellow_cards', 0, 'red_cards', 0);
	END IF;
	SELECT * INTO v_tournament
	FROM public.tournaments
	WHERE name = v_match.tournament_name;
	IF v_tournament.id IS NULL THEN
		RETURN jsonb_build_object('suspended', false, 'reason', null, 'yellow_cards', 0, 'red_cards', 0);
	END IF;

	FOR r IN
		SELECT m.id AS match_id, m.kickoff_at,
			COUNT(me.id) FILTER (WHERE me.event_type = 'yellow_card') AS yellow_count,
			COUNT(me.id) FILTER (WHERE me.event_type = 'red_card') AS red_count
		FROM public.matches AS m
		LEFT JOIN public.match_events AS me
			ON me.match_id = m.id AND me.player_id = p_player_id
		WHERE m.tournament_name = v_tournament.name
			AND m.status IN ('completed', 'in_progress')
			AND m.kickoff_at < v_match.kickoff_at
		GROUP BY m.id, m.kickoff_at
		ORDER BY m.kickoff_at ASC
	LOOP
		IF v_suspend_remaining > 0 THEN
			v_suspend_remaining := v_suspend_remaining - 1;
			CONTINUE;
		END IF;

		IF r.red_count > 0 THEN
			v_red := v_red + r.red_count;
			v_yellow := 0;
			v_suspend_remaining := 1;
			v_reason := 'red_card';
			CONTINUE;
		END IF;

		v_yellow := v_yellow + r.yellow_count;
		IF v_yellow >= 2 THEN
			v_yellow := 0;
			v_suspend_remaining := 1;
			v_reason := 'two_yellow_cards';
		END IF;
	END LOOP;

	IF v_suspend_remaining > 0 THEN
		RETURN jsonb_build_object(
			'suspended', true,
			'reason', v_reason,
			'yellow_cards', v_yellow,
			'red_cards', v_red
		);
	END IF;

	RETURN jsonb_build_object('suspended', false, 'reason', null, 'yellow_cards', v_yellow, 'red_cards', v_red);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_suspension_status(uuid, uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.issue_participation_certificates(p_tournament_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_tournament public.tournaments%ROWTYPE;
	v_count integer := 0;
	v_certificate text;
BEGIN
	IF v_uid IS NULL OR NOT (
		public.has_role(v_uid, 'organizer'::public.app_role)
		OR public.has_role(v_uid, 'admin'::public.app_role)
	) THEN
		RAISE EXCEPTION 'Only organizer or admin may issue certificates' USING ERRCODE = '42501';
	END IF;

	SELECT * INTO v_tournament FROM public.tournaments WHERE id = p_tournament_id;
	IF v_tournament.id IS NULL THEN
		RAISE EXCEPTION 'Tournament not found' USING ERRCODE = 'P0002';
	END IF;
	IF v_tournament.status != 'completed' THEN
		RAISE EXCEPTION 'Certificates can be issued only after tournament completion' USING ERRCODE = 'P0001';
	END IF;

	INSERT INTO public.player_certificates (
		certificate_no, player_id, tournament_id, registration_id,
		award_title, issue_date, metadata
	)
	SELECT
		'CERT-' || upper(regexp_replace(v_tournament.slug, '[^a-zA-Z0-9]+', '-', 'g'))
			|| '-' || upper(left(replace(p.football_id, '-', ''), 8)),
		p.id,
		v_tournament.id,
		tr.id,
		COALESCE((SELECT ta.award_title FROM (
			SELECT CASE ta.award_type
				WHEN 'champion' THEN 'Juara 1'
				WHEN 'runner_up' THEN 'Juara 2'
				WHEN 'third_place' THEN 'Juara 3'
				WHEN 'fair_play' THEN 'Fair Play'
				WHEN 'top_scorer' THEN 'Top Scorer'
				WHEN 'best_player' THEN 'Best Player'
				WHEN 'best_goalkeeper' THEN 'Best Goalkeeper'
			END AS award_title
			FROM public.tournament_awards AS ta
			WHERE ta.tournament_id = v_tournament.id
				AND (ta.player_id = ts.player_id OR ta.registration_id = tr.id)
			LIMIT 1
		) AS ta), 'Peserta Resmi'),
		CURRENT_DATE,
		jsonb_build_object(
			'tournament_name', v_tournament.name,
			'tournament_slug', v_tournament.slug,
			'club_id', tr.club_id
		)
	FROM public.tournament_squad AS ts
	JOIN public.tournament_registrations AS tr ON tr.id = ts.registration_id
	JOIN public.players AS p ON p.id = ts.player_id
	WHERE tr.tournament_id = v_tournament.id
		AND tr.status = 'approved'
		AND ts.screening_status = 'eligible'
	ON CONFLICT (player_id, tournament_id, award_title) DO NOTHING;

	GET DIAGNOSTICS v_count = ROW_COUNT;
	RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.issue_participation_certificates(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_participation_certificates(uuid) TO authenticated, service_role;
