ALTER TABLE public.tournaments
	ADD COLUMN IF NOT EXISTS referee_assignment_authority text NOT NULL DEFAULT 'association'
		CHECK (referee_assignment_authority IN ('association', 'delegated_organizer'));

ALTER TABLE public.matches
	ADD COLUMN IF NOT EXISTS tournament_id uuid REFERENCES public.tournaments(id) ON DELETE CASCADE,
	ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.tournament_categories(id) ON DELETE CASCADE,
	ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'group'
		CHECK (stage IN ('group', 'swiss_round', 'round_of_32', 'round_of_16', 'quarter_final', 'semi_final', 'third_place', 'final', 'league')),
	ADD COLUMN IF NOT EXISTS group_name text,
	ADD COLUMN IF NOT EXISTS round_number integer NOT NULL DEFAULT 1,
	ADD COLUMN IF NOT EXISTS match_order integer,
	ADD COLUMN IF NOT EXISTS next_match_id uuid REFERENCES public.matches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_matches_tournament_category_stage
	ON public.matches (tournament_id, category_id, stage);

CREATE TABLE IF NOT EXISTS public.tournament_draws (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
	category_id uuid NOT NULL REFERENCES public.tournament_categories(id) ON DELETE CASCADE,
	format text NOT NULL CHECK (
		format IN (
			'single_elimination',
			'half_round_robin',
			'full_round_robin',
			'swiss_system',
			'group_knockout'
		)
	),
	total_teams integer NOT NULL CHECK (total_teams >= 2),
	settings jsonb NOT NULL DEFAULT '{
		"group_count": 4,
		"advancing_per_group": 2,
		"has_third_place_match": true,
		"swiss_rounds": 4,
		"group_match_reduction": "standard"
	}'::jsonb,
	status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'completed')),
	drawn_by uuid NOT NULL,
	drawn_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (tournament_id, category_id)
);

ALTER TABLE public.tournament_draws ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public may view tournament draws"
	ON public.tournament_draws FOR SELECT
	USING (true);
CREATE POLICY "Organizers and Admins may manage draws"
	ON public.tournament_draws FOR ALL
	TO authenticated
	USING (
		coalesce(public.has_role(auth.uid(), 'organizer'::public.app_role), false)
		OR coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false)
	)
	WITH CHECK (
		coalesce(public.has_role(auth.uid(), 'organizer'::public.app_role), false)
		OR coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false)
	);

REVOKE ALL ON public.tournament_draws FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tournament_draws TO anon, authenticated;
GRANT ALL ON public.tournament_draws TO authenticated;

