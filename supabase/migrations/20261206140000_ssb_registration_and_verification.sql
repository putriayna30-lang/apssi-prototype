ALTER TABLE public.clubs
  ADD COLUMN IF NOT EXISTS applicant_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS contact_name text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS founded_year integer,
  ADD COLUMN IF NOT EXISTS legal_entity_type text,
  ADD COLUMN IF NOT EXISTS logo_url text;

CREATE INDEX IF NOT EXISTS idx_clubs_applicant ON public.clubs(applicant_user_id);
CREATE INDEX IF NOT EXISTS idx_clubs_legal_status ON public.clubs(legal_status);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('club-documents', 'club-documents', false, 10485760,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

DROP POLICY IF EXISTS "Authenticated users upload club documents" ON storage.objects;
CREATE POLICY "Authenticated users upload club documents"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'club-documents'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Club admins and association admins read club documents" ON storage.objects;
CREATE POLICY "Club admins and association admins read club documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'club-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR coalesce((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)), false)
    )
  );

CREATE OR REPLACE FUNCTION public.register_club_application(
  _name text,
  _city text,
  _contact_name text,
  _contact_phone text,
  _address text DEFAULT NULL,
  _founded_year integer DEFAULT NULL,
  _legal_entity_type text DEFAULT 'Perkumpulan',
  _registration_number text DEFAULT NULL,
  _document_url text DEFAULT NULL,
  _logo_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_club_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(btrim(_name), '') IS NULL OR NULLIF(btrim(_city), '') IS NULL THEN
    RAISE EXCEPTION 'Nama klub dan kota wajib diisi' USING ERRCODE = '22023';
  END IF;
  IF NULLIF(btrim(_contact_name), '') IS NULL OR NULLIF(btrim(_contact_phone), '') IS NULL THEN
    RAISE EXCEPTION 'Nama penanggung jawab dan nomor WhatsApp resmi wajib diisi' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.clubs (
    name, city, applicant_user_id, contact_name, contact_phone,
    address, founded_year, legal_entity_type, registration_number,
    document_url, logo_url, legal_status, verified
  ) VALUES (
    btrim(_name), btrim(_city), v_user_id, btrim(_contact_name), btrim(_contact_phone),
    NULLIF(btrim(_address), ''), _founded_year, coalesce(NULLIF(btrim(_legal_entity_type), ''), 'Perkumpulan'),
    NULLIF(btrim(_registration_number), ''), NULLIF(btrim(_document_url), ''), NULLIF(btrim(_logo_url), ''),
    'pending', false
  )
  RETURNING id INTO v_club_id;

  INSERT INTO public.club_members (club_id, user_id, role)
  VALUES (v_club_id, v_user_id, 'admin')
  ON CONFLICT (club_id, user_id) DO UPDATE SET role = 'admin';

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user_id, 'organizer')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN jsonb_build_object('club_id', v_club_id, 'name', btrim(_name), 'status', 'pending');
END;
$$;

