CREATE TABLE IF NOT EXISTS public.coach_community_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text,
  focus_area text NOT NULL,
  icon text DEFAULT 'MessageSquare',
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

INSERT INTO public.coach_community_categories (name, slug, description, focus_area, icon, sort_order)
VALUES
  ('Grassroots Football', 'grassroots', 'Pengembangan dan metodologi sepak bola usia dini (U-6 s/d U-12)', 'Sepak bola usia dini', 'Users', 1),
  ('Youth Development', 'youth-dev', 'Pembinaan pesepakbola remaja dan transisi kompetisi (U-13 s/d U-17)', 'Pembinaan pemain muda', 'GraduationCap', 2),
  ('Elite Football', 'elite', 'Strategi kompetisi tingkat tinggi, performa puncak, dan taktik lanjutan', 'Sepak bola prestasi', 'Trophy', 3),
  ('Goalkeeper Coaches', 'goalkeeping', 'Spesialisasi teknik, taktik posisional, dan psikologi penjaga gawang', 'Kepelatihan penjaga gawang', 'Shield', 4),
  ('Football Fitness', 'fitness', 'Kondisi fisik sepak bola, periodisasi, pemulihan, dan pencegahan cedera', 'Kondisi fisik', 'Activity', 5),
  ('Football Tactics', 'tactics', 'Analisis formasi, momen Filanesia, match analysis, dan strategi permainan', 'Taktik dan strategi', 'Target', 6),
  ('Women Football', 'women-football', 'Pengembangan talenta, metodologi khusus, dan ekosistem sepak bola putri', 'Sepak bola putri', 'Heart', 7)
ON CONFLICT (slug) DO UPDATE
SET description = EXCLUDED.description, focus_area = EXCLUDED.focus_area;

CREATE TABLE IF NOT EXISTS public.coach_community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.coach_community_categories(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) >= 5),
  content text NOT NULL CHECK (char_length(trim(content)) >= 10),
  tactical_notes text,
  tags text[] DEFAULT '{}',
  is_pinned boolean DEFAULT false,
  is_locked boolean DEFAULT false,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden', 'flagged')),
  upvote_count integer DEFAULT 0,
  reply_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coach_posts_category ON public.coach_community_posts(category_id);
