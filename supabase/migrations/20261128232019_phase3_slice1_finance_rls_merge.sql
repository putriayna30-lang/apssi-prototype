DROP POLICY IF EXISTS "Club staff read invoices" ON public.invoices;
DROP POLICY IF EXISTS "Linked parents read invoices" ON public.invoices;

CREATE POLICY "Authorized accounts read invoices"
	ON public.invoices FOR SELECT TO authenticated
	USING (
		public.is_club_member(club_id, 'admin')
		OR public.is_club_member(club_id, 'owner')
		OR public.is_club_member(club_id, 'staff')
		OR EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = invoices.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation IN ('parent', 'guardian')
		)
	);

DROP POLICY IF EXISTS "Club staff read invoice payments" ON public.invoice_payments;
DROP POLICY IF EXISTS "Linked parents read invoice payments" ON public.invoice_payments;

CREATE POLICY "Authorized accounts read invoice payments"
	ON public.invoice_payments FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1
			FROM public.invoices AS i
			WHERE i.id = invoice_payments.invoice_id
				AND (
					public.is_club_member(i.club_id, 'admin')
					OR public.is_club_member(i.club_id, 'owner')
					OR public.is_club_member(i.club_id, 'staff')
					OR EXISTS (
						SELECT 1 FROM public.player_links AS pl
						WHERE pl.player_id = i.player_id
							AND pl.user_id = (SELECT auth.uid())
							AND pl.relation IN ('parent', 'guardian')
					)
				)
		)
	);
