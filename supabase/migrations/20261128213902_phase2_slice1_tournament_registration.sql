CREATE TABLE public.tournaments (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	name text NOT NULL,
	slug text NOT NULL UNIQUE,
	description text,
	start_date date NOT NULL,
	end_date date NOT NULL,
	status text NOT NULL DEFAULT 'draft'
		CHECK (status IN ('draft', 'open_registration', 'ongoing', 'completed')),
	created_at timestamptz NOT NULL DEFAULT now(),
	CHECK (end_date >= start_date)
);

CREATE TABLE public.tournament_categories (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	tournament_id uuid NOT NULL REFERENCES public.tournaments (id) ON DELETE CASCADE,
	code text NOT NULL,
	max_birth_year integer NOT NULL,
	min_birth_year integer NOT NULL,
	max_squad_size integer NOT NULL DEFAULT 18 CHECK (max_squad_size BETWEEN 1 AND 100),
	CHECK (min_birth_year <= max_birth_year),
	UNIQUE (tournament_id, code),
	UNIQUE (id, tournament_id)
);

CREATE TABLE public.tournament_registrations (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	tournament_id uuid NOT NULL REFERENCES public.tournaments (id) ON DELETE CASCADE,
	category_id uuid NOT NULL,
	club_id uuid NOT NULL REFERENCES public.clubs (id) ON DELETE RESTRICT,
	status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
	registered_by uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
	created_at timestamptz NOT NULL DEFAULT now(),
	FOREIGN KEY (category_id, tournament_id)
		REFERENCES public.tournament_categories (id, tournament_id) ON DELETE CASCADE,
	UNIQUE (tournament_id, category_id, club_id)
);

CREATE TABLE public.tournament_squad (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	registration_id uuid NOT NULL REFERENCES public.tournament_registrations (id) ON DELETE CASCADE,
	player_id uuid NOT NULL REFERENCES public.players (id) ON DELETE RESTRICT,
	jersey_number integer CHECK (jersey_number BETWEEN 1 AND 99),
	screening_status text NOT NULL DEFAULT 'eligible'
		CHECK (screening_status IN ('eligible', 'overage', 'unverified')),
	UNIQUE (registration_id, player_id),
	UNIQUE (registration_id, jersey_number)
);

CREATE INDEX tournament_categories_tournament_idx
	ON public.tournament_categories (tournament_id);
CREATE INDEX tournament_registrations_club_status_idx
	ON public.tournament_registrations (club_id, status, created_at DESC);
CREATE INDEX tournament_squad_registration_idx
	ON public.tournament_squad (registration_id, screening_status);

REVOKE ALL ON TABLE public.tournaments, public.tournament_categories FROM anon, authenticated;
GRANT SELECT ON TABLE public.tournaments, public.tournament_categories TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.tournaments, public.tournament_categories TO authenticated;
GRANT ALL ON TABLE public.tournaments, public.tournament_categories TO service_role;

ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read tournaments"
	ON public.tournaments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Organizers manage tournaments"
	ON public.tournaments FOR INSERT TO authenticated
	WITH CHECK (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	);
CREATE POLICY "Organizers update tournaments"
	ON public.tournaments FOR UPDATE TO authenticated
	USING (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	)
	WITH CHECK (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	);

CREATE POLICY "Anyone can read tournament categories"
	ON public.tournament_categories FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Organizers manage tournament categories"
	ON public.tournament_categories FOR INSERT TO authenticated
	WITH CHECK (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	);
CREATE POLICY "Organizers update tournament categories"
	ON public.tournament_categories FOR UPDATE TO authenticated
	USING (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	)
	WITH CHECK (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	);

REVOKE ALL ON TABLE public.tournament_registrations FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE (status) ON TABLE public.tournament_registrations TO authenticated;
GRANT ALL ON TABLE public.tournament_registrations TO service_role;
ALTER TABLE public.tournament_registrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Organizers and registered clubs read registrations"
	ON public.tournament_registrations FOR SELECT TO authenticated
	USING (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
		OR (SELECT public.is_club_member(club_id))
	);