CREATE OR REPLACE FUNCTION public.assign_match_referee(
	p_match_id uuid,
	p_referee_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_tournament_id uuid;
	v_authority text;
BEGIN
	IF v_uid IS NULL OR NOT (
		coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
		OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
	) THEN
		RAISE EXCEPTION 'Only organizers or admins may assign match referees'
			USING ERRCODE = '42501';
	END IF;

	SELECT m.tournament_id, t.referee_assignment_authority
	INTO v_tournament_id, v_authority
	FROM public.matches AS m
	LEFT JOIN public.tournaments AS t ON t.id = m.tournament_id
	WHERE m.id = p_match_id;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Match not found: %', p_match_id
			USING ERRCODE = 'P0002';
	END IF;

	IF NOT coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
		AND v_authority IS DISTINCT FROM 'delegated_organizer' THEN
		RAISE EXCEPTION 'Penugasan wasit adalah wewenang eksklusif Asosiasi (PSSI). Turnamen ini tidak memiliki izin delegasi penugasan wasit.'
			USING ERRCODE = '42501';
	END IF;

	IF p_referee_user_id IS NOT NULL THEN
		IF NOT EXISTS (
			SELECT 1
			FROM public.referee_licenses AS license
			WHERE license.referee_user_id = p_referee_user_id
				AND license.status = 'verified'
				AND (license.expiry_date IS NULL OR license.expiry_date >= CURRENT_DATE)
		) THEN
			RAISE EXCEPTION 'Wasit belum terakreditasi asosiasi atau lisensi telah kedaluwarsa'
				USING ERRCODE = '22023';
		END IF;

		IF EXISTS (
			SELECT 1
			FROM public.disciplinary_sanctions AS sanction
			WHERE sanction.target_type = 'referee'
				AND sanction.target_id = p_referee_user_id
				AND sanction.status = 'active'
				AND sanction.start_date <= CURRENT_DATE
				AND (sanction.end_date IS NULL OR sanction.end_date >= CURRENT_DATE)
		) THEN
			RAISE EXCEPTION 'Wasit sedang dalam masa sanksi Komdis dan tidak dapat ditugaskan'
				USING ERRCODE = '42501';
		END IF;
	END IF;

	UPDATE public.matches
	SET referee_id = p_referee_user_id,
		referee_confirmed_at = NULL
	WHERE id = p_match_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_tournament_draw(
	p_tournament_id uuid,
	p_category_id uuid,
	p_format text,
	p_settings jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_tournament_name text;
	v_tournament_start date;
	v_sanction_status text;
	v_category_code text;
	v_team_names text[];
	v_circle text[];
	v_group_teams text[];
	v_round_robin_team_count integer;
	v_leg_count integer;
	v_group_count integer;
	v_group_match_reduction text;
	v_group_index integer;
	v_team_index integer;
	v_pair_index integer;
	v_leg integer;
	v_round integer;
	v_round_count integer;
	v_bracket_size integer;
	v_bracket_rounds integer;
	v_remaining_rounds integer;
	v_split integer;
	v_slot_teams text[];
	v_slot_matches uuid[];
	v_next_teams text[];
	v_next_matches uuid[];
	v_home_team text;
	v_away_team text;
	v_match_id uuid;
	v_draw_id uuid;
	v_match_order integer := 0;
	v_team_count integer;
	v_format text := p_format;
	v_settings jsonb := '{
		"group_count": 4,
		"advancing_per_group": 2,
		"has_third_place_match": true,
		"swiss_rounds": 4,
		"group_match_reduction": "standard"
	}'::jsonb || coalesce(p_settings, '{}'::jsonb);
BEGIN
	IF v_uid IS NULL OR NOT (
		coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
		OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
	) THEN
		RAISE EXCEPTION 'Only organizers or admins may generate tournament draws'
			USING ERRCODE = '42501';
	END IF;

	IF v_format NOT IN (
		'single_elimination', 'half_round_robin', 'full_round_robin',
		'swiss_system', 'group_knockout'
	) THEN
		RAISE EXCEPTION 'Format drawing tidak didukung: %', v_format
			USING ERRCODE = '22023';
	END IF;

	SELECT t.name, t.start_date, t.sanction_status, c.code
	INTO v_tournament_name, v_tournament_start, v_sanction_status, v_category_code
	FROM public.tournament_categories AS c
	JOIN public.tournaments AS t ON t.id = c.tournament_id
	WHERE t.id = p_tournament_id AND c.id = p_category_id
	FOR UPDATE OF t, c;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Kategori tidak ditemukan pada turnamen tersebut'
			USING ERRCODE = 'P0002';
	END IF;

	IF v_sanction_status IS DISTINCT FROM 'approved' THEN
		RAISE EXCEPTION 'Turnamen belum mendapatkan surat keputusan (SK) pengesahan/sanction resmi dari Asosiasi.'
			USING ERRCODE = '42501';
	END IF;

	SELECT array_agg(club.name ORDER BY random())
	INTO v_team_names
	FROM public.tournament_registrations AS registration
	JOIN public.clubs AS club ON club.id = registration.club_id
	WHERE registration.tournament_id = p_tournament_id
		AND registration.category_id = p_category_id
		AND registration.status = 'approved';

	v_team_count := coalesce(cardinality(v_team_names), 0);
	IF v_team_count < 2 THEN
		RAISE EXCEPTION 'Minimal dua tim dengan registrasi disetujui diperlukan untuk drawing.'
			USING ERRCODE = '22023';
	END IF;

	IF EXISTS (
		SELECT 1
		FROM public.matches AS m
		WHERE m.tournament_id = p_tournament_id
			AND m.category_id = p_category_id
			AND (
				m.status <> 'scheduled'
				OR m.home_score <> 0
				OR m.away_score <> 0
				OR m.match_report_submitted_at IS NOT NULL
				OR m.incident_report IS NOT NULL
				OR m.referee_notes IS NOT NULL
			)
	) THEN
		RAISE EXCEPTION 'Drawing tidak dapat diganti karena sudah ada pertandingan berjalan, hasil, atau laporan.'
			USING ERRCODE = '42501';
	END IF;

	DELETE FROM public.matches
	WHERE tournament_id = p_tournament_id
		AND category_id = p_category_id
		AND status = 'scheduled'
		AND home_score = 0
		AND away_score = 0
		AND match_report_submitted_at IS NULL
		AND incident_report IS NULL
		AND referee_notes IS NULL;

	IF v_format = 'single_elimination' THEN
		v_bracket_size := 1;
		WHILE v_bracket_size < v_team_count LOOP
			v_bracket_size := v_bracket_size * 2;
		END LOOP;
		v_bracket_rounds := 0;
		v_round_count := v_bracket_size;
		WHILE v_round_count > 1 LOOP
			v_bracket_rounds := v_bracket_rounds + 1;
			v_round_count := v_round_count / 2;
		END LOOP;

		v_slot_teams := array_fill(NULL::text, ARRAY[v_bracket_size]);
		v_slot_matches := array_fill(NULL::uuid, ARRAY[v_bracket_size]);
		FOR v_team_index IN 1..v_team_count LOOP
			v_slot_teams[v_team_index] := v_team_names[v_team_index];
		END LOOP;

		FOR v_round IN 1..v_bracket_rounds LOOP
			v_remaining_rounds := v_bracket_rounds - v_round;
			v_next_teams := ARRAY[]::text[];
			v_next_matches := ARRAY[]::uuid[];
			FOR v_pair_index IN 1..(cardinality(v_slot_teams) / 2) LOOP
				v_home_team := v_slot_teams[v_pair_index * 2 - 1];
				v_away_team := v_slot_teams[v_pair_index * 2];
				IF v_home_team IS NOT NULL OR v_slot_matches[v_pair_index * 2 - 1] IS NOT NULL THEN
					IF v_away_team IS NOT NULL OR v_slot_matches[v_pair_index * 2] IS NOT NULL THEN
						v_match_order := v_match_order + 1;
						INSERT INTO public.matches (
							tournament_id, category_id, tournament_name, category,
							home_team, away_team, kickoff_at, venue, status,
							stage, round_number, match_order
						) VALUES (
							p_tournament_id, p_category_id, v_tournament_name, v_category_code,
							coalesce(v_home_team, 'TBD'), coalesce(v_away_team, 'TBD'),
							v_tournament_start::timestamptz, '', 'scheduled',
							CASE v_remaining_rounds
								WHEN 0 THEN 'final'
								WHEN 1 THEN 'semi_final'
								WHEN 2 THEN 'quarter_final'
								WHEN 3 THEN 'round_of_16'
								ELSE 'round_of_32'
							END,
							v_round, v_match_order
						) RETURNING id INTO v_match_id;

						IF v_slot_matches[v_pair_index * 2 - 1] IS NOT NULL THEN
							UPDATE public.matches SET next_match_id = v_match_id
							WHERE id = v_slot_matches[v_pair_index * 2 - 1];
						END IF;
						IF v_slot_matches[v_pair_index * 2] IS NOT NULL THEN
							UPDATE public.matches SET next_match_id = v_match_id
							WHERE id = v_slot_matches[v_pair_index * 2];
						END IF;
						v_next_teams := array_append(v_next_teams, NULL::text);
						v_next_matches := array_append(v_next_matches, v_match_id);
					ELSE
						v_next_teams := array_append(v_next_teams, v_home_team);
						v_next_matches := array_append(v_next_matches, v_slot_matches[v_pair_index * 2 - 1]);
					END IF;
				ELSE
					v_next_teams := array_append(v_next_teams, v_away_team);
					v_next_matches := array_append(v_next_matches, v_slot_matches[v_pair_index * 2]);
				END IF;
			END LOOP;
			v_slot_teams := v_next_teams;
			v_slot_matches := v_next_matches;
		END LOOP;

		IF coalesce((v_settings->>'has_third_place_match')::boolean, true) AND v_team_count >= 4 THEN
			v_match_order := v_match_order + 1;
			INSERT INTO public.matches (
				tournament_id, category_id, tournament_name, category,
				home_team, away_team, kickoff_at, venue, status,
				stage, round_number, match_order
			) VALUES (
				p_tournament_id, p_category_id, v_tournament_name, v_category_code,
				'TBD', 'TBD', v_tournament_start::timestamptz, '', 'scheduled',
				'third_place', v_bracket_rounds, v_match_order
			);
		END IF;

	ELSIF v_format IN ('half_round_robin', 'full_round_robin') THEN
		v_circle := v_team_names;
		IF cardinality(v_circle) % 2 = 1 THEN
			v_circle := array_append(v_circle, NULL::text);
		END IF;
		v_round_robin_team_count := cardinality(v_circle);
		v_round_count := v_round_robin_team_count - 1;
		v_leg_count := CASE WHEN v_format = 'full_round_robin' THEN 2 ELSE 1 END;
		FOR v_leg IN 1..v_leg_count LOOP
			FOR v_round IN 1..v_round_count LOOP
				FOR v_pair_index IN 1..(v_round_robin_team_count / 2) LOOP
					v_home_team := v_circle[v_pair_index];
					v_away_team := v_circle[v_round_robin_team_count - v_pair_index + 1];
					IF v_home_team IS NOT NULL AND v_away_team IS NOT NULL THEN
						IF v_leg = 2 THEN
							v_home_team := v_circle[v_round_robin_team_count - v_pair_index + 1];
							v_away_team := v_circle[v_pair_index];
						END IF;
						v_match_order := v_match_order + 1;
						INSERT INTO public.matches (
							tournament_id, category_id, tournament_name, category,
							home_team, away_team, kickoff_at, venue, status,
							stage, round_number, match_order
						) VALUES (
							p_tournament_id, p_category_id, v_tournament_name, v_category_code,
							v_home_team, v_away_team, v_tournament_start::timestamptz, '', 'scheduled',
							'league', v_round + ((v_leg - 1) * v_round_count), v_match_order
						);
					END IF;
				END LOOP;
				v_circle := ARRAY[v_circle[1]] || v_circle[v_round_robin_team_count] || v_circle[2:v_round_robin_team_count - 1];
			END LOOP;
			v_circle := v_team_names;
			IF cardinality(v_circle) % 2 = 1 THEN
				v_circle := array_append(v_circle, NULL::text);
			END IF;
		END LOOP;

	ELSIF v_format = 'swiss_system' THEN
		FOR v_pair_index IN 1..(v_team_count / 2) LOOP
			v_match_order := v_match_order + 1;
			INSERT INTO public.matches (
				tournament_id, category_id, tournament_name, category,
				home_team, away_team, kickoff_at, venue, status,
				stage, round_number, match_order
			) VALUES (
				p_tournament_id, p_category_id, v_tournament_name, v_category_code,
				v_team_names[v_pair_index * 2 - 1], v_team_names[v_pair_index * 2],
				v_tournament_start::timestamptz, '', 'scheduled',
				'swiss_round', 1, v_match_order
			);
		END LOOP;

	ELSE
		v_group_match_reduction := coalesce(v_settings->>'group_match_reduction', 'standard');
		IF v_group_match_reduction NOT IN ('standard', 'cross_pot') THEN
			RAISE EXCEPTION 'group_match_reduction harus bernilai standard atau cross_pot'
				USING ERRCODE = '22023';
		END IF;
		v_group_count := coalesce((v_settings->>'group_count')::integer, 4);
		IF v_group_count < 1 THEN
			RAISE EXCEPTION 'group_count minimal bernilai 1'
				USING ERRCODE = '22023';
		END IF;
		v_group_count := least(v_group_count, 26, floor(v_team_count / 2.0)::integer);

		FOR v_group_index IN 1..v_group_count LOOP
			v_group_teams := ARRAY[]::text[];
			FOR v_team_index IN 1..v_team_count LOOP
				IF (v_team_index - 1) % v_group_count = v_group_index - 1 THEN
					v_group_teams := array_append(v_group_teams, v_team_names[v_team_index]);
				END IF;
			END LOOP;

			IF v_group_match_reduction = 'cross_pot' THEN
				v_split := ceil(cardinality(v_group_teams) / 2.0)::integer;
				FOR v_pair_index IN 1..v_split LOOP
					FOR v_team_index IN (v_split + 1)..cardinality(v_group_teams) LOOP
						v_match_order := v_match_order + 1;
						INSERT INTO public.matches (
							tournament_id, category_id, tournament_name, category,
							home_team, away_team, kickoff_at, venue, status,
							stage, group_name, round_number, match_order
						) VALUES (
							p_tournament_id, p_category_id, v_tournament_name, v_category_code,
							v_group_teams[v_pair_index], v_group_teams[v_team_index],
							v_tournament_start::timestamptz, '', 'scheduled',
							'group', 'Group ' || chr(64 + v_group_index), 1, v_match_order
						);
					END LOOP;
				END LOOP;
			ELSE
				v_circle := v_group_teams;
				IF cardinality(v_circle) % 2 = 1 THEN
					v_circle := array_append(v_circle, NULL::text);
				END IF;
				v_round_robin_team_count := cardinality(v_circle);
				v_round_count := v_round_robin_team_count - 1;
				FOR v_round IN 1..v_round_count LOOP
					FOR v_pair_index IN 1..(v_round_robin_team_count / 2) LOOP
						v_home_team := v_circle[v_pair_index];
						v_away_team := v_circle[v_round_robin_team_count - v_pair_index + 1];
						IF v_home_team IS NOT NULL AND v_away_team IS NOT NULL THEN
							v_match_order := v_match_order + 1;
							INSERT INTO public.matches (
								tournament_id, category_id, tournament_name, category,
								home_team, away_team, kickoff_at, venue, status,
								stage, group_name, round_number, match_order
							) VALUES (
								p_tournament_id, p_category_id, v_tournament_name, v_category_code,
								v_home_team, v_away_team, v_tournament_start::timestamptz, '', 'scheduled',
								'group', 'Group ' || chr(64 + v_group_index), v_round, v_match_order
							);
						END IF;
					END LOOP;
					v_circle := ARRAY[v_circle[1]] || v_circle[v_round_robin_team_count] || v_circle[2:v_round_robin_team_count - 1];
				END LOOP;
			END IF;
		END LOOP;
	END IF;

	INSERT INTO public.tournament_draws (
		tournament_id, category_id, format, total_teams, settings, status, drawn_by
	) VALUES (
		p_tournament_id, p_category_id, v_format, v_team_count, v_settings, 'published', v_uid
	)
	ON CONFLICT (tournament_id, category_id) DO UPDATE SET
		format = EXCLUDED.format,
		total_teams = EXCLUDED.total_teams,
		settings = EXCLUDED.settings,
		status = 'published',
		drawn_by = EXCLUDED.drawn_by,
		drawn_at = now()
	RETURNING id INTO v_draw_id;

	RETURN v_draw_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_tournament_draw(p_draw_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_tournament_id uuid;
	v_category_id uuid;
BEGIN
	IF v_uid IS NULL OR NOT (
		coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
		OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
	) THEN
		RAISE EXCEPTION 'Only organizers or admins may reset tournament draws'
			USING ERRCODE = '42501';
	END IF;

	SELECT tournament_id, category_id
	INTO v_tournament_id, v_category_id
	FROM public.tournament_draws
	WHERE id = p_draw_id
	FOR UPDATE;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Drawing tidak ditemukan: %', p_draw_id
			USING ERRCODE = 'P0002';
	END IF;

	PERFORM 1 FROM public.tournament_categories
	WHERE id = v_category_id AND tournament_id = v_tournament_id
	FOR UPDATE;

	IF EXISTS (
		SELECT 1 FROM public.matches AS m
		WHERE m.tournament_id = v_tournament_id
			AND m.category_id = v_category_id
			AND (
				m.status <> 'scheduled'
				OR m.home_score <> 0
				OR m.away_score <> 0
				OR m.match_report_submitted_at IS NOT NULL
				OR m.incident_report IS NOT NULL
				OR m.referee_notes IS NOT NULL
			)
	) THEN
		RAISE EXCEPTION 'Drawing tidak dapat direset karena sudah ada pertandingan berjalan, hasil, atau laporan.'
			USING ERRCODE = '42501';
	END IF;

	DELETE FROM public.matches
	WHERE tournament_id = v_tournament_id
		AND category_id = v_category_id
		AND status = 'scheduled'
		AND home_score = 0
		AND away_score = 0
		AND match_report_submitted_at IS NULL
		AND incident_report IS NULL
		AND referee_notes IS NULL;

	DELETE FROM public.tournament_draws WHERE id = p_draw_id;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_match_referee(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.generate_tournament_draw(uuid, uuid, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reset_tournament_draw(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_match_referee(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_tournament_draw(uuid, uuid, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_tournament_draw(uuid) TO authenticated;