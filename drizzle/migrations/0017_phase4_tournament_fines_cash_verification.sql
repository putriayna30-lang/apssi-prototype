CREATE OR REPLACE FUNCTION public.record_tournament_fine_cash_payment(p_invoice_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_invoice public.invoices%ROWTYPE;
	v_paid numeric := 0;
	v_remaining numeric;
	v_payment_id uuid;
BEGIN
	IF v_uid IS NULL OR NOT (
		coalesce(public.has_role(v_uid, 'organizer'::public.app_role), false)
		OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false)
	) THEN
		RAISE EXCEPTION 'Only tournament organizers or admins may verify cash fines'
			USING ERRCODE = '42501';
	END IF;

	SELECT * INTO v_invoice
	FROM public.invoices
	WHERE id = p_invoice_id
	FOR UPDATE;
	IF v_invoice.id IS NULL THEN
		RAISE EXCEPTION 'Invoice not found' USING ERRCODE = 'P0002';
	END IF;
	IF v_invoice.category <> 'denda_kartu' OR v_invoice.tournament_id IS NULL THEN
		RAISE EXCEPTION 'Only tournament card-fine invoices can be verified here'
			USING ERRCODE = '22023';
	END IF;
	IF v_invoice.status <> 'pending' THEN
		RAISE EXCEPTION 'Only pending card-fine invoices can receive cash payments'
			USING ERRCODE = 'P0001';
	END IF;

	SELECT coalesce(sum(payment.amount), 0)
	INTO v_paid
	FROM public.invoice_payments AS payment
	WHERE payment.invoice_id = v_invoice.id;

	v_remaining := v_invoice.amount - v_paid;
	IF v_remaining <= 0 THEN
		RAISE EXCEPTION 'No outstanding balance remains for this invoice'
			USING ERRCODE = 'P0001';
	END IF;

	INSERT INTO public.invoice_payments (
		invoice_id, amount, payment_method, payment_date, notes, verified_by
	)
	VALUES (
		v_invoice.id,
		v_remaining,
		'cash',
		now(),
		'Denda kartu dibayar tunai dan diverifikasi panitia turnamen',
		v_uid
	)
	RETURNING id INTO v_payment_id;

	RETURN v_payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_tournament_fine_cash_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_tournament_fine_cash_payment(uuid) TO authenticated, service_role;