CREATE INDEX IF NOT EXISTS idx_coach_posts_author ON public.coach_community_posts(author_user_id);
CREATE INDEX IF NOT EXISTS idx_coach_posts_status ON public.coach_community_posts(status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.coach_community_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.coach_community_posts(id) ON DELETE CASCADE,
  author_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_reply_id uuid REFERENCES public.coach_community_replies(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) >= 2),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  upvote_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coach_replies_post ON public.coach_community_replies(post_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.coach_community_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  post_id uuid REFERENCES public.coach_community_posts(id) ON DELETE CASCADE,
  reply_id uuid REFERENCES public.coach_community_replies(id) ON DELETE CASCADE,
  reaction_type text NOT NULL CHECK (reaction_type IN ('upvote', 'bookmark')),
  created_at timestamptz DEFAULT now(),
  CONSTRAINT uq_user_post_reaction UNIQUE (user_id, post_id, reaction_type),
  CONSTRAINT chk_reaction_target CHECK ((post_id IS NOT NULL AND reply_id IS NULL) OR (post_id IS NULL AND reply_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS public.coach_community_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  post_id uuid REFERENCES public.coach_community_posts(id) ON DELETE CASCADE,
  reply_id uuid REFERENCES public.coach_community_replies(id) ON DELETE CASCADE,
  reason text NOT NULL,
  notes text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.coach_community_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_community_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_community_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_community_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Categories are readable by everyone" ON public.coach_community_categories;
CREATE POLICY "Categories are readable by everyone" ON public.coach_community_categories FOR SELECT USING (true);

DROP POLICY IF EXISTS "Published posts are readable by authenticated users" ON public.coach_community_posts;
CREATE POLICY "Published posts are readable by authenticated users" ON public.coach_community_posts FOR SELECT TO authenticated
USING (status = 'published' OR author_user_id = (SELECT auth.uid()) OR EXISTS (
  SELECT 1 FROM public.user_roles WHERE user_id = (SELECT auth.uid()) AND role IN ('admin', 'organizer')
));

DROP POLICY IF EXISTS "Authenticated users can create posts" ON public.coach_community_posts;
CREATE POLICY "Authenticated users can create posts" ON public.coach_community_posts FOR INSERT TO authenticated
WITH CHECK (author_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Authors can update own posts" ON public.coach_community_posts;
CREATE POLICY "Authors can update own posts" ON public.coach_community_posts FOR UPDATE TO authenticated
USING (author_user_id = (SELECT auth.uid()) OR EXISTS (
  SELECT 1 FROM public.user_roles WHERE user_id = (SELECT auth.uid()) AND role = 'admin'
));

DROP POLICY IF EXISTS "Published replies are readable by authenticated users" ON public.coach_community_replies;
CREATE POLICY "Published replies are readable by authenticated users" ON public.coach_community_replies FOR SELECT TO authenticated
USING (status = 'published' OR author_user_id = (SELECT auth.uid()) OR EXISTS (
  SELECT 1 FROM public.user_roles WHERE user_id = (SELECT auth.uid()) AND role = 'admin'
));

DROP POLICY IF EXISTS "Authenticated users can create replies" ON public.coach_community_replies;
CREATE POLICY "Authenticated users can create replies" ON public.coach_community_replies FOR INSERT TO authenticated
WITH CHECK (author_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can manage own reactions" ON public.coach_community_reactions;
CREATE POLICY "Users can manage own reactions" ON public.coach_community_reactions FOR ALL TO authenticated
USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can submit reports" ON public.coach_community_reports;
CREATE POLICY "Users can submit reports" ON public.coach_community_reports FOR INSERT TO authenticated
WITH CHECK (reporter_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Officials and admins can view reports" ON public.coach_community_reports;
CREATE POLICY "Officials and admins can view reports" ON public.coach_community_reports FOR SELECT TO authenticated
USING (
  reporter_user_id = (SELECT auth.uid())
  OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = (SELECT auth.uid()) AND role IN ('admin', 'organizer'))
  OR EXISTS (SELECT 1 FROM public.apssi_officials WHERE user_id = (SELECT auth.uid()) AND status = 'active')
);

CREATE OR REPLACE FUNCTION public.trigger_community_counters()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND TG_TABLE_NAME = 'coach_community_replies' THEN
    UPDATE public.coach_community_posts SET reply_count = reply_count + 1, updated_at = now() WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' AND TG_TABLE_NAME = 'coach_community_replies' THEN
    UPDATE public.coach_community_posts SET reply_count = GREATEST(0, reply_count - 1), updated_at = now() WHERE id = OLD.post_id;
  ELSIF TG_OP = 'INSERT' AND TG_TABLE_NAME = 'coach_community_reactions' AND NEW.reaction_type = 'upvote' THEN
    IF NEW.post_id IS NOT NULL THEN
      UPDATE public.coach_community_posts SET upvote_count = upvote_count + 1 WHERE id = NEW.post_id;
    ELSIF NEW.reply_id IS NOT NULL THEN
      UPDATE public.coach_community_replies SET upvote_count = upvote_count + 1 WHERE id = NEW.reply_id;
    END IF;
  ELSIF TG_OP = 'DELETE' AND TG_TABLE_NAME = 'coach_community_reactions' AND OLD.reaction_type = 'upvote' THEN
    IF OLD.post_id IS NOT NULL THEN
      UPDATE public.coach_community_posts SET upvote_count = GREATEST(0, upvote_count - 1) WHERE id = OLD.post_id;
    ELSIF OLD.reply_id IS NOT NULL THEN
      UPDATE public.coach_community_replies SET upvote_count = GREATEST(0, upvote_count - 1) WHERE id = OLD.reply_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_community_reply_counter ON public.coach_community_replies;
CREATE TRIGGER trg_community_reply_counter
AFTER INSERT OR DELETE ON public.coach_community_replies
FOR EACH ROW EXECUTE FUNCTION public.trigger_community_counters();

DROP TRIGGER IF EXISTS trg_community_reaction_counter ON public.coach_community_reactions;
CREATE TRIGGER trg_community_reaction_counter
AFTER INSERT OR DELETE ON public.coach_community_reactions
FOR EACH ROW EXECUTE FUNCTION public.trigger_community_counters();

CREATE OR REPLACE FUNCTION public.get_apssi_intelligence_metrics(p_chapter_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_coaches bigint;
  v_active_kta bigint;
  v_pending_kta bigint;
  v_total_chapters bigint;
  v_active_dpd bigint;
  v_active_dpc bigint;
  v_total_session_plans bigint;
  v_total_events bigint;
  v_total_certificates bigint;
  v_total_cpd_points bigint;
  v_active_jobs bigint;
  v_total_applicants bigint;
  v_license_stats jsonb;
  v_regional_stats jsonb;
BEGIN
  IF p_chapter_id IS NOT NULL AND NOT (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.can_manage_apssi_chapter(auth.uid(), p_chapter_id)
  ) THEN
    RAISE EXCEPTION 'Not authorized for chapter intelligence' USING ERRCODE = '42501';
  END IF;

  SELECT count(*),
    count(*) FILTER (WHERE registration_status = 'registered'),
    count(*) FILTER (WHERE registration_status IN ('pending_dpc', 'verified_dpc', 'pending'))
  INTO v_total_coaches, v_active_kta, v_pending_kta
  FROM public.coach_apssi_profiles
  WHERE p_chapter_id IS NULL OR chapter_id = p_chapter_id;

  SELECT count(*),
    count(*) FILTER (WHERE level = 'provinsi'),
    count(*) FILTER (WHERE level = 'kab_kota')
  INTO v_total_chapters, v_active_dpd, v_active_dpc
  FROM public.apssi_chapters;

  SELECT coalesce(jsonb_object_agg(coalesce(license_type, 'Unlicensed'), total), '{}'::jsonb)
  INTO v_license_stats
  FROM (
    SELECT coalesce(license_level, 'Belum Terdata') AS license_type, count(*) AS total
    FROM public.coach_apssi_profiles
    WHERE p_chapter_id IS NULL OR chapter_id = p_chapter_id
    GROUP BY license_level
  ) l;

  SELECT count(*) INTO v_total_session_plans
  FROM public.coaching_session_plans
  WHERE publication_status = 'published' AND visibility = 'public';

  SELECT count(*), coalesce(sum(cpd_points), 0)
  INTO v_total_events, v_total_cpd_points
  FROM public.apssi_events
  WHERE p_chapter_id IS NULL OR chapter_id = p_chapter_id;

  SELECT count(*) INTO v_total_certificates
  FROM public.apssi_certificates c
  LEFT JOIN public.apssi_events e ON e.id = c.event_id
  WHERE p_chapter_id IS NULL OR e.chapter_id = p_chapter_id;

  SELECT count(*) FILTER (WHERE status = 'open') INTO v_active_jobs
  FROM public.coach_job_postings;

  SELECT count(*) INTO v_total_applicants
  FROM public.coach_job_applications;

  SELECT coalesce(jsonb_agg(sub), '[]'::jsonb)
  INTO v_regional_stats
  FROM (
    SELECT ch.name AS chapter_name,
      ch.code AS chapter_code,
      count(cp.id) AS coach_count,
      count(cp.id) FILTER (WHERE cp.registration_status = 'registered') AS verified_count
    FROM public.apssi_chapters ch
    LEFT JOIN public.coach_apssi_profiles cp ON cp.chapter_id = ch.id
    WHERE ch.level = 'provinsi'
    GROUP BY ch.id, ch.name, ch.code
    ORDER BY coach_count DESC
    LIMIT 10
  ) sub;

  RETURN jsonb_build_object(
    'coaches', jsonb_build_object('total', v_total_coaches, 'activeKta', v_active_kta, 'pendingKta', v_pending_kta),
    'chapters', jsonb_build_object('total', v_total_chapters, 'dpd', v_active_dpd, 'dpc', v_active_dpc),
    'licenses', v_license_stats,
    'sessionPlans', jsonb_build_object('totalPublicPlans', v_total_session_plans),
    'education', jsonb_build_object('eventsCount', v_total_events, 'certificatesIssued', v_total_certificates, 'totalCpdPoints', v_total_cpd_points),
    'jobs', jsonb_build_object('activeVacancies', v_active_jobs, 'totalApplications', v_total_applicants),
    'regionalDistribution', v_regional_stats
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_apssi_intelligence_metrics(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_apssi_intelligence_metrics(uuid) TO authenticated, service_role;
