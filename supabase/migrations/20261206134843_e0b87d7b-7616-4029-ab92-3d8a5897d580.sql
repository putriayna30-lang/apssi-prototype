DROP POLICY IF EXISTS "Anyone can read tournaments" ON public.tournaments;
CREATE POLICY "Public reads published tournaments" ON public.tournaments FOR SELECT TO anon, authenticated
USING (status <> 'draft' OR (auth.uid() IS NOT NULL AND (public.has_role(auth.uid(),'organizer') OR public.has_role(auth.uid(),'admin'))));

DROP POLICY IF EXISTS "Public read matches" ON public.matches;
CREATE POLICY "Public reads published matches" ON public.matches FOR SELECT TO anon, authenticated
USING (tournament_id IS NULL OR EXISTS (SELECT 1 FROM public.tournaments t WHERE t.id = matches.tournament_id));

DROP POLICY IF EXISTS "Anyone can read match events" ON public.match_events;
CREATE POLICY "Public reads events of visible matches" ON public.match_events FOR SELECT TO anon, authenticated
USING (EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_events.match_id));

DROP POLICY IF EXISTS "Anyone can read match lineups" ON public.match_lineups;
REVOKE SELECT ON public.match_lineups FROM anon;
CREATE POLICY "Signed-in users read lineups of visible matches" ON public.match_lineups FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_lineups.match_id));

DROP POLICY IF EXISTS "Anyone can read tournament rules" ON public.tournament_rules;
REVOKE SELECT ON public.tournament_rules FROM anon;
CREATE POLICY "Signed-in users read rules of visible tournaments" ON public.tournament_rules FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.tournaments t WHERE t.id = tournament_rules.tournament_id));

DROP POLICY IF EXISTS "Public reads disciplinary sanctions" ON public.disciplinary_sanctions;
REVOKE SELECT ON public.disciplinary_sanctions FROM anon;
CREATE POLICY "Signed-in users read sanctions" ON public.disciplinary_sanctions FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Public can read APSSI officials" ON public.apssi_officials;
REVOKE SELECT ON public.apssi_officials FROM anon;
CREATE POLICY "Signed-in users read APSSI officials" ON public.apssi_officials FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Signed-in users read clubs" ON public.clubs;
CREATE POLICY "Signed-in users read clubs" ON public.clubs FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Categories are readable by everyone" ON public.coach_community_categories;
REVOKE SELECT ON public.coach_community_categories FROM anon;
CREATE POLICY "Signed-in users read community categories" ON public.coach_community_categories FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Authorized read for private documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users upload private documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users upload public buckets" ON storage.objects;