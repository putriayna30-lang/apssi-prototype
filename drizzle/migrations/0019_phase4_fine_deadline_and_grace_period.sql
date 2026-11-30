CREATE OR REPLACE FUNCTION public.generate_card_fine_invoice()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_match public.matches%ROWTYPE;
	v_next_match public.matches%ROWTYPE;
	v_tournament public.tournaments%ROWTYPE;
	v_rules public.tournament_rules%ROWTYPE;
	v_club public.clubs%ROWTYPE;
	v_fine_amount numeric;
	v_due_date date;
	v_payment_deadline_type text;
BEGIN
	IF NEW.event_type NOT IN ('yellow_card', 'red_card') OR NEW.player_id IS NULL THEN
		RETURN NEW;
	END IF;

	SELECT * INTO v_match
	FROM public.matches
	WHERE id = NEW.match_id;
	IF v_match.id IS NULL THEN
		RETURN NEW;
	END IF;

	SELECT * INTO v_tournament
	FROM public.tournaments
	WHERE name = v_match.tournament_name
	ORDER BY created_at DESC
	LIMIT 1;
	IF v_tournament.id IS NULL THEN
		RETURN NEW;
	END IF;

	SELECT * INTO v_rules
	FROM public.tournament_rules
	WHERE tournament_id = v_tournament.id;

	IF v_rules.id IS NULL THEN
		v_fine_amount := CASE NEW.event_type
			WHEN 'yellow_card' THEN 25000
			WHEN 'red_card' THEN 50000
		END;
	ELSE
		v_fine_amount := CASE NEW.event_type
			WHEN 'yellow_card' THEN v_rules.yellow_card_fine
			WHEN 'red_card' THEN v_rules.red_card_fine
		END;
	END IF;
	IF v_fine_amount <= 0 THEN
		RETURN NEW;
	END IF;

	v_payment_deadline_type := coalesce(v_rules.payment_deadline_type, 'before_next_match');
	IF v_payment_deadline_type = 'before_next_match' THEN
		SELECT * INTO v_club
		FROM public.clubs
		WHERE id = NEW.team_id;

		IF v_club.id IS NOT NULL THEN
			SELECT * INTO v_next_match
			FROM public.matches AS m
			WHERE m.tournament_name = v_match.tournament_name
				AND (m.home_team = v_club.name OR m.away_team = v_club.name)
				AND m.kickoff_at > v_match.kickoff_at
			ORDER BY m.kickoff_at ASC
			LIMIT 1;
		END IF;
		v_due_date := coalesce(v_next_match.kickoff_at::date, CURRENT_DATE + 3);
	ELSIF v_payment_deadline_type = 'within_24h' THEN
		v_due_date := (now() + interval '24 hours')::date;
	ELSIF v_payment_deadline_type = 'before_knockout' THEN
		SELECT * INTO v_next_match
		FROM public.matches AS m
		WHERE m.tournament_name = v_match.tournament_name
			AND m.kickoff_at > v_match.kickoff_at
			AND m.category ~* '(knockout|babak[[:space:]]+gugur|quarter.?final|semi.?final|final|play.?off)'
		ORDER BY m.kickoff_at ASC
		LIMIT 1;
		v_due_date := coalesce(v_next_match.kickoff_at::date, CURRENT_DATE + 7);
	ELSIF v_payment_deadline_type = 'none' THEN
		v_due_date := CURRENT_DATE + 14;
	ELSE
		v_due_date := CURRENT_DATE + 3;
	END IF;

	INSERT INTO public.invoices (
		club_id, player_id, tournament_id, match_id, title, category,
		amount, status, due_date, notes
	)
	VALUES (
		NEW.team_id,
		NEW.player_id,
		v_tournament.id,
		NEW.match_id,
		format(
			'Denda %s - %s',
			CASE NEW.event_type
				WHEN 'yellow_card' THEN 'Kartu Kuning'
				ELSE 'Kartu Merah'
			END,
			v_tournament.name
		),
		'denda_kartu',
		v_fine_amount,
		'pending',
		v_due_date,
		format(
			'Denda kartu menit ke-%s pada laga %s vs %s',
			NEW.minute,
			v_match.home_team,
			v_match.away_team
		)
	);

	RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_card_fine_invoice() FROM PUBLIC, anon, authenticated;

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
	v_rules public.tournament_rules%ROWTYPE;
	v_yellow integer := 0;
	v_red integer := 0;
	v_suspend_remaining integer := 0;
	v_reason text := null;
	v_has_unpaid_fines boolean := false;
	v_unpaid_fine_amount numeric := 0;
	v_unpaid_fine_count integer := 0;
	v_has_overdue_fines boolean := false;
	v_overdue_fine_amount numeric := 0;
	v_overdue_fine_count integer := 0;
	v_payment_deadline_type text := 'before_next_match';
	v_enforce_fine_suspension boolean := true;
	v_suspended boolean := false;
	r record;
