-- Backfill club ownership before enforcing tenant boundaries.
INSERT INTO public.clubs (name)
SELECT DISTINCT p.team
FROM public.players AS p
WHERE p.team IS NOT NULL
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.clubs (name)
SELECT DISTINCT s.team
FROM public.training_sessions AS s
WHERE s.team IS NOT NULL
ON CONFLICT (name) DO NOTHING;

UPDATE public.players AS p
SET club_id = c.id
FROM public.clubs AS c
WHERE p.club_id IS NULL AND c.name = p.team;

UPDATE public.training_sessions AS s
SET club_id = c.id
FROM public.clubs AS c
WHERE s.club_id IS NULL AND c.name = s.team;

ALTER TABLE public.players ALTER COLUMN club_id SET NOT NULL;
ALTER TABLE public.training_sessions ALTER COLUMN club_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS players_club_id_idx ON public.players (club_id);
CREATE INDEX IF NOT EXISTS training_sessions_club_id_idx ON public.training_sessions (club_id);

CREATE TABLE IF NOT EXISTS public.club_members (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	club_id uuid NOT NULL REFERENCES public.clubs (id) ON DELETE CASCADE,
	user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
	role text NOT NULL CHECK (role IN ('admin', 'coach', 'staff')),
	created_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (club_id, user_id)
);

CREATE INDEX IF NOT EXISTS club_members_user_id_idx
	ON public.club_members (user_id, club_id);

REVOKE ALL ON TABLE public.club_members FROM anon, authenticated;
GRANT SELECT ON TABLE public.club_members TO authenticated;
GRANT ALL ON TABLE public.club_members TO service_role;
ALTER TABLE public.club_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Club members read own memberships" ON public.club_members;
CREATE POLICY "Club members read own memberships"
	ON public.club_members FOR SELECT TO authenticated
	USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.is_club_member(
	p_club_id uuid,
	p_role text DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
	SELECT EXISTS (
		SELECT 1
		FROM public.club_members AS cm
		WHERE cm.club_id = p_club_id
			AND cm.user_id = (SELECT auth.uid())
			AND (p_role IS NULL OR cm.role = p_role)
	);
$$;
REVOKE ALL ON FUNCTION public.is_club_member(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_club_member(uuid, text) TO authenticated, service_role;

-- Club members may read their club's players; only administrators and coaches may edit roster fields.
REVOKE ALL ON TABLE public.players FROM anon, authenticated;
GRANT SELECT ON TABLE public.players TO authenticated;
GRANT UPDATE (full_name, category, birth_year, position) ON TABLE public.players TO authenticated;
GRANT ALL ON TABLE public.players TO service_role;

DROP POLICY IF EXISTS "Coaches read players" ON public.players;
DROP POLICY IF EXISTS "Club members read players" ON public.players;
CREATE POLICY "Club members read players"
	ON public.players FOR SELECT TO authenticated
	USING ((SELECT public.is_club_member(club_id)));

DROP POLICY IF EXISTS "Club staff update players" ON public.players;
CREATE POLICY "Club staff update players"
	ON public.players FOR UPDATE TO authenticated
	USING (
		(SELECT public.is_club_member(club_id, 'admin'))
		OR (SELECT public.is_club_member(club_id, 'coach'))
	)
	WITH CHECK (
		(SELECT public.is_club_member(club_id, 'admin'))
		OR (SELECT public.is_club_member(club_id, 'coach'))
	);

-- Keep session reads tenant-scoped and permit only club admins/coaches to manage sessions.
REVOKE ALL ON TABLE public.training_sessions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.training_sessions TO authenticated;

DROP POLICY IF EXISTS "Coaches read training sessions" ON public.training_sessions;
DROP POLICY IF EXISTS "Club members read training sessions" ON public.training_sessions;
CREATE POLICY "Club members read training sessions"
	ON public.training_sessions FOR SELECT TO authenticated
	USING ((SELECT public.is_club_member(club_id)));

DROP POLICY IF EXISTS "Club staff insert training sessions" ON public.training_sessions;
CREATE POLICY "Club staff insert training sessions"
	ON public.training_sessions FOR INSERT TO authenticated
	WITH CHECK (
		(SELECT public.is_club_member(club_id, 'admin'))
		OR (SELECT public.is_club_member(club_id, 'coach'))
	);

DROP POLICY IF EXISTS "Club staff update training sessions" ON public.training_sessions;
CREATE POLICY "Club staff update training sessions"
	ON public.training_sessions FOR UPDATE TO authenticated
	USING (
		(SELECT public.is_club_member(club_id, 'admin'))
		OR (SELECT public.is_club_member(club_id, 'coach'))
	)
	WITH CHECK (
		(SELECT public.is_club_member(club_id, 'admin'))
		OR (SELECT public.is_club_member(club_id, 'coach'))
	);

DROP POLICY IF EXISTS "Club staff delete training sessions" ON public.training_sessions;
CREATE POLICY "Club staff delete training sessions"
	ON public.training_sessions FOR DELETE TO authenticated
	USING (
		(SELECT public.is_club_member(club_id, 'admin'))
		OR (SELECT public.is_club_member(club_id, 'coach'))
	);

-- Remove global coach access from attendance and player-linked records.
DROP POLICY IF EXISTS "Coaches read training attendance" ON public.training_attendance;
DROP POLICY IF EXISTS "Club members read training attendance" ON public.training_attendance;
REVOKE ALL ON TABLE public.training_attendance FROM anon, authenticated;
GRANT SELECT ON TABLE public.training_attendance TO authenticated;
GRANT ALL ON TABLE public.training_attendance TO service_role;
CREATE POLICY "Club members read training attendance"
	ON public.training_attendance FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1
			FROM public.players AS p
			JOIN public.training_sessions AS s ON s.id = training_attendance.session_id
			WHERE p.id = training_attendance.player_id
				AND p.club_id = s.club_id
				AND (SELECT public.is_club_member(s.club_id))
		)
	);

