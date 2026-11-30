ALTER TABLE public.invoices
	ADD COLUMN IF NOT EXISTS tournament_id uuid REFERENCES public.tournaments(id) ON DELETE CASCADE,
	ADD COLUMN IF NOT EXISTS match_id uuid REFERENCES public.matches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_invoices_tournament_match
	ON public.invoices (tournament_id, match_id);
CREATE INDEX IF NOT EXISTS idx_invoices_player_category_status
	ON public.invoices (player_id, category, status);

CREATE TABLE IF NOT EXISTS public.tournament_rules (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	tournament_id uuid NOT NULL UNIQUE REFERENCES public.tournaments(id) ON DELETE CASCADE,
	yellow_card_fine numeric NOT NULL DEFAULT 25000 CHECK (yellow_card_fine >= 0),
	red_card_fine numeric NOT NULL DEFAULT 50000 CHECK (red_card_fine >= 0),
	two_yellow_fine numeric NOT NULL DEFAULT 50000 CHECK (two_yellow_fine >= 0),
	enforce_fine_suspension boolean NOT NULL DEFAULT true,
	payment_deadline_type text NOT NULL DEFAULT 'before_next_match'
		CHECK (payment_deadline_type IN ('before_next_match', 'within_24h', 'before_knockout', 'none')),
	bank_name text,
	bank_account_number text,
	bank_account_holder text,
	qris_image_url text,
	contact_whatsapp text,
	half_duration_minutes integer NOT NULL DEFAULT 20 CHECK (half_duration_minutes > 0),
	extra_rules jsonb DEFAULT '{}'::jsonb,
	created_at timestamptz DEFAULT now(),
	updated_at timestamptz DEFAULT now()
);

REVOKE ALL ON TABLE public.tournament_rules FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.tournament_rules TO anon, authenticated;
GRANT ALL ON TABLE public.tournament_rules TO authenticated;
GRANT ALL ON TABLE public.tournament_rules TO service_role;
ALTER TABLE public.tournament_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read tournament rules" ON public.tournament_rules;
CREATE POLICY "Anyone can read tournament rules"
	ON public.tournament_rules FOR SELECT TO anon, authenticated
	USING (true);

DROP POLICY IF EXISTS "Organizers insert tournament rules" ON public.tournament_rules;
CREATE POLICY "Organizers insert tournament rules"
	ON public.tournament_rules FOR INSERT TO authenticated
	WITH CHECK (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	);

DROP POLICY IF EXISTS "Organizers update tournament rules" ON public.tournament_rules;
CREATE POLICY "Organizers update tournament rules"
	ON public.tournament_rules FOR UPDATE TO authenticated
	USING (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	)
	WITH CHECK (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	);

DROP POLICY IF EXISTS "Organizers delete tournament rules" ON public.tournament_rules;
CREATE POLICY "Organizers delete tournament rules"
	ON public.tournament_rules FOR DELETE TO authenticated
	USING (
		public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
		OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
	);

CREATE OR REPLACE FUNCTION public.generate_card_fine_invoice()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_match public.matches%ROWTYPE;
	v_tournament public.tournaments%ROWTYPE;
	v_rules public.tournament_rules%ROWTYPE;
	v_fine_amount numeric;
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
		CURRENT_DATE + 1,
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

DROP TRIGGER IF EXISTS match_events_generate_card_fine_invoice ON public.match_events;
CREATE TRIGGER match_events_generate_card_fine_invoice
AFTER INSERT ON public.match_events
FOR EACH ROW EXECUTE FUNCTION public.generate_card_fine_invoice();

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

	IF v_uid IS NULL OR NOT (
		coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
		OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
		OR v_match.referee_id = v_uid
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