BEGIN
	SELECT * INTO v_match FROM public.matches WHERE id = p_match_id;
	IF v_match.id IS NULL THEN
		RETURN jsonb_build_object(
			'suspended', false, 'reason', null, 'yellow_cards', 0, 'red_cards', 0,
			'has_unpaid_fines', false, 'unpaid_fine_amount', 0, 'unpaid_fine_count', 0,
			'has_overdue_fines', false, 'overdue_fine_amount', 0, 'overdue_fine_count', 0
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
			'has_unpaid_fines', false, 'unpaid_fine_amount', 0, 'unpaid_fine_count', 0,
			'has_overdue_fines', false, 'overdue_fine_amount', 0, 'overdue_fine_count', 0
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

	SELECT * INTO v_rules
	FROM public.tournament_rules AS rules
	WHERE rules.tournament_id = v_tournament.id;
	v_payment_deadline_type := coalesce(v_rules.payment_deadline_type, 'before_next_match');
	v_enforce_fine_suspension := coalesce(v_rules.enforce_fine_suspension, true);

	SELECT count(*)::integer, coalesce(sum(i.amount), 0)
	INTO v_unpaid_fine_count, v_unpaid_fine_amount
	FROM public.invoices AS i
	WHERE i.player_id = p_player_id
		AND i.tournament_id = v_tournament.id
		AND i.category = 'denda_kartu'
		AND i.status = 'pending';
	v_has_unpaid_fines := v_unpaid_fine_count > 0;

	SELECT count(*)::integer, coalesce(sum(i.amount), 0)
	INTO v_overdue_fine_count, v_overdue_fine_amount
	FROM public.invoices AS i
	WHERE i.player_id = p_player_id
		AND i.tournament_id = v_tournament.id
		AND i.category = 'denda_kartu'
		AND i.status = 'pending'
		AND i.match_id <> v_match.id
		AND CASE v_payment_deadline_type
			WHEN 'none' THEN false
			WHEN 'before_next_match' THEN (
				v_match.kickoff_at::date >= i.due_date
				OR EXISTS (
					SELECT 1
					FROM public.matches AS origin
					JOIN public.clubs AS fine_club ON fine_club.id = i.club_id
					WHERE origin.id = i.match_id
						AND origin.tournament_name = v_match.tournament_name
						AND (origin.home_team = fine_club.name OR origin.away_team = fine_club.name)
						AND origin.kickoff_at < v_match.kickoff_at
						AND (v_match.home_team = fine_club.name OR v_match.away_team = fine_club.name)
						AND NOT EXISTS (
							SELECT 1
							FROM public.matches AS earlier
							WHERE earlier.tournament_name = origin.tournament_name
								AND (earlier.home_team = fine_club.name OR earlier.away_team = fine_club.name)
								AND earlier.kickoff_at > origin.kickoff_at
								AND earlier.kickoff_at < v_match.kickoff_at
						)
				)
			)
			WHEN 'within_24h' THEN now() > (i.created_at + interval '24 hours')
			ELSE i.due_date < CURRENT_DATE OR v_match.kickoff_at::date >= i.due_date
		END;
	v_has_overdue_fines := v_overdue_fine_count > 0;

	v_suspended := v_suspend_remaining > 0;
	IF NOT v_suspended AND v_enforce_fine_suspension AND v_overdue_fine_count > 0 THEN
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
		'unpaid_fine_count', v_unpaid_fine_count,
		'has_overdue_fines', v_has_overdue_fines,
		'overdue_fine_amount', v_overdue_fine_amount,
		'overdue_fine_count', v_overdue_fine_count
	);
END;
$$;

REVOKE ALL ON FUNCTION public.get_player_suspension_status(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_player_suspension_status(uuid, uuid) TO authenticated, service_role;