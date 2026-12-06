INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-proofs',
  'payment-proofs',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('coach-documents', 'coach-documents', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('club-documents', 'club-documents', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('apssi-documents', 'apssi-documents', false, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Authorized users read payment proofs" ON storage.objects;
CREATE POLICY "Authorized users read payment proofs"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR coalesce((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)), false)
      OR EXISTS (
        SELECT 1
        FROM public.invoices AS invoice
        JOIN public.club_members AS membership ON membership.club_id = invoice.club_id
        WHERE invoice.id::text = (storage.foldername(name))[2]
          AND membership.user_id = (SELECT auth.uid())
          AND membership.role IN ('admin', 'owner', 'staff')
      )
    )
  );

CREATE OR REPLACE FUNCTION public.verify_invoice_payment(p_payment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_club_id uuid;
  v_invoice_id uuid;
  v_invoice_title text;
  v_player_name text;
  v_amount numeric;
  v_payment_method text;
  v_payment_notes text;
BEGIN
  SELECT invoice.club_id, invoice.id, invoice.title, player.full_name
  INTO v_club_id, v_invoice_id, v_invoice_title, v_player_name
  FROM public.invoice_payments AS payment
  JOIN public.invoices AS invoice ON invoice.id = payment.invoice_id
  JOIN public.players AS player ON player.id = invoice.player_id
  WHERE payment.id = p_payment_id
  FOR UPDATE OF payment;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_uid IS NULL OR NOT (
    public.is_club_member(v_club_id, 'admin')
    OR public.is_club_member(v_club_id, 'owner')
    OR public.is_club_member(v_club_id, 'staff')
  ) THEN
    RAISE EXCEPTION 'Not authorized to verify this payment' USING ERRCODE = '42501';
  END IF;

  UPDATE public.invoice_payments
  SET verified_by = v_uid
  WHERE id = p_payment_id AND verified_by IS NULL
  RETURNING amount, payment_method, notes
  INTO v_amount, v_payment_method, v_payment_notes;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found or already verified' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.association_audit_logs (
    actor_user_id, action_type, target_type, target_id, target_name, notes, metadata
  )
  VALUES (
    v_uid,
    'verify_payment',
    'payment',
    p_payment_id::text,
    concat_ws(' · ', nullif(btrim(v_player_name), ''), nullif(btrim(v_invoice_title), '')),
    nullif(btrim(coalesce(v_payment_notes, '')), ''),
    jsonb_build_object(
      'invoice_id', v_invoice_id,
      'amount', v_amount,
      'payment_method', v_payment_method
    )
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.verify_invoice_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_invoice_payment(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.audit_coach_kta_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_action_type text;
  v_notes text;
BEGIN
  IF NEW.registration_status IS NOT DISTINCT FROM OLD.registration_status THEN
    RETURN NEW;
  END IF;
  IF v_actor_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_action_type := CASE NEW.registration_status
    WHEN 'verified_dpc' THEN 'verify_kta_dpc'
    WHEN 'registered' THEN 'approve_kta'
    WHEN 'rejected' THEN 'reject_kta'
    ELSE 'review_kta'
  END;
  v_notes := coalesce(nullif(btrim(NEW.rejection_reason), ''), nullif(btrim(NEW.dpc_notes), ''));

  INSERT INTO public.association_audit_logs (
    actor_user_id, action_type, target_type, target_id, target_name, notes, metadata
  )
  VALUES (
    v_actor_id,
    v_action_type,
    'coach',
    NEW.id::text,
    NEW.full_name,
    v_notes,
    jsonb_build_object(
      'coach_user_id', NEW.coach_user_id,
      'chapter_id', NEW.chapter_id,
      'registration_status', NEW.registration_status
    )
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.audit_coach_kta_status_change() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS coach_kta_audit_status_change ON public.coach_apssi_profiles;
CREATE TRIGGER coach_kta_audit_status_change
  AFTER UPDATE OF registration_status ON public.coach_apssi_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_coach_kta_status_change();