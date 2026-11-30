CREATE OR REPLACE FUNCTION public.get_player_suspension_status(p_match_id uuid, p_player_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_match public.matches%ROWTYPE;
	v_tournament public.tournaments%ROWTYPE;
	v_yellow integer := 0;
	v_red integer := 0;
	v_suspend_remaining integer := 0;
	v_reason text := null;
	v_has_unpaid_fines boolean := false;
	v_unpaid_fine_amount numeric := 0;
	v_unpaid_fine_count integer := 0;
	v_enforce_fine_suspension boolean := true;
	v_suspended boolean := false;
	r record;
BEGIN
	SELECT * INTO v_match FROM public.matches WHERE id = p_match_id;
	IF v_match.id IS NULL THEN
		RETURN jsonb_build_object(
			'suspended', false, 'reason', null, 'yellow_cards', 0, 'red_cards', 0,
			'has_unpaid_fines', false, 'unpaid_fine_amount', 0, 'unpaid_fine_count', 0
		);
	END IF;

	SELECT * INTO v_tournament
	FROM public.tournaments
	WHERE name = v_match.tournament_name
	ORDER BY created_at DESC
	LIMIT 1;
	IF v_tournament.id IS NULL THEN
		RETURN jsonb_build_object(
			'suspended', false, 'reason', null, 'yellow_cards', 0, 'red_cards', 0,
			'has_unpaid_fines', false, 'unpaid_fine_amount', 0, 'unpaid_fine_count', 0
		);
	END IF;

	IF NOT (
		coalesce(auth.jwt() ->> 'role' = 'service_role', false)
		OR (
			v_uid IS NOT NULL
			AND (
				coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
				OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
				OR v_match.referee_id = v_uid
				OR public.is_linked_to_player(v_uid, p_player_id)
				OR EXISTS (
					SELECT 1
					FROM public.club_members AS cm
					JOIN public.clubs AS c ON c.id = cm.club_id
					JOIN public.tournament_registrations AS tr
						ON tr.club_id = cm.club_id
						AND tr.tournament_id = v_tournament.id
						AND tr.status = 'approved'
					JOIN public.tournament_squad AS ts
						ON ts.registration_id = tr.id
						AND ts.player_id = p_player_id
					WHERE cm.user_id = v_uid
						AND cm.role IN ('coach', 'admin')
						AND c.name IN (v_match.home_team, v_match.away_team)
				)
			)
		)
	) THEN
		RAISE EXCEPTION 'Not authorized to inspect this player suspension status'
			USING ERRCODE = '42501';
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

	SELECT count(*)::integer, coalesce(sum(i.amount), 0)
	INTO v_unpaid_fine_count, v_unpaid_fine_amount
	FROM public.invoices AS i
	WHERE i.player_id = p_player_id
		AND i.tournament_id = v_tournament.id
		AND i.category = 'denda_kartu'
		AND i.status = 'pending';
	v_has_unpaid_fines := v_unpaid_fine_count > 0;

	SELECT coalesce(
		(SELECT rules.enforce_fine_suspension
		 FROM public.tournament_rules AS rules
		 WHERE rules.tournament_id = v_tournament.id),
		true
	) INTO v_enforce_fine_suspension;

	v_suspended := v_suspend_remaining > 0;
	IF NOT v_suspended AND v_enforce_fine_suspension AND v_has_unpaid_fines THEN
		v_suspended := true;
		v_reason := 'unpaid_card_fine';
	END IF;

	RETURN jsonb_build_object(
		'suspended', v_suspended,
		'reason', CASE WHEN v_suspended THEN v_reason ELSE null END,
		'yellow_cards', v_yellow,
		'red_cards', v_red,
		'has_unpaid_fines', v_has_unpaid_fines,
		'unpaid_fine_amount', v_unpaid_fine_amount,
		'unpaid_fine_count', v_unpaid_fine_count
	);
END;
$$;

REVOKE ALL ON FUNCTION public.get_player_suspension_status(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_player_suspension_status(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_player_suspension_on_lineup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_status jsonb;
	v_reason text;
BEGIN
	v_status := public.get_player_suspension_status(NEW.match_id, NEW.player_id);
	IF coalesce((v_status ->> 'suspended')::boolean, false) THEN
		v_reason := coalesce(v_status ->> 'reason', 'sanksi aktif');
		RAISE EXCEPTION 'Pemain % sedang dalam masa suspensi (%) dan tidak boleh didaftarkan ke DSP',
			NEW.player_id, v_reason USING ERRCODE = '42501';
	END IF;
	RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_player_suspension_on_lineup() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS match_lineups_enforce_player_suspension ON public.match_lineups;
CREATE TRIGGER match_lineups_enforce_player_suspension
BEFORE INSERT OR UPDATE ON public.match_lineups
FOR EACH ROW EXECUTE FUNCTION public.enforce_player_suspension_on_lineup();