REVOKE ALL ON FUNCTION public.register_club_application FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_club_application TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.resubmit_club_verification(
  _club_id uuid,
  _registration_number text,
  _document_url text,
  _notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;

  IF NOT (
    EXISTS (SELECT 1 FROM public.club_members WHERE club_id = _club_id AND user_id = v_user_id AND role IN ('admin', 'owner'))
    OR EXISTS (SELECT 1 FROM public.clubs WHERE id = _club_id AND applicant_user_id = v_user_id)
  ) THEN
    RAISE EXCEPTION 'Hanya admin klub yang berhak memperbarui dokumen verifikasi' USING ERRCODE = '42501';
  END IF;

  UPDATE public.clubs
  SET
    registration_number = NULLIF(btrim(_registration_number), ''),
    document_url = NULLIF(btrim(_document_url), ''),
    legal_status = 'pending',
    rejection_reason = NULL,
    verified = false
  WHERE id = _club_id;
END;
$$;

REVOKE ALL ON FUNCTION public.resubmit_club_verification FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resubmit_club_verification TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.get_club_verification_queue();
CREATE OR REPLACE FUNCTION public.get_club_verification_queue()
RETURNS TABLE(
  id uuid,
  name text,
  city text,
  registration_number text,
  document_url text,
  legal_status text,
  verified boolean,
  created_at timestamptz,
  contact_name text,
  contact_phone text,
  address text,
  founded_year integer,
  legal_entity_type text,
  logo_url text,
  rejection_reason text,
  applicant_user_id uuid
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT c.id, c.name, c.city, c.registration_number, c.document_url,
    c.legal_status, c.verified, c.created_at,
    c.contact_name, c.contact_phone, c.address, c.founded_year,
    c.legal_entity_type, c.logo_url, c.rejection_reason, c.applicant_user_id
  FROM public.clubs c
  ORDER BY
    CASE WHEN c.legal_status = 'pending' THEN 0 WHEN c.legal_status = 'unverified' THEN 1 ELSE 2 END,
    c.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_club_verification_queue() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_club_verification_queue() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.review_club_verification(
  p_club_id uuid,
  p_status text,
  p_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_applicant_id uuid;
  v_club_name text;
  v_notif_title text;
  v_notif_msg text;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only association admins may review club verification' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('verified', 'rejected') THEN
    RAISE EXCEPTION 'Invalid club verification review status: %', p_status USING ERRCODE = '22023';
  END IF;
  IF p_status = 'rejected' AND NULLIF(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'A rejection reason is required' USING ERRCODE = '22023';
  END IF;

  UPDATE public.clubs
  SET legal_status = p_status,
      verified = (p_status = 'verified'),
      verified_at = now(),
      verified_by = auth.uid(),
      rejection_reason = CASE WHEN p_status = 'rejected' THEN btrim(p_reason) ELSE NULL END
  WHERE id = p_club_id
  RETURNING applicant_user_id, name INTO v_applicant_id, v_club_name;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Club not found';
  END IF;

  IF v_applicant_id IS NOT NULL THEN
    IF p_status = 'verified' THEN
      v_notif_title := 'Verifikasi SSB Disetujui';
      v_notif_msg := format('Selamat! Pengajuan verifikasi SSB %s telah disetujui oleh Admin Asosiasi.', v_club_name);
    ELSE
      v_notif_title := 'Verifikasi SSB Memerlukan Perbaikan';
      v_notif_msg := format('Pengajuan SSB %s ditolak dengan alasan: %s. Silakan unggah perbaikan berkas di dashboard SSB.', v_club_name, btrim(p_reason));
    END IF;

    INSERT INTO public.notifications (
      recipient_user_id, created_by, type, title, message, action_url, metadata
    ) VALUES (
      v_applicant_id, auth.uid(), 'NOTIF_KTA_STATUS_CHANGED', v_notif_title, v_notif_msg,
      '/ssb', jsonb_build_object('club_id', p_club_id, 'status', p_status)
    ) ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_club_verification(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_club_verification(uuid, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.review_coach_job_application(
  _application_id uuid,
  _new_status text,
  _review_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_application public.coach_job_applications%ROWTYPE;
  v_posting public.coach_job_postings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;
  IF _new_status NOT IN ('shortlisted', 'interview', 'accepted', 'rejected') THEN
    RAISE EXCEPTION 'Status rekrutmen tidak valid' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_application FROM public.coach_job_applications WHERE id = _application_id FOR UPDATE;
  IF v_application.id IS NULL THEN RAISE EXCEPTION 'Lamaran tidak ditemukan' USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO v_posting FROM public.coach_job_postings WHERE id = v_application.job_id;
  IF NOT (public.is_club_member(v_posting.club_id, 'admin') OR public.is_club_member(v_posting.club_id, 'staff')) THEN
    RAISE EXCEPTION 'Anda bukan evaluator klub untuk lowongan ini' USING ERRCODE = '42501';
  END IF;

  UPDATE public.coach_job_applications
  SET status = _new_status, review_notes = NULLIF(btrim(_review_notes), ''), updated_at = now()
  WHERE id = _application_id
  RETURNING * INTO v_application;

  IF _new_status = 'accepted' THEN
    INSERT INTO public.club_members (club_id, user_id, role)
    VALUES (v_posting.club_id, v_application.coach_user_id, 'coach')
    ON CONFLICT (club_id, user_id) DO UPDATE
    SET role = CASE WHEN club_members.role = 'admin' THEN 'admin' ELSE 'coach' END;
  END IF;

  RETURN jsonb_build_object(
    'id', v_application.id,
    'job_id', v_application.job_id,
    'coach_user_id', v_application.coach_user_id,
    'kta_profile_id', v_application.kta_profile_id,
    'applied_license_level', v_application.applied_license_level,
    'cover_letter', v_application.cover_letter,
    'portfolio_summary', v_application.portfolio_summary,
    'status', v_application.status,
    'review_notes', v_application.review_notes,
    'created_at', v_application.created_at,
    'updated_at', v_application.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_coach_job_application(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_coach_job_application(uuid, text, text) TO authenticated;
