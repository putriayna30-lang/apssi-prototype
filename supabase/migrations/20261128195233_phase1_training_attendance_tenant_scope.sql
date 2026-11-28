CREATE OR REPLACE FUNCTION public.record_training_attendance(
	_session_id uuid,
	_code text,
	_method text DEFAULT 'qr'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := (SELECT auth.uid());
	v_raw text := btrim(COALESCE(_code, ''));
	v_session public.training_sessions%ROWTYPE;
	v_player public.players%ROWTYPE;
	v_at timestamptz;
BEGIN
	IF v_uid IS NULL THEN
		RETURN jsonb_build_object('status', 'forbidden');
	END IF;
	IF _method IS NULL OR _method NOT IN ('qr', 'manual') THEN
		RETURN jsonb_build_object('status', 'invalid_method');
	END IF;

	SELECT * INTO v_session
	FROM public.training_sessions
	WHERE id = _session_id;
	IF NOT FOUND THEN
		RETURN jsonb_build_object('status', 'no_match');
	END IF;
	IF NOT (
		(SELECT public.is_club_member(v_session.club_id, 'admin'))
		OR (SELECT public.is_club_member(v_session.club_id, 'coach'))
	) THEN
		RETURN jsonb_build_object('status', 'forbidden');
	END IF;

	IF upper(v_raw) LIKE 'BOLAID:P:%' THEN
		SELECT * INTO v_player
		FROM public.players
		WHERE passport_token = lower(substr(v_raw, 10));
	ELSIF _method = 'manual' THEN
		SELECT * INTO v_player
		FROM public.players
		WHERE upper(football_id) = upper(v_raw);
	END IF;
	IF v_player.id IS NULL THEN
		RETURN jsonb_build_object('status', 'unknown');
	END IF;
	IF v_player.club_id IS DISTINCT FROM v_session.club_id OR v_player.team <> v_session.team THEN
		RETURN jsonb_build_object('status', 'not_in_roster');
	END IF;

	INSERT INTO public.training_attendance (session_id, player_id, method, recorded_by)
	VALUES (_session_id, v_player.id, _method, v_uid)
	ON CONFLICT (session_id, player_id) DO NOTHING
	RETURNING recorded_at INTO v_at;

	IF v_at IS NULL THEN
		SELECT recorded_at INTO v_at
		FROM public.training_attendance
		WHERE session_id = _session_id AND player_id = v_player.id;
		RETURN jsonb_build_object(
			'status', 'duplicate',
			'player_name', v_player.full_name,
			'football_id', v_player.football_id,
			'team', v_session.team,
			'checked_in_at', v_at
		);
	END IF;

	RETURN jsonb_build_object(
		'status', 'ok',
		'player_name', v_player.full_name,
		'football_id', v_player.football_id,
		'team', v_session.team,
		'checked_in_at', v_at
	);
END;
$$;

REVOKE ALL ON FUNCTION public.record_training_attendance(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_training_attendance(uuid, text, text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Coaches read assessments" ON public.player_assessments;
DROP POLICY IF EXISTS "Club members read assessments" ON public.player_assessments;
DROP POLICY IF EXISTS "Linked accounts read assessments" ON public.player_assessments;
CREATE POLICY "Club coaches and linked parents read assessments"
	ON public.player_assessments FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1
			FROM public.players AS p
			WHERE p.id = player_assessments.player_id
				AND (
					(SELECT public.is_club_member(p.club_id, 'coach'))
					OR (SELECT public.is_club_member(p.club_id, 'admin'))
				)
		)
		OR EXISTS (
			SELECT 1
			FROM public.player_links AS pl
			WHERE pl.player_id = player_assessments.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	);

DO $policy$
DECLARE
	v_table text;
	v_policy text;
	v_old_policies text[] := ARRAY[
		'Coaches read development plans',
		'Club members read development plans',
		'Linked accounts read development plans',
		'Coaches read player AI plans',
		'Club members read player AI plans',
		'Linked accounts read player AI plans'
	];
BEGIN
	FOREACH v_table IN ARRAY ARRAY['player_ai_plans', 'development_plans'] LOOP
		IF to_regclass(format('public.%I', v_table)) IS NULL THEN
			CONTINUE;
		END IF;

		FOREACH v_policy IN ARRAY v_old_policies LOOP
			EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_policy, v_table);
		END LOOP;

		EXECUTE format(
			'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (
				EXISTS (
					SELECT 1
					FROM public.players AS p
					WHERE p.id = %I.player_id
						AND (
							(SELECT public.is_club_member(p.club_id, ''coach''))
							OR (SELECT public.is_club_member(p.club_id, ''admin''))
						)
				)
				OR EXISTS (
					SELECT 1
					FROM public.player_links AS pl
					WHERE pl.player_id = %I.player_id
						AND pl.user_id = (SELECT auth.uid())
						AND pl.relation = ''parent''
				)
			)',
			'Club coaches and linked parents read plans',
			v_table,
			v_table,
			v_table
		);
	END LOOP;
END
$policy$;