CREATE POLICY "Club coaches register their club"
	ON public.tournament_registrations FOR INSERT TO authenticated
	WITH CHECK (
		registered_by = (SELECT auth.uid())
		AND (
			(SELECT public.is_club_member(club_id, 'admin'))
			OR (SELECT public.is_club_member(club_id, 'coach'))
		)
		AND EXISTS (
			SELECT 1 FROM public.tournaments AS t
			WHERE t.id = tournament_id AND t.status = 'open_registration'
		)
		AND EXISTS (
			SELECT 1 FROM public.tournament_categories AS tc
			WHERE tc.id = category_id AND tc.tournament_id = tournament_id
		)
	);
CREATE POLICY "Organizers approve registrations"
	ON public.tournament_registrations FOR UPDATE TO authenticated
	USING (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	)
	WITH CHECK (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	);

REVOKE ALL ON TABLE public.tournament_squad FROM anon, authenticated;
GRANT SELECT, INSERT (registration_id, player_id, jersey_number),
	UPDATE (jersey_number, screening_status), DELETE
	ON TABLE public.tournament_squad TO authenticated;
GRANT ALL ON TABLE public.tournament_squad TO service_role;
ALTER TABLE public.tournament_squad ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Organizers and registered clubs read squads"
	ON public.tournament_squad FOR SELECT TO authenticated
	USING (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
		OR EXISTS (
			SELECT 1 FROM public.tournament_registrations AS tr
			WHERE tr.id = registration_id
				AND (SELECT public.is_club_member(tr.club_id))
		)
	);
CREATE POLICY "Club coaches manage pending squads"
	ON public.tournament_squad FOR INSERT TO authenticated
	WITH CHECK (
		EXISTS (
			SELECT 1 FROM public.tournament_registrations AS tr
			JOIN public.players AS p ON p.id = tournament_squad.player_id
			WHERE tr.id = registration_id
				AND tr.status = 'pending'
				AND p.club_id = tr.club_id
				AND (
					(SELECT public.is_club_member(tr.club_id, 'admin'))
					OR (SELECT public.is_club_member(tr.club_id, 'coach'))
				)
		)
	);
CREATE POLICY "Club coaches and organizers update squads"
	ON public.tournament_squad FOR UPDATE TO authenticated
	USING (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
		OR EXISTS (
			SELECT 1 FROM public.tournament_registrations AS tr
			WHERE tr.id = registration_id AND tr.status = 'pending'
				AND (
					(SELECT public.is_club_member(tr.club_id, 'admin'))
					OR (SELECT public.is_club_member(tr.club_id, 'coach'))
				)
		)
	)
	WITH CHECK (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
		OR EXISTS (
			SELECT 1 FROM public.tournament_registrations AS tr
			WHERE tr.id = registration_id AND tr.status = 'pending'
				AND (
					(SELECT public.is_club_member(tr.club_id, 'admin'))
					OR (SELECT public.is_club_member(tr.club_id, 'coach'))
				)
		)
	);
CREATE POLICY "Club coaches delete pending squads"
	ON public.tournament_squad FOR DELETE TO authenticated
	USING (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
		OR EXISTS (
			SELECT 1 FROM public.tournament_registrations AS tr
			WHERE tr.id = registration_id AND tr.status = 'pending'
				AND (
					(SELECT public.is_club_member(tr.club_id, 'admin'))
					OR (SELECT public.is_club_member(tr.club_id, 'coach'))
				)
		)
	);

CREATE OR REPLACE FUNCTION public.set_tournament_squad_screening_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
	v_birth_year integer;
	v_verified boolean;
	v_min_birth_year integer;
	v_max_birth_year integer;
