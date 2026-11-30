DROP POLICY IF EXISTS "Organizers read verified referee profiles" ON public.profiles;
CREATE POLICY "Organizers read verified referee profiles"
	ON public.profiles FOR SELECT TO authenticated
	USING (
		(
			public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)
			OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
		)
		AND EXISTS (
			SELECT 1
			FROM public.referee_licenses AS license
			WHERE license.referee_user_id = profiles.id
				AND license.status = 'verified'
				AND (license.expiry_date IS NULL OR license.expiry_date >= CURRENT_DATE)
		)
	);