DROP POLICY IF EXISTS "Coaches read assessments" ON public.player_assessments;
DROP POLICY IF EXISTS "Coaches add own assessments" ON public.player_assessments;
DROP POLICY IF EXISTS "Club members read assessments" ON public.player_assessments;
DROP POLICY IF EXISTS "Club coaches add assessments" ON public.player_assessments;
REVOKE ALL ON TABLE public.player_assessments FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.player_assessments TO authenticated;
GRANT ALL ON TABLE public.player_assessments TO service_role;
CREATE POLICY "Club members read assessments"
	ON public.player_assessments FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1 FROM public.players AS p
			WHERE p.id = player_assessments.player_id
				AND (SELECT public.is_club_member(p.club_id))
		)
	);
CREATE POLICY "Club coaches add assessments"
	ON public.player_assessments FOR INSERT TO authenticated
	WITH CHECK (
		coach_id = (SELECT auth.uid())
		AND EXISTS (
			SELECT 1 FROM public.players AS p
			WHERE p.id = player_assessments.player_id
				AND (
					(SELECT public.is_club_member(p.club_id, 'coach'))
					OR (SELECT public.is_club_member(p.club_id, 'admin'))
				)
		)
	);

DROP POLICY IF EXISTS "Coaches read development plans" ON public.development_plans;
DROP POLICY IF EXISTS "Coaches add own development plans" ON public.development_plans;
DROP POLICY IF EXISTS "Club members read development plans" ON public.development_plans;
DROP POLICY IF EXISTS "Club coaches add development plans" ON public.development_plans;
REVOKE ALL ON TABLE public.development_plans FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.development_plans TO authenticated;
GRANT ALL ON TABLE public.development_plans TO service_role;
CREATE POLICY "Club members read development plans"
	ON public.development_plans FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1 FROM public.players AS p
			WHERE p.id = development_plans.player_id
				AND (SELECT public.is_club_member(p.club_id))
		)
	);
