ALTER TABLE public.club_members
	DROP CONSTRAINT IF EXISTS club_members_role_check;
ALTER TABLE public.club_members
	ADD CONSTRAINT club_members_role_check
	CHECK (role IN ('admin', 'owner', 'coach', 'staff'));

CREATE TABLE public.invoices (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
	player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
	title text NOT NULL,
	category text NOT NULL CHECK (category IN ('spp', 'tournament', 'kit', 'registration', 'other')),
	amount numeric(12,2) NOT NULL CHECK (amount >= 0),
	due_date date NOT NULL,
	status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
	notes text,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.invoice_payments (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
	amount numeric(12,2) NOT NULL CHECK (amount > 0),
	payment_method text NOT NULL DEFAULT 'transfer' CHECK (payment_method IN ('transfer', 'cash', 'qris')),
	payment_date timestamptz NOT NULL DEFAULT now(),
	proof_url text,
	notes text,
	verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX invoices_club_status_due_idx
	ON public.invoices (club_id, status, due_date);
CREATE INDEX invoices_player_status_idx
	ON public.invoices (player_id, status);
CREATE INDEX invoice_payments_invoice_idx
	ON public.invoice_payments (invoice_id, payment_date DESC);

REVOKE ALL ON TABLE public.invoices, public.invoice_payments FROM anon, authenticated;
GRANT SELECT ON TABLE public.invoices, public.invoice_payments TO authenticated;
GRANT INSERT, UPDATE ON TABLE public.invoices TO authenticated;
GRANT ALL ON TABLE public.invoices, public.invoice_payments TO service_role;

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Club staff read invoices"
	ON public.invoices FOR SELECT TO authenticated
	USING (
		public.is_club_member(club_id, 'admin')
		OR public.is_club_member(club_id, 'owner')
		OR public.is_club_member(club_id, 'staff')
	);

CREATE POLICY "Linked parents read invoices"
	ON public.invoices FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1 FROM public.player_links AS pl
			WHERE pl.player_id = invoices.player_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation IN ('parent', 'guardian')
		)
	);

CREATE POLICY "Club staff create invoices"
	ON public.invoices FOR INSERT TO authenticated
	WITH CHECK (
		(
			public.is_club_member(club_id, 'admin')
			OR public.is_club_member(club_id, 'owner')
			OR public.is_club_member(club_id, 'staff')
		)
		AND EXISTS (
			SELECT 1 FROM public.players AS p
			WHERE p.id = player_id AND p.club_id = club_id
		)
	);

CREATE POLICY "Club staff update invoices"
	ON public.invoices FOR UPDATE TO authenticated
	USING (
		public.is_club_member(club_id, 'admin')
		OR public.is_club_member(club_id, 'owner')
		OR public.is_club_member(club_id, 'staff')
	)
	WITH CHECK (
		public.is_club_member(club_id, 'admin')
		OR public.is_club_member(club_id, 'owner')
		OR public.is_club_member(club_id, 'staff')
	);

CREATE POLICY "Club staff read invoice payments"
	ON public.invoice_payments FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1 FROM public.invoices AS i
			WHERE i.id = invoice_payments.invoice_id
				AND (
					public.is_club_member(i.club_id, 'admin')
					OR public.is_club_member(i.club_id, 'owner')
					OR public.is_club_member(i.club_id, 'staff')
				)
		)
	);

CREATE POLICY "Linked parents read invoice payments"
	ON public.invoice_payments FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1
			FROM public.invoices AS i
			JOIN public.player_links AS pl ON pl.player_id = i.player_id
			WHERE i.id = invoice_payments.invoice_id
				AND pl.user_id = (SELECT auth.uid())
				AND pl.relation IN ('parent', 'guardian')
		)
	);

