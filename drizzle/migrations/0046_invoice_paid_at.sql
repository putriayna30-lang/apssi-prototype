ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

UPDATE public.invoices AS invoice
SET paid_at = COALESCE(
  (
    SELECT MAX(payment.payment_date)
    FROM public.invoice_payments AS payment
    WHERE payment.invoice_id = invoice.id
  ),
  invoice.updated_at,
  invoice.created_at
)
WHERE invoice.status = 'paid'
  AND invoice.paid_at IS NULL;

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
  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = COALESCE(NEW.invoice_id, OLD.invoice_id)
  FOR UPDATE;

  IF v_invoice.id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(SUM(amount), 0)
  INTO v_paid
  FROM public.invoice_payments
  WHERE invoice_id = v_invoice.id;

  IF v_invoice.status <> 'cancelled' THEN
    UPDATE public.invoices
    SET status = CASE WHEN v_paid >= v_invoice.amount THEN 'paid' ELSE 'pending' END,
        paid_at = CASE
          WHEN v_paid >= v_invoice.amount THEN COALESCE(v_invoice.paid_at, now())
          ELSE NULL
        END,
        updated_at = now()
    WHERE id = v_invoice.id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.sync_invoice_payment_status()
  FROM PUBLIC, anon, authenticated;