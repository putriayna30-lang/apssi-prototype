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
		AND NEW.screening_status IS DISTINCT FROM OLD.screening_status THEN
		IF NOT (
			(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
			OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
		) THEN
			RAISE EXCEPTION 'Only tournament organizers can change screening status'
				USING ERRCODE = '42501';
		END IF;
		IF NEW.player_id IS NOT DISTINCT FROM OLD.player_id
			AND NEW.registration_id IS NOT DISTINCT FROM OLD.registration_id THEN
			RETURN NEW;
		END IF;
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
