CREATE OR REPLACE FUNCTION public.can_record_match_event(
	p_match_id uuid,
	p_team_id uuid,
	p_event_type text,
	p_player_id uuid,
	p_assisted_by_player_id uuid,
	p_sub_in_player_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_user_id uuid := auth.uid();
BEGIN
	IF v_user_id IS NULL OR NOT EXISTS (
		SELECT 1 FROM public.matches AS m
		WHERE m.id = p_match_id
			AND m.status <> 'completed'
			AND (
				m.referee_id = v_user_id
				OR public.has_role(v_user_id, 'organizer'::public.app_role)
				OR public.has_role(v_user_id, 'admin'::public.app_role)
			)
	) THEN
		RETURN false;
	END IF;

	IF p_event_type = 'own_goal' THEN
		IF p_player_id IS NOT NULL THEN
			RETURN false;
		END IF;
	ELSIF p_player_id IS NULL OR NOT EXISTS (
		SELECT 1
		FROM public.tournament_registrations AS tr
		JOIN public.match_lineups AS ml ON ml.registration_id = tr.id
		WHERE tr.club_id = p_team_id
			AND ml.match_id = p_match_id
			AND ml.player_id = p_player_id
			AND ml.checked_in_at IS NOT NULL
			AND (p_event_type <> 'substitution' OR ml.lineup_type = 'starter')
	) THEN
		RETURN false;
	END IF;

	IF p_assisted_by_player_id IS NOT NULL AND NOT EXISTS (
		SELECT 1
		FROM public.tournament_registrations AS tr
		JOIN public.match_lineups AS ml ON ml.registration_id = tr.id
		WHERE tr.club_id = p_team_id
			AND ml.match_id = p_match_id
			AND ml.player_id = p_assisted_by_player_id
			AND ml.checked_in_at IS NOT NULL
	) THEN
		RETURN false;
	END IF;

	IF p_sub_in_player_id IS NOT NULL AND NOT EXISTS (
		SELECT 1
		FROM public.tournament_registrations AS tr
		JOIN public.match_lineups AS ml ON ml.registration_id = tr.id
		WHERE tr.club_id = p_team_id
			AND ml.match_id = p_match_id
			AND ml.player_id = p_sub_in_player_id
			AND ml.lineup_type = 'substitute'
			AND ml.checked_in_at IS NOT NULL
	) THEN
		RETURN false;
	END IF;

	RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.can_record_match_event(uuid, uuid, text, uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_record_match_event(uuid, uuid, text, uuid, uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "Assigned referee or organizer insert match events" ON public.match_events;
CREATE POLICY "Assigned referee or organizer insert match events"
	ON public.match_events FOR INSERT TO authenticated
	WITH CHECK (
		public.can_record_match_event(
			match_id,
			team_id,
			event_type,
			player_id,
			assisted_by_player_id,
			sub_in_player_id
		)
	);
