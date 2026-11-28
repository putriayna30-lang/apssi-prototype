CREATE TABLE public.match_lineups (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
	registration_id uuid NOT NULL REFERENCES public.tournament_registrations(id) ON DELETE CASCADE,
	player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
	lineup_type text NOT NULL CHECK (lineup_type IN ('starter', 'substitute')),
	jersey_number integer NOT NULL CHECK (jersey_number BETWEEN 1 AND 99),
	position text NOT NULL CHECK (position IN ('GK', 'DF', 'MF', 'FW')),
	is_captain boolean NOT NULL DEFAULT false,
	checked_in_at timestamptz,
	checked_in_by uuid REFERENCES auth.users(id),
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (match_id, player_id),
	UNIQUE (match_id, jersey_number)
);

CREATE INDEX match_lineups_match_type_idx
	ON public.match_lineups (match_id, lineup_type);
CREATE INDEX match_lineups_registration_idx
	ON public.match_lineups (registration_id, player_id);

REVOKE ALL ON TABLE public.match_lineups FROM anon, authenticated;
GRANT SELECT ON TABLE public.match_lineups TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.match_lineups TO authenticated;
GRANT ALL ON TABLE public.match_lineups TO service_role;

ALTER TABLE public.match_lineups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read match lineups"
	ON public.match_lineups FOR SELECT TO anon, authenticated
	USING (true);

CREATE POLICY "Club coaches and organizers insert lineups"
	ON public.match_lineups FOR INSERT TO authenticated
	WITH CHECK (
		(
			SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
			OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
		)
		OR EXISTS (
			SELECT 1
			FROM public.matches AS m
			JOIN public.tournament_registrations AS tr ON tr.id = registration_id
			JOIN public.clubs AS c ON c.id = tr.club_id
			WHERE m.id = match_id
				AND m.kickoff_at > now()
				AND tr.status = 'approved'
				AND (c.name = m.home_team OR c.name = m.away_team)
				AND (public.is_club_member(tr.club_id, 'admin') OR public.is_club_member(tr.club_id, 'coach'))
		)
		AND EXISTS (
			SELECT 1
			FROM public.tournament_squad AS ts
			WHERE ts.registration_id = match_lineups.registration_id
				AND ts.player_id = match_lineups.player_id
				AND ts.screening_status = 'eligible'
		)
	);

CREATE POLICY "Club coaches and organizers update lineups"
	ON public.match_lineups FOR UPDATE TO authenticated
	USING (
		(
			SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
			OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
		)
		OR EXISTS (
			SELECT 1
			FROM public.matches AS m
			JOIN public.tournament_registrations AS tr ON tr.id = match_lineups.registration_id
			JOIN public.clubs AS c ON c.id = tr.club_id
			WHERE m.id = match_lineups.match_id
				AND m.kickoff_at > now()
				AND tr.status = 'approved'
				AND (c.name = m.home_team OR c.name = m.away_team)
				AND (public.is_club_member(tr.club_id, 'admin') OR public.is_club_member(tr.club_id, 'coach'))
		)
	)
	WITH CHECK (
		(
			SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
			OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
		)
		OR EXISTS (
			SELECT 1
			FROM public.matches AS m
			JOIN public.tournament_registrations AS tr ON tr.id = match_lineups.registration_id
			JOIN public.clubs AS c ON c.id = tr.club_id
			WHERE m.id = match_lineups.match_id
				AND m.kickoff_at > now()
				AND tr.status = 'approved'
				AND (c.name = m.home_team OR c.name = m.away_team)
				AND (public.is_club_member(tr.club_id, 'admin') OR public.is_club_member(tr.club_id, 'coach'))
		)
	);

CREATE POLICY "Club coaches and organizers delete lineups"
	ON public.match_lineups FOR DELETE TO authenticated
	USING (
		(
			SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
			OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
		)
		OR EXISTS (
			SELECT 1
			FROM public.matches AS m
			JOIN public.tournament_registrations AS tr ON tr.id = match_lineups.registration_id
			JOIN public.clubs AS c ON c.id = tr.club_id
			WHERE m.id = match_lineups.match_id
				AND m.kickoff_at > now()
				AND tr.status = 'approved'
				AND (c.name = m.home_team OR c.name = m.away_team)
				AND (public.is_club_member(tr.club_id, 'admin') OR public.is_club_member(tr.club_id, 'coach'))
		)
	);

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
	v_lineup public.match_lineups%ROWTYPE;
	v_team text;
	v_at timestamptz;
BEGIN
	IF v_uid IS NULL OR NOT (
		public.has_role(v_uid, 'organizer') OR public.has_role(v_uid, 'admin')
	) THEN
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

	SELECT ml.* INTO v_lineup
	FROM public.match_lineups AS ml
	WHERE ml.match_id = _match_id AND ml.player_id = v_player.id;

	IF v_lineup.id IS NULL THEN
		RETURN jsonb_build_object(
			'status', 'not_in_lineup',
			'player_name', v_player.full_name,
			'football_id', v_player.football_id,
			'team', v_player.team
		);
	END IF;

	SELECT c.name INTO v_team
	FROM public.tournament_registrations AS tr
	JOIN public.clubs AS c ON c.id = tr.club_id
	WHERE tr.id = v_lineup.registration_id;

	INSERT INTO public.match_checkins (match_id, player_id, method, checked_in_by)
	VALUES (_match_id, v_player.id, _method, v_uid)
	ON CONFLICT (match_id, player_id) DO NOTHING
	RETURNING checked_in_at INTO v_at;

	IF v_at IS NULL THEN
		SELECT checked_in_at INTO v_at FROM public.match_checkins
			WHERE match_id = _match_id AND player_id = v_player.id;
		UPDATE public.match_lineups
			SET checked_in_at = COALESCE(checked_in_at, v_at), checked_in_by = COALESCE(checked_in_by, v_uid), updated_at = now()
			WHERE id = v_lineup.id;
		RETURN jsonb_build_object(
			'status', 'duplicate',
			'player_name', v_player.full_name,
			'football_id', v_player.football_id,
			'team', v_team,
			'lineup_type', v_lineup.lineup_type,
			'checked_in_at', v_at
		);
	END IF;

	UPDATE public.match_lineups
		SET checked_in_at = v_at, checked_in_by = v_uid, updated_at = now()
		WHERE id = v_lineup.id;

	RETURN jsonb_build_object(
		'status', 'ok',
		'player_name', v_player.full_name,
		'football_id', v_player.football_id,
		'team', v_team,
		'lineup_type', v_lineup.lineup_type,
		'checked_in_at', v_at
	);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.check_in_player(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_in_player(uuid, text, text) TO authenticated, service_role;
