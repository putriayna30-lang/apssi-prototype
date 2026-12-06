CREATE TABLE IF NOT EXISTS public.association_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES auth.users(id),
  action_type text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  target_name text NOT NULL,
  notes text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.association_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Association admins and organizers read audit logs" ON public.association_audit_logs;
CREATE POLICY "Association admins and organizers read audit logs"
  ON public.association_audit_logs FOR SELECT TO authenticated
  USING (
    coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR coalesce(public.has_role(auth.uid(), 'organizer'::public.app_role), false)
  );

DROP POLICY IF EXISTS "Association admins insert audit logs" ON public.association_audit_logs;
CREATE POLICY "Association admins insert audit logs"
  ON public.association_audit_logs FOR INSERT TO authenticated
  WITH CHECK (coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false));

CREATE INDEX IF NOT EXISTS association_audit_logs_created_idx
  ON public.association_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS association_audit_logs_action_idx
  ON public.association_audit_logs (action_type, created_at DESC);

CREATE OR REPLACE FUNCTION public.log_association_activity(
  p_action_type text,
  p_target_type text,
  p_target_id text,
  p_target_name text,
  p_notes text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_log_id uuid;
BEGIN
  IF v_actor IS NULL OR NOT coalesce(public.has_role(v_actor, 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Akses hanya untuk admin asosiasi' USING ERRCODE = '42501';
  END IF;

  IF NULLIF(btrim(p_action_type), '') IS NULL
    OR NULLIF(btrim(p_target_type), '') IS NULL
    OR NULLIF(btrim(p_target_id), '') IS NULL
    OR NULLIF(btrim(p_target_name), '') IS NULL THEN
    RAISE EXCEPTION 'Action, target type, target ID, and target name are required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.association_audit_logs (
    actor_user_id, action_type, target_type, target_id, target_name, notes, metadata
  )
  VALUES (
    v_actor, btrim(p_action_type), btrim(p_target_type), btrim(p_target_id),
    btrim(p_target_name), NULLIF(btrim(coalesce(p_notes, '')), ''),
    coalesce(p_metadata, '{}'::jsonb)
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

REVOKE ALL ON TABLE public.association_audit_logs FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.association_audit_logs TO authenticated;
GRANT INSERT ON TABLE public.association_audit_logs TO authenticated;
GRANT ALL ON TABLE public.association_audit_logs TO service_role;

REVOKE ALL ON FUNCTION public.log_association_activity(text, text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_association_activity(text, text, text, text, text, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.fetch_grassroots_talent_summary()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_result jsonb;
BEGIN
  IF v_uid IS NULL OR NOT (
    coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
    OR coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
  ) THEN
    RAISE EXCEPTION 'Akses tidak diizinkan' USING ERRCODE = '42501';
  END IF;

  WITH verified_players AS (
    SELECT p.id, p.full_name, p.category, p.club_id, c.name AS club_name
    FROM public.players p
    JOIN public.clubs c ON c.id = p.club_id
    WHERE c.legal_status = 'verified'
      AND c.verified = true
  ), normalized AS (
    SELECT vp.*, CASE
      WHEN upper(regexp_replace(coalesce(vp.category, ''), '[^0-9]', '', 'g')) IN ('10', '9', '8') THEN 'U-10'
      WHEN upper(regexp_replace(coalesce(vp.category, ''), '[^0-9]', '', 'g')) IN ('12', '11') THEN 'U-12'
      WHEN upper(regexp_replace(coalesce(vp.category, ''), '[^0-9]', '', 'g')) IN ('14', '13') THEN 'U-14'
      WHEN upper(regexp_replace(coalesce(vp.category, ''), '[^0-9]', '', 'g')) IN ('16', '15') THEN 'U-16'
      ELSE NULL
    END AS age_category
    FROM verified_players vp
  ), active_competition AS (
    SELECT DISTINCT ts.player_id
    FROM public.tournament_squad ts
    JOIN public.tournament_registrations tr ON tr.id = ts.registration_id
    JOIN public.tournaments t ON t.id = tr.tournament_id
    WHERE tr.status = 'approved'
      AND t.sanction_status = 'approved'
  ), age_distribution AS (
    SELECT age_category, count(*)::integer AS total_players
    FROM normalized
    WHERE age_category IS NOT NULL
    GROUP BY age_category
  ), top_talent_stats AS (
    SELECT ml.player_id,
      count(*) FILTER (WHERE ml.checked_in_at IS NOT NULL)::integer AS caps,
      coalesce(sum(90) FILTER (WHERE ml.checked_in_at IS NOT NULL), 0)::integer AS minutes_played
    FROM public.match_lineups ml
    JOIN public.matches m ON m.id = ml.match_id
    JOIN public.tournaments t ON t.id = m.tournament_id
    WHERE m.status = 'completed'
      AND t.sanction_status = 'approved'
    GROUP BY ml.player_id
  ), evaluation_stats AS (
    SELECT me.player_id,
      round(avg((coalesce(me.technique_rating, 0)
        + coalesce(me.tactics_rating, 0)
        + coalesce(me.physical_rating, 0)
        + coalesce(me.mental_rating, 0)) / 40.0), 1)::numeric(4, 1) AS average_rating
    FROM public.match_evaluations me
    JOIN public.matches m ON m.id = me.match_id
    JOIN public.tournaments t ON t.id = m.tournament_id
    WHERE t.sanction_status = 'approved'
    GROUP BY me.player_id
  ), top_talents AS (
    SELECT n.full_name AS player_name,
      n.age_category AS category,
      n.club_name AS club_name,
      coalesce(tts.caps, 0) AS caps,
      coalesce(tts.minutes_played, 0) AS minutes_played,
      coalesce(es.average_rating, 0)::numeric(4, 1) AS average_rating
    FROM normalized n
    JOIN top_talent_stats tts ON tts.player_id = n.id
    LEFT JOIN evaluation_stats es ON es.player_id = n.id
    WHERE n.age_category IS NOT NULL
    ORDER BY tts.minutes_played DESC, es.average_rating DESC NULLS LAST, tts.caps DESC
    LIMIT 10
  )
  SELECT jsonb_build_object(
    'age_distribution', coalesce((
      SELECT jsonb_agg(jsonb_build_object('category', age_category, 'total_players', total_players)
        ORDER BY age_category)
      FROM age_distribution
    ), '[]'::jsonb),
    'active_competition_players', (
      SELECT count(*)::integer
      FROM active_competition ac
      JOIN verified_players vp ON vp.id = ac.player_id
    ),
    'top_talents', coalesce((SELECT jsonb_agg(row_to_json(top_talents)) FROM top_talents), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.fetch_grassroots_talent_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fetch_grassroots_talent_summary() TO authenticated, service_role;
