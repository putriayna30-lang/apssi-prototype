DROP POLICY IF EXISTS "Anyone can read player certificates" ON public.player_certificates;
REVOKE SELECT ON public.player_certificates FROM anon;
CREATE POLICY "Authorized users read player certificates" ON public.player_certificates
FOR SELECT TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'organizer'::app_role)
  OR public.has_role((SELECT auth.uid()), 'admin'::app_role)
  OR public.is_linked_to_player((SELECT auth.uid()), player_id)
  OR EXISTS (
    SELECT 1 FROM public.players p
    JOIN public.club_members cm ON cm.club_id = p.club_id
    WHERE p.id = player_certificates.player_id AND cm.user_id = (SELECT auth.uid())
  )
);