CREATE POLICY "Club coaches add development plans"
	ON public.development_plans FOR INSERT TO authenticated
	WITH CHECK (
		created_by = (SELECT auth.uid())
		AND EXISTS (
			SELECT 1 FROM public.players AS p
			WHERE p.id = development_plans.player_id
				AND (
					(SELECT public.is_club_member(p.club_id, 'coach'))
					OR (SELECT public.is_club_member(p.club_id, 'admin'))
				)
		)
	);

CREATE TABLE IF NOT EXISTS public.player_consents (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	player_id uuid NOT NULL REFERENCES public.players (id) ON DELETE CASCADE,
	parent_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
	scouting_allowed boolean NOT NULL DEFAULT false,
	media_allowed boolean NOT NULL DEFAULT true,
	medical_share_allowed boolean NOT NULL DEFAULT true,
	updated_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (player_id)
);

CREATE INDEX IF NOT EXISTS player_consents_parent_id_idx
	ON public.player_consents (parent_id);

REVOKE ALL ON TABLE public.player_consents FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.player_consents TO authenticated;
GRANT ALL ON TABLE public.player_consents TO service_role;
ALTER TABLE public.player_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Linked parents read player consents" ON public.player_consents;
CREATE POLICY "Linked parents read player consents"
	ON public.player_consents FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = player_consents.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	);

DROP POLICY IF EXISTS "Linked parents create player consents" ON public.player_consents;
CREATE POLICY "Linked parents create player consents"
	ON public.player_consents FOR INSERT TO authenticated
	WITH CHECK (
		parent_id = (SELECT auth.uid())
		AND EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = player_consents.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	);

DROP POLICY IF EXISTS "Linked parents update player consents" ON public.player_consents;
CREATE POLICY "Linked parents update player consents"
	ON public.player_consents FOR UPDATE TO authenticated
	USING (
		EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = player_consents.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	)
	WITH CHECK (
		parent_id = (SELECT auth.uid())
		AND EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = player_consents.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	);

CREATE TABLE IF NOT EXISTS public.player_consent_audit (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	player_id uuid NOT NULL REFERENCES public.players (id) ON DELETE CASCADE,
	actor_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
	action text NOT NULL CHECK (action IN ('consent.updated', 'player.profile_viewed')),
	details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS player_consent_audit_player_created_idx
	ON public.player_consent_audit (player_id, created_at DESC);

REVOKE ALL ON TABLE public.player_consent_audit FROM anon, authenticated;
GRANT SELECT ON TABLE public.player_consent_audit TO authenticated;
GRANT ALL ON TABLE public.player_consent_audit TO service_role;
ALTER TABLE public.player_consent_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Linked parents read consent audit" ON public.player_consent_audit;
CREATE POLICY "Linked parents read consent audit"
	ON public.player_consent_audit FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = player_consent_audit.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation = 'parent'
		)
	);

CREATE OR REPLACE FUNCTION public.log_consent_audit(
	p_player_id uuid,
	p_action text,
	p_details jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_actor_id uuid := (SELECT auth.uid());
	v_club_id uuid;
	v_actor_name text;
	v_details jsonb := COALESCE(p_details, '{}'::jsonb);
BEGIN
	IF v_actor_id IS NULL THEN
		RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
	END IF;
	IF jsonb_typeof(v_details) <> 'object' OR octet_length(v_details::text) > 4096 THEN
		RAISE EXCEPTION 'Invalid audit details' USING ERRCODE = '22023';
	END IF;

	SELECT p.club_id INTO v_club_id
	FROM public.players AS p
	WHERE p.id = p_player_id;
	IF NOT FOUND THEN
		RAISE EXCEPTION 'Player not found' USING ERRCODE = 'P0002';
	END IF;

	IF p_action = 'consent.updated' THEN
		IF pg_trigger_depth() = 0 THEN
			RAISE EXCEPTION 'Consent changes are audited by the database trigger' USING ERRCODE = '42501';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = p_player_id
				AND pl.user_id = v_actor_id
				AND pl.relation = 'parent'
		) THEN
			RAISE EXCEPTION 'Not authorized to log consent changes' USING ERRCODE = '42501';
		END IF;
	ELSIF p_action = 'player.profile_viewed' THEN
		IF NOT (
			public.has_role(v_actor_id, 'organizer'::public.app_role)
			OR public.is_club_member(v_club_id)
		) THEN
			RAISE EXCEPTION 'Not authorized to log player access' USING ERRCODE = '42501';
		END IF;
	ELSE
		RAISE EXCEPTION 'Unsupported audit action' USING ERRCODE = '22023';
	END IF;

	SELECT NULLIF(btrim(pr.display_name), '') INTO v_actor_name
	FROM public.profiles AS pr
	WHERE pr.id = v_actor_id;

	v_details := v_details || jsonb_build_object(
		'actor_name', COALESCE(v_actor_name, 'Akun ' || left(v_actor_id::text, 8))
	);

	INSERT INTO public.player_consent_audit (player_id, actor_id, action, details)
	VALUES (p_player_id, v_actor_id, p_action, v_details);
