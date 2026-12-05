-- Coaching Knowledge Hub / Filanesia MOD-03
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('coaching-diagrams', 'coaching-diagrams', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'])
ON CONFLICT (id) DO UPDATE
SET public = true, file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];

DROP POLICY IF EXISTS "Public can view coaching diagrams" ON storage.objects;
CREATE POLICY "Public can view coaching diagrams"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'coaching-diagrams');

DROP POLICY IF EXISTS "Authenticated coaches upload coaching diagrams" ON storage.objects;
CREATE POLICY "Authenticated coaches upload coaching diagrams"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'coaching-diagrams'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE TABLE IF NOT EXISTS public.coaching_drills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  age_category text NOT NULL CHECK (age_category IN ('U6-U9', 'U10-U13', 'U14-U17', 'U18+')),
  filanesia_moment text NOT NULL CHECK (filanesia_moment IN ('attacking', 'defending', 'transition_to_defend', 'transition_to_attack', 'general')),
  topic text NOT NULL,
  phase_type text NOT NULL CHECK (phase_type IN ('warmup', 'main_1', 'main_2', 'cooldown')),
  duration_minutes integer NOT NULL DEFAULT 15 CHECK (duration_minutes > 0 AND duration_minutes <= 120),
  player_count_min integer NOT NULL DEFAULT 4,
  player_count_max integer NOT NULL DEFAULT 18,
  equipment text[] NOT NULL DEFAULT ARRAY[]::text[],
  coaching_points text[] NOT NULL DEFAULT ARRAY[]::text[],
  diagram_url text,
  video_url text,
  is_official_apssi boolean NOT NULL DEFAULT false,
  is_public boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coaching_drills_topic ON public.coaching_drills(topic);
CREATE INDEX IF NOT EXISTS idx_coaching_drills_moment ON public.coaching_drills(filanesia_moment);
CREATE INDEX IF NOT EXISTS idx_coaching_drills_age ON public.coaching_drills(age_category);

ALTER TABLE public.coaching_drills ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public reads public drills" ON public.coaching_drills;
CREATE POLICY "Public reads public drills" ON public.coaching_drills FOR SELECT TO authenticated
USING (is_public = true OR author_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Coaches insert drills" ON public.coaching_drills;
CREATE POLICY "Coaches insert drills" ON public.coaching_drills FOR INSERT TO authenticated
WITH CHECK (author_user_id = (SELECT auth.uid()) AND ((SELECT public.is_coach((SELECT auth.uid()))) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))));

DROP POLICY IF EXISTS "Author updates drills" ON public.coaching_drills;
CREATE POLICY "Author updates drills" ON public.coaching_drills FOR UPDATE TO authenticated
USING (author_user_id = (SELECT auth.uid())) WITH CHECK (author_user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.coaching_session_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  club_id uuid REFERENCES public.clubs(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  training_objective text NOT NULL,
  age_group text NOT NULL CHECK (age_group IN ('U6-U9', 'U10-U13', 'U14-U17', 'U18+')),
  filanesia_moment text NOT NULL CHECK (filanesia_moment IN ('attacking', 'defending', 'transition_to_defend', 'transition_to_attack', 'general')),
  category text NOT NULL DEFAULT 'Filanesia Grassroots',
  player_count integer NOT NULL DEFAULT 14,
  total_duration_minutes integer NOT NULL DEFAULT 90,
  equipment text[] NOT NULL DEFAULT ARRAY['Bola', 'Rompi', 'Cone', 'Gawang Mini']::text[],
  phases jsonb NOT NULL DEFAULT '[]'::jsonb,
  coaching_points text[] NOT NULL DEFAULT ARRAY[]::text[],
  diagram_url text,
  video_url text,
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'club', 'public')),
  publication_status text NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published')),
  clone_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_session_plans_author ON public.coaching_session_plans(author_user_id);