BEGIN
	IF TG_OP = 'UPDATE'
		AND NEW.screening_status IS DISTINCT FROM OLD.screening_status
		AND NOT (
			(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
			OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
		) THEN
		RAISE EXCEPTION 'Only tournament organizers can change screening status'
			USING ERRCODE = '42501';
	END IF;

	SELECT p.birth_year, c.verified, tc.min_birth_year, tc.max_birth_year
	INTO v_birth_year, v_verified, v_min_birth_year, v_max_birth_year
	FROM public.tournament_registrations AS tr
	JOIN public.tournament_categories AS tc ON tc.id = tr.category_id
	JOIN public.players AS p ON p.id = NEW.player_id AND p.club_id = tr.club_id
	JOIN public.clubs AS c ON c.id = tr.club_id
	WHERE tr.id = NEW.registration_id;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Player must belong to the registration club'
			USING ERRCODE = '23514';
	END IF;

	IF NOT v_verified OR v_birth_year IS NULL OR v_birth_year > v_max_birth_year THEN
		NEW.screening_status := 'unverified';
	ELSIF v_birth_year < v_min_birth_year THEN
		NEW.screening_status := 'overage';
	ELSIF TG_OP = 'INSERT' OR NEW.player_id IS DISTINCT FROM OLD.player_id
		OR NEW.registration_id IS DISTINCT FROM OLD.registration_id THEN
		NEW.screening_status := 'eligible';
	END IF;
	RETURN NEW;
END;
$$;

CREATE TRIGGER tournament_squad_screening_status
	BEFORE INSERT OR UPDATE OF registration_id, player_id, screening_status
	ON public.tournament_squad
	FOR EACH ROW EXECUTE FUNCTION public.set_tournament_squad_screening_status();
REVOKE ALL ON FUNCTION public.set_tournament_squad_screening_status() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.register_tournament_squad(
	_tournament_id uuid,
	_category_id uuid,
	_club_id uuid,
	_player_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := (SELECT auth.uid());
	v_registration_id uuid;
	v_status text;
	v_max_squad_size integer;
	v_player_count integer := COALESCE(cardinality(_player_ids), 0);
BEGIN
	IF v_uid IS NULL OR NOT (
		(SELECT public.is_club_member(_club_id, 'admin'))
		OR (SELECT public.is_club_member(_club_id, 'coach'))
	) THEN
		RETURN jsonb_build_object('status', 'forbidden');
	END IF;

	SELECT status INTO v_status
	FROM public.tournaments
	WHERE id = _tournament_id
	FOR SHARE;
	IF NOT FOUND OR v_status <> 'open_registration' THEN
		RETURN jsonb_build_object('status', 'registration_closed');
	END IF;

	SELECT max_squad_size INTO v_max_squad_size
	FROM public.tournament_categories
	WHERE id = _category_id AND tournament_id = _tournament_id;
	IF NOT FOUND THEN
		RETURN jsonb_build_object('status', 'invalid_category');
	END IF;
	IF v_player_count = 0 OR v_player_count > v_max_squad_size THEN
		RETURN jsonb_build_object('status', 'invalid_squad_size', 'max_squad_size', v_max_squad_size);
	END IF;
	IF (SELECT count(DISTINCT player_id) FROM unnest(_player_ids) AS player_id) <> v_player_count THEN
		RETURN jsonb_build_object('status', 'duplicate_player');
	END IF;
	IF EXISTS (
		SELECT 1
		FROM unnest(_player_ids) AS requested(player_id)
		LEFT JOIN public.players AS p ON p.id = requested.player_id AND p.club_id = _club_id
		WHERE p.id IS NULL
	) THEN
		RETURN jsonb_build_object('status', 'invalid_roster');
	END IF;

	INSERT INTO public.tournament_registrations (
		tournament_id, category_id, club_id, registered_by
	)
	VALUES (_tournament_id, _category_id, _club_id, v_uid)
	RETURNING id INTO v_registration_id;

	INSERT INTO public.tournament_squad (registration_id, player_id)
	SELECT v_registration_id, requested.player_id
	FROM unnest(_player_ids) AS requested(player_id);

	RETURN jsonb_build_object('status', 'ok', 'registration_id', v_registration_id);
EXCEPTION
	WHEN unique_violation THEN
		RETURN jsonb_build_object('status', 'already_registered');
END;
$$;
REVOKE ALL ON FUNCTION public.register_tournament_squad(uuid, uuid, uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_tournament_squad(uuid, uuid, uuid, uuid[]) TO authenticated, service_role;
