ALTER TABLE public.invoices
	ADD COLUMN IF NOT EXISTS invoice_no text;

CREATE SEQUENCE IF NOT EXISTS public.invoice_number_seq;

UPDATE public.invoices
SET invoice_no = format(
	'INV-%s-%s',
	to_char(current_date, 'YYYYMM'),
	lpad(nextval('public.invoice_number_seq')::text, 6, '0')
)
WHERE invoice_no IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS invoices_invoice_no_uidx
	ON public.invoices (invoice_no);

ALTER TABLE public.invoices
	DROP CONSTRAINT IF EXISTS invoices_category_check;
ALTER TABLE public.invoices
	ADD CONSTRAINT invoices_category_check
	CHECK (category IN ('spp', 'tournament', 'kit', 'registration', 'denda_kartu', 'other'));

CREATE OR REPLACE FUNCTION public.assign_invoice_no()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	NEW.invoice_no := format(
		'INV-%s-%s',
		to_char(current_date, 'YYYYMM'),
		lpad(nextval('public.invoice_number_seq')::text, 6, '0')
	);
	RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_invoice_no() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS invoices_assign_invoice_no ON public.invoices;
CREATE TRIGGER invoices_assign_invoice_no
BEFORE INSERT ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.assign_invoice_no();

INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-proofs', 'payment-proofs', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Parents upload payment proofs to their folder" ON storage.objects;
CREATE POLICY "Parents upload payment proofs to their folder"
	ON storage.objects FOR INSERT TO authenticated
	WITH CHECK (
		bucket_id = 'payment-proofs'
		AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
	);