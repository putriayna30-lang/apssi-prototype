CREATE OR REPLACE FUNCTION public.is_coach(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
	SELECT EXISTS (
		SELECT 1 FROM public.user_roles
		WHERE user_id = _user_id AND role = 'coach'
	)
	OR EXISTS (
		SELECT 1 FROM public.club_members
		WHERE user_id = _user_id AND role = 'coach'
	);
$$;

REVOKE ALL ON FUNCTION public.is_coach(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_coach(uuid) TO authenticated, service_role;

CREATE TABLE public.match_evaluations (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
	player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
	coach_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
	technique_rating integer CHECK (technique_rating BETWEEN 1 AND 100),
	tactics_rating integer CHECK (tactics_rating BETWEEN 1 AND 100),
	physical_rating integer CHECK (physical_rating BETWEEN 1 AND 100),
	mental_rating integer CHECK (mental_rating BETWEEN 1 AND 100),
	coach_notes text,
	strengths text[] NOT NULL DEFAULT '{}',
	improvements text[] NOT NULL DEFAULT '{}',
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (match_id, player_id)
);

CREATE INDEX match_evaluations_match_idx
	ON public.match_evaluations (match_id, player_id);
CREATE INDEX match_evaluations_player_created_idx
	ON public.match_evaluations (player_id, created_at DESC);
CREATE INDEX match_evaluations_coach_idx
	ON public.match_evaluations (coach_id);

REVOKE ALL ON TABLE public.match_evaluations FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.match_evaluations TO authenticated;
GRANT ALL ON TABLE public.match_evaluations TO service_role;
ALTER TABLE public.match_evaluations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authorized accounts read match evaluations"
	ON public.match_evaluations FOR SELECT TO authenticated
	USING (
		public.is_club_member(
			(SELECT p.club_id FROM public.players AS p WHERE p.id = match_evaluations.player_id)
		)
		OR EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = match_evaluations.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation IN ('self', 'parent', 'guardian')
		)
	);

CREATE POLICY "Coach or club staff insert match evaluations"
	ON public.match_evaluations FOR INSERT TO authenticated
	WITH CHECK (
		coach_id = (SELECT auth.uid())
		AND (
			public.is_coach((SELECT auth.uid()))
			OR public.is_club_member(
				(SELECT p.club_id FROM public.players AS p WHERE p.id = match_evaluations.player_id),
				'admin'
			)
			OR public.is_club_member(
				(SELECT p.club_id FROM public.players AS p WHERE p.id = match_evaluations.player_id),
				'owner'
			)
			OR public.is_club_member(
				(SELECT p.club_id FROM public.players AS p WHERE p.id = match_evaluations.player_id),
				'staff'
			)
		)
		AND EXISTS (
			SELECT 1
			FROM public.match_lineups AS ml
			WHERE ml.match_id = match_evaluations.match_id
				AND ml.player_id = match_evaluations.player_id
		)
	);

CREATE POLICY "Coach or club staff update match evaluations"
	ON public.match_evaluations FOR UPDATE TO authenticated
	USING (
		coach_id = (SELECT auth.uid())
		OR public.is_club_member(
			(SELECT p.club_id FROM public.players AS p WHERE p.id = match_evaluations.player_id),
			'admin'
		)
		OR public.is_club_member(
			(SELECT p.club_id FROM public.players AS p WHERE p.id = match_evaluations.player_id),
			'owner'
		)
	)
	WITH CHECK (
		coach_id = (SELECT auth.uid())
		OR public.is_club_member(
			(SELECT p.club_id FROM public.players AS p WHERE p.id = match_evaluations.player_id),
			'admin'
		)
		OR public.is_club_member(
			(SELECT p.club_id FROM public.players AS p WHERE p.id = match_evaluations.player_id),
			'owner'
		)
	);

CREATE OR REPLACE FUNCTION public.touch_match_evaluation_updated_at()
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

REVOKE ALL ON FUNCTION public.touch_match_evaluation_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS match_evaluations_touch_updated_at ON public.match_evaluations;
CREATE TRIGGER match_evaluations_touch_updated_at
	BEFORE UPDATE ON public.match_evaluations
	FOR EACH ROW EXECUTE FUNCTION public.touch_match_evaluation_updated_at();

CREATE OR REPLACE FUNCTION public.upsert_match_evaluations(p_evaluations jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_item jsonb;
	v_count integer := 0;
	v_match_id uuid;
	v_player_id uuid;
	v_club_id uuid;
BEGIN
	IF v_uid IS NULL OR NOT (
		public.is_coach(v_uid)
		OR EXISTS (SELECT 1 FROM public.club_members WHERE user_id = v_uid AND role IN ('admin', 'owner', 'staff'))
	) THEN
		RAISE EXCEPTION 'Only coach or club staff may save match evaluations' USING ERRCODE = '42501';
	END IF;
	IF p_evaluations IS NULL OR jsonb_typeof(p_evaluations) <> 'array' THEN
		RAISE EXCEPTION 'Evaluations must be a JSON array' USING ERRCODE = '22023';
	END IF;

	FOR v_item IN SELECT * FROM jsonb_array_elements(p_evaluations)
	LOOP
		v_match_id := (v_item->>'match_id')::uuid;
		v_player_id := (v_item->>'player_id')::uuid;

		IF v_match_id IS NULL OR v_player_id IS NULL THEN
			RAISE EXCEPTION 'match_id and player_id are required' USING ERRCODE = '22023';
		END IF;
		SELECT p.club_id INTO v_club_id FROM public.players AS p WHERE p.id = v_player_id;
		IF v_club_id IS NULL THEN
			RAISE EXCEPTION 'Player not found' USING ERRCODE = 'P0002';
		END IF;
		IF NOT (
			public.is_coach(v_uid)
			OR public.is_club_member(v_club_id, 'admin')
			OR public.is_club_member(v_club_id, 'owner')
			OR public.is_club_member(v_club_id, 'staff')
		) THEN
			RAISE EXCEPTION 'Not authorized for this player club' USING ERRCODE = '42501';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM public.match_lineups AS ml
			WHERE ml.match_id = v_match_id AND ml.player_id = v_player_id
		) THEN
			RAISE EXCEPTION 'Player is not in match lineup' USING ERRCODE = 'P0001';
		END IF;

		INSERT INTO public.match_evaluations (
			match_id, player_id, coach_id,
			technique_rating, tactics_rating, physical_rating, mental_rating,
			coach_notes, strengths, improvements
		)
		VALUES (
			v_match_id, v_player_id, v_uid,
			NULLIF(v_item->>'technique_rating', '')::integer,
			NULLIF(v_item->>'tactics_rating', '')::integer,
			NULLIF(v_item->>'physical_rating', '')::integer,
			NULLIF(v_item->>'mental_rating', '')::integer,
			NULLIF(v_item->>'coach_notes', ''),
			COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_item->'strengths', '[]'::jsonb))), '{}'),
			COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_item->'improvements', '[]'::jsonb))), '{}')
		)
		ON CONFLICT (match_id, player_id) DO UPDATE SET
			coach_id = EXCLUDED.coach_id,
			technique_rating = EXCLUDED.technique_rating,
			tactics_rating = EXCLUDED.tactics_rating,
			physical_rating = EXCLUDED.physical_rating,
			mental_rating = EXCLUDED.mental_rating,
			coach_notes = EXCLUDED.coach_notes,
			strengths = EXCLUDED.strengths,
			improvements = EXCLUDED.improvements,
			updated_at = now();
		v_count := v_count + 1;
	END LOOP;

	RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.upsert_match_evaluations(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_match_evaluations(jsonb) TO authenticated, service_role;