END;
$$;
REVOKE ALL ON FUNCTION public.log_consent_audit(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_consent_audit(uuid, text, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.audit_player_consent_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	IF TG_OP = 'UPDATE'
		AND OLD.scouting_allowed IS NOT DISTINCT FROM NEW.scouting_allowed
		AND OLD.media_allowed IS NOT DISTINCT FROM NEW.media_allowed
		AND OLD.medical_share_allowed IS NOT DISTINCT FROM NEW.medical_share_allowed THEN
		RETURN NEW;
	END IF;

	PERFORM public.log_consent_audit(
		NEW.player_id,
		'consent.updated',
		jsonb_build_object(
			'scouting_allowed', NEW.scouting_allowed,
			'media_allowed', NEW.media_allowed,
			'medical_share_allowed', NEW.medical_share_allowed
		)
	);
	RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.audit_player_consent_changes() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS player_consents_audit_changes ON public.player_consents;
CREATE TRIGGER player_consents_audit_changes
	AFTER INSERT OR UPDATE ON public.player_consents
	FOR EACH ROW EXECUTE FUNCTION public.audit_player_consent_changes();

-- The old overload allowed globally authorized coaches to choose any team name.
DROP FUNCTION IF EXISTS public.register_player(text, text, text, integer, text);

CREATE OR REPLACE FUNCTION public.register_player(
	_club_id uuid,
	_full_name text,
	_category text,
	_birth_year integer,
	_position text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := (SELECT auth.uid());
	v_name text := btrim(COALESCE(_full_name, ''));
	v_team text;
	v_cat text := upper(btrim(COALESCE(_category, '')));
	v_pos text := upper(btrim(COALESCE(_position, '')));
	v_fid text;
	v_id uuid;
BEGIN
	IF v_uid IS NULL OR _club_id IS NULL OR NOT (
		public.is_club_member(_club_id, 'admin')
		OR public.is_club_member(_club_id, 'coach')
	) THEN
		RETURN jsonb_build_object('status', 'forbidden');
	END IF;

	SELECT c.name INTO v_team
	FROM public.clubs AS c
	WHERE c.id = _club_id;

	  IF char_length(v_name) < 2 OR char_length(v_name) > 80
		  OR char_length(v_team) < 2 OR char_length(v_team) > 80
		 OR v_cat !~ '^U[0-9]{1,2}$'
		 OR _birth_year IS NULL OR _birth_year < 2005 OR _birth_year > 2024
		 OR char_length(v_pos) > 10 THEN
		RETURN jsonb_build_object('status', 'invalid');
	END IF;

	v_fid := 'IDN-FB-' || _birth_year::text || '-' ||
		lpad(nextval('public.player_football_seq')::text, 6, '0');

	INSERT INTO public.players (
		football_id, full_name, team, category, birth_year, position, club_id
	)
	VALUES (v_fid, v_name, v_team, v_cat, _birth_year, v_pos, _club_id)
	RETURNING id INTO v_id;

	RETURN jsonb_build_object('status', 'ok', 'id', v_id, 'football_id', v_fid);
END;
$$;
REVOKE ALL ON FUNCTION public.register_player(uuid, text, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_player(uuid, text, text, integer, text) TO authenticated, service_role;