CREATE OR REPLACE FUNCTION public.record_invoice_payment(
	p_invoice_id uuid,
	p_amount numeric,
	p_payment_method text DEFAULT 'transfer',
	p_payment_date timestamptz DEFAULT now(),
	p_proof_url text DEFAULT NULL,
	p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_uid uuid := auth.uid();
	v_invoice public.invoices%ROWTYPE;
	v_payment_id uuid;
	v_staff boolean;
	v_parent boolean;
BEGIN
	IF v_uid IS NULL THEN
		RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
	END IF;
	IF p_amount IS NULL OR p_amount <= 0 THEN
		RAISE EXCEPTION 'Payment amount must be greater than zero' USING ERRCODE = '22023';
	END IF;
	IF p_payment_method NOT IN ('transfer', 'cash', 'qris') THEN
		RAISE EXCEPTION 'Invalid payment method' USING ERRCODE = '22023';
	END IF;

	SELECT * INTO v_invoice FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
	IF v_invoice.id IS NULL THEN
		RAISE EXCEPTION 'Invoice not found' USING ERRCODE = 'P0002';
	END IF;
	IF v_invoice.status = 'cancelled' THEN
		RAISE EXCEPTION 'Cancelled invoices cannot receive payments' USING ERRCODE = 'P0001';
	END IF;

	v_staff := public.is_club_member(v_invoice.club_id, 'admin')
		OR public.is_club_member(v_invoice.club_id, 'owner')
		OR public.is_club_member(v_invoice.club_id, 'staff');
	v_parent := EXISTS (
		SELECT 1 FROM public.player_links AS pl
		WHERE pl.player_id = v_invoice.player_id
			AND pl.user_id = v_uid
			AND pl.relation IN ('parent', 'guardian')
	);
	IF NOT v_staff AND NOT v_parent THEN
		RAISE EXCEPTION 'Not authorized to record this invoice payment' USING ERRCODE = '42501';
	END IF;

	INSERT INTO public.invoice_payments (
		invoice_id, amount, payment_method, payment_date, proof_url, notes,
		verified_by
	)
	VALUES (
		p_invoice_id, p_amount, p_payment_method, p_payment_date, p_proof_url, p_notes,
		CASE WHEN v_staff THEN v_uid ELSE NULL END
	)
	RETURNING id INTO v_payment_id;

	RETURN v_payment_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_invoice_payment(uuid, numeric, text, timestamptz, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_invoice_payment(uuid, numeric, text, timestamptz, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sync_invoice_payment_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_invoice public.invoices%ROWTYPE;
	v_paid numeric;
BEGIN
	SELECT * INTO v_invoice FROM public.invoices
		WHERE id = COALESCE(NEW.invoice_id, OLD.invoice_id)
		FOR UPDATE;
	IF v_invoice.id IS NULL THEN
		RETURN COALESCE(NEW, OLD);
	END IF;

	SELECT COALESCE(SUM(amount), 0) INTO v_paid
	FROM public.invoice_payments
	WHERE invoice_id = v_invoice.id;

	IF v_invoice.status != 'cancelled' THEN
		UPDATE public.invoices
		SET status = CASE WHEN v_paid >= v_invoice.amount THEN 'paid' ELSE 'pending' END,
			updated_at = now()
		WHERE id = v_invoice.id;
	END IF;
	RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_invoice_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	NEW.updated_at := now();
	RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_invoice_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS invoices_touch_updated_at ON public.invoices;
CREATE TRIGGER invoices_touch_updated_at
	BEFORE UPDATE ON public.invoices
	FOR EACH ROW EXECUTE FUNCTION public.touch_invoice_updated_at();

REVOKE ALL ON FUNCTION public.sync_invoice_payment_status() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS invoice_payments_sync_status ON public.invoice_payments;
CREATE TRIGGER invoice_payments_sync_status
	AFTER INSERT OR UPDATE OR DELETE ON public.invoice_payments
	FOR EACH ROW EXECUTE FUNCTION public.sync_invoice_payment_status();