CREATE INDEX IF NOT EXISTS idx_session_plans_visibility ON public.coaching_session_plans(visibility, publication_status);
ALTER TABLE public.coaching_session_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Session plans read policy" ON public.coaching_session_plans;
CREATE POLICY "Session plans read policy" ON public.coaching_session_plans FOR SELECT TO authenticated
USING (
  author_user_id = (SELECT auth.uid())
  OR (visibility = 'public' AND publication_status = 'published')
  OR (visibility = 'club' AND club_id IS NOT NULL AND ((SELECT public.is_club_member(club_id, 'coach')) OR (SELECT public.is_club_member(club_id, 'admin'))))
);

DROP POLICY IF EXISTS "Coaches insert session plans" ON public.coaching_session_plans;
CREATE POLICY "Coaches insert session plans" ON public.coaching_session_plans FOR INSERT TO authenticated
WITH CHECK (author_user_id = (SELECT auth.uid()) AND ((SELECT public.is_coach((SELECT auth.uid()))) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))));

DROP POLICY IF EXISTS "Author updates session plans" ON public.coaching_session_plans;
CREATE POLICY "Author updates session plans" ON public.coaching_session_plans FOR UPDATE TO authenticated
USING (author_user_id = (SELECT auth.uid())) WITH CHECK (author_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Author deletes session plans" ON public.coaching_session_plans;
CREATE POLICY "Author deletes session plans" ON public.coaching_session_plans FOR DELETE TO authenticated
USING (author_user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.coaching_bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_type text NOT NULL CHECK (item_type IN ('session_plan', 'drill')),
  item_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, item_type, item_id)
);
ALTER TABLE public.coaching_bookmarks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own bookmarks" ON public.coaching_bookmarks;
CREATE POLICY "Users manage own bookmarks" ON public.coaching_bookmarks FOR ALL TO authenticated
USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.coaching_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.coaching_session_plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  comment text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.coaching_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Read comments on viewable plans" ON public.coaching_comments;
CREATE POLICY "Read comments on viewable plans" ON public.coaching_comments FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.coaching_session_plans p WHERE p.id = coaching_comments.plan_id));

DROP POLICY IF EXISTS "Coaches add comments" ON public.coaching_comments;
CREATE POLICY "Coaches add comments" ON public.coaching_comments FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()) AND ((SELECT public.is_coach((SELECT auth.uid()))) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))));

ALTER TABLE public.training_sessions
  ADD COLUMN IF NOT EXISTS session_plan_id uuid REFERENCES public.coaching_session_plans(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_training_sessions_plan_id ON public.training_sessions(session_plan_id);

CREATE OR REPLACE FUNCTION public.clone_session_plan(_source_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_src public.coaching_session_plans%ROWTYPE;
  v_new_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthenticated'; END IF;
  SELECT * INTO v_src FROM public.coaching_session_plans WHERE id = _source_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Session plan not found'; END IF;
  IF v_src.visibility <> 'public' AND v_src.author_user_id <> v_uid THEN RAISE EXCEPTION 'Permission denied'; END IF;

  INSERT INTO public.coaching_session_plans (
    author_user_id, title, description, training_objective, age_group,
    filanesia_moment, category, player_count, total_duration_minutes,
    equipment, phases, coaching_points, diagram_url, video_url,
    visibility, publication_status
  ) VALUES (
    v_uid, 'Salinan - ' || v_src.title, v_src.description,
    v_src.training_objective, v_src.age_group, v_src.filanesia_moment,
    v_src.category, v_src.player_count, v_src.total_duration_minutes,
    v_src.equipment, v_src.phases, v_src.coaching_points,
    v_src.diagram_url, v_src.video_url, 'private', 'draft'
  ) RETURNING id INTO v_new_id;

  UPDATE public.coaching_session_plans SET clone_count = clone_count + 1 WHERE id = _source_id;
  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.clone_session_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clone_session_plan(uuid) TO authenticated, service_role;
