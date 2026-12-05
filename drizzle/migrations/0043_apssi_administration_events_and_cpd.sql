CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('apssi-documents', 'apssi-documents', false, 10485760,
        ARRAY['application/pdf', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png'];

DROP POLICY IF EXISTS "APSSI officials upload documents" ON storage.objects;
CREATE POLICY "APSSI officials upload documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'apssi-documents'
  AND (
    public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
    OR public.can_manage_apssi_chapter(
      (SELECT auth.uid()),
      (storage.foldername(name))[1]::uuid
    )
  )
);

DROP POLICY IF EXISTS "APSSI officials read documents" ON storage.objects;
CREATE POLICY "APSSI officials read documents"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'apssi-documents'
  AND (
    public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
    OR public.can_manage_apssi_chapter(
      (SELECT auth.uid()),
      (storage.foldername(name))[1]::uuid
    )
  )
);

CREATE TABLE IF NOT EXISTS public.apssi_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.apssi_chapters(id) ON DELETE CASCADE,
  letter_number text NOT NULL,
  title text NOT NULL,
  letter_type text NOT NULL CHECK (letter_type IN ('sk_kepengurusan', 'surat_tugas', 'rekomendasi_lisensi', 'surat_edaran', 'notulen', 'lainnya')),
  recipient text,
  issue_date date NOT NULL,
  document_path text,
  signer_name text NOT NULL,
  signer_position text NOT NULL,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_apssi_letters_chapter ON public.apssi_letters(chapter_id, issue_date DESC);
ALTER TABLE public.apssi_letters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Officials manage letters" ON public.apssi_letters;
CREATE POLICY "Officials manage letters" ON public.apssi_letters FOR ALL TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR public.can_manage_apssi_chapter((SELECT auth.uid()), chapter_id)
)
WITH CHECK (
  created_by = (SELECT auth.uid())
  AND (
    public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
    OR public.can_manage_apssi_chapter((SELECT auth.uid()), chapter_id)
  )
);

DROP POLICY IF EXISTS "Registered members read circulars" ON public.apssi_letters;
CREATE POLICY "Registered members read circulars" ON public.apssi_letters FOR SELECT TO authenticated
USING (
  letter_type = 'surat_edaran'
  AND EXISTS (
    SELECT 1 FROM public.coach_apssi_profiles profile
    WHERE profile.coach_user_id = (SELECT auth.uid())
      AND profile.registration_status = 'registered'
  )
);

CREATE TABLE IF NOT EXISTS public.apssi_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.apssi_chapters(id) ON DELETE CASCADE,
  title text NOT NULL,
  slug text UNIQUE,
  event_type text NOT NULL CHECK (event_type IN ('coaching_clinic', 'workshop', 'seminar', 'kursus_lisensi', 'gathering', 'turnamen_asosiasi')),
  category text,
  instructor_name text,
  venue text NOT NULL,
  start_date timestamptz NOT NULL,
  end_date timestamptz NOT NULL,
  quota integer NOT NULL DEFAULT 50 CHECK (quota >= 0),
  registered_count integer NOT NULL DEFAULT 0 CHECK (registered_count >= 0),
  fee_type text NOT NULL DEFAULT 'free' CHECK (fee_type IN ('free', 'paid')),
  fee_amount numeric NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
  cpd_points integer NOT NULL DEFAULT 0 CHECK (cpd_points >= 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('draft', 'open', 'ongoing', 'completed', 'cancelled')),
  banner_url text,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT apssi_events_date_check CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_apssi_events_chapter ON public.apssi_events(chapter_id, start_date);
CREATE INDEX IF NOT EXISTS idx_apssi_events_status ON public.apssi_events(status, start_date);
ALTER TABLE public.apssi_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public reads visible events" ON public.apssi_events;
CREATE POLICY "Public reads visible events" ON public.apssi_events FOR SELECT TO anon, authenticated
USING (status IN ('open', 'ongoing', 'completed'));

DROP POLICY IF EXISTS "Officials manage events" ON public.apssi_events;
CREATE POLICY "Officials manage events" ON public.apssi_events FOR ALL TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR public.can_manage_apssi_chapter((SELECT auth.uid()), chapter_id)
)
WITH CHECK (
  created_by = (SELECT auth.uid())
  AND (
    public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
    OR public.can_manage_apssi_chapter((SELECT auth.uid()), chapter_id)
  )
);

CREATE TABLE IF NOT EXISTS public.apssi_event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.apssi_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ticket_number text NOT NULL UNIQUE,
  qr_token text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(16), 'hex'),
  registration_status text NOT NULL DEFAULT 'registered' CHECK (registration_status IN ('registered', 'attended', 'cancelled')),
  payment_status text NOT NULL DEFAULT 'free' CHECK (payment_status IN ('free', 'pending', 'paid', 'refunded')),
  attended_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_event_registrations_event ON public.apssi_event_registrations(event_id, registration_status);
CREATE INDEX IF NOT EXISTS idx_event_registrations_user ON public.apssi_event_registrations(user_id, created_at DESC);
ALTER TABLE public.apssi_event_registrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own event registrations" ON public.apssi_event_registrations;
CREATE POLICY "Users read own event registrations" ON public.apssi_event_registrations FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.apssi_events event
    WHERE event.id = apssi_event_registrations.event_id
      AND (
        public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
        OR public.can_manage_apssi_chapter((SELECT auth.uid()), event.chapter_id)
      )
  )
);

DROP POLICY IF EXISTS "Coaches register for events" ON public.apssi_event_registrations;
CREATE POLICY "Coaches register for events" ON public.apssi_event_registrations FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND public.is_coach((SELECT auth.uid()))
);

CREATE TABLE IF NOT EXISTS public.coach_cpd_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.apssi_events(id) ON DELETE CASCADE,
  certificate_id uuid,
  event_title text NOT NULL,
  cpd_points integer NOT NULL DEFAULT 0,
  completion_date date NOT NULL,
  verified_by_official_id uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(coach_user_id, event_id)
);
CREATE INDEX IF NOT EXISTS idx_coach_cpd_coach ON public.coach_cpd_records(coach_user_id, completion_date DESC);
ALTER TABLE public.coach_cpd_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coach reads own CPD records" ON public.coach_cpd_records;
CREATE POLICY "Coach reads own CPD records" ON public.coach_cpd_records FOR SELECT TO authenticated
USING (coach_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Officials manage CPD records" ON public.coach_cpd_records;
CREATE POLICY "Officials manage CPD records" ON public.coach_cpd_records FOR ALL TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR EXISTS (
    SELECT 1 FROM public.apssi_events event
    WHERE event.id = coach_cpd_records.event_id
      AND public.can_manage_apssi_chapter((SELECT auth.uid()), event.chapter_id)
  )
)
WITH CHECK (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR EXISTS (
    SELECT 1 FROM public.apssi_events event
    WHERE event.id = coach_cpd_records.event_id
      AND public.can_manage_apssi_chapter((SELECT auth.uid()), event.chapter_id)
  )
);

CREATE TABLE IF NOT EXISTS public.apssi_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_no text NOT NULL UNIQUE,
  event_id uuid REFERENCES public.apssi_events(id) ON DELETE SET NULL,
  registration_id uuid REFERENCES public.apssi_event_registrations(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_name text NOT NULL,
  certificate_type text NOT NULL CHECK (certificate_type IN ('cpd_completion', 'event_participation', 'license_pass', 'appreciation')),
  title text NOT NULL,
  cpd_points integer NOT NULL DEFAULT 0,
  issue_date date NOT NULL DEFAULT current_date,
  signatory_name text NOT NULL,
  signatory_position text NOT NULL,
  verification_token text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(16), 'hex'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_apssi_certificates_user ON public.apssi_certificates(user_id, issue_date DESC);
CREATE INDEX IF NOT EXISTS idx_apssi_certificates_token ON public.apssi_certificates(verification_token);
ALTER TABLE public.apssi_certificates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own certificates" ON public.apssi_certificates;
CREATE POLICY "Users read own certificates" ON public.apssi_certificates FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Officials manage certificates" ON public.apssi_certificates;
CREATE POLICY "Officials manage certificates" ON public.apssi_certificates FOR ALL TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR EXISTS (
    SELECT 1 FROM public.apssi_events event
    WHERE event.id = apssi_certificates.event_id
      AND public.can_manage_apssi_chapter((SELECT auth.uid()), event.chapter_id)
  )
)
WITH CHECK (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR EXISTS (
    SELECT 1 FROM public.apssi_events event
    WHERE event.id = apssi_certificates.event_id
      AND public.can_manage_apssi_chapter((SELECT auth.uid()), event.chapter_id)
  )
);

CREATE OR REPLACE FUNCTION public.register_apssi_event(p_event_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_user_id uuid:=auth.uid();
  v_event public.apssi_events%ROWTYPE;
  v_registration public.apssi_event_registrations%ROWTYPE;
  v_ticket text;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE='42501'; END IF;
  IF NOT public.is_coach(v_user_id) THEN RAISE EXCEPTION 'Registrasi event hanya untuk pelatih terdaftar' USING ERRCODE='42501'; END IF;

  SELECT * INTO v_event FROM public.apssi_events WHERE id=p_event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Event tidak ditemukan' USING ERRCODE='P0002'; END IF;
  IF v_event.status NOT IN ('open','ongoing') THEN RAISE EXCEPTION 'Event tidak menerima pendaftaran' USING ERRCODE='22023'; END IF;
  IF v_event.registered_count >= v_event.quota THEN RAISE EXCEPTION 'Kuota event sudah penuh' USING ERRCODE='22023'; END IF;

  IF EXISTS (SELECT 1 FROM public.apssi_event_registrations r WHERE r.event_id=p_event_id AND r.user_id=v_user_id) THEN
    RAISE EXCEPTION 'Peserta sudah terdaftar pada event ini' USING ERRCODE='23505';
  END IF;

  v_ticket:=format('APSSI-EVT-%s-%s',to_char(CURRENT_DATE,'YYYY'),upper(substr(encode(extensions.gen_random_bytes(6),'hex'),1,12)));
  INSERT INTO public.apssi_event_registrations(event_id,user_id,ticket_number,qr_token,registration_status,payment_status)
  VALUES(p_event_id,v_user_id,v_ticket,encode(extensions.gen_random_bytes(16),'hex'),'registered',CASE WHEN v_event.fee_type='paid' THEN 'pending' ELSE 'free' END)
  RETURNING * INTO v_registration;

  UPDATE public.apssi_events SET registered_count=registered_count+1 WHERE id=p_event_id;
  RETURN jsonb_build_object('registration_id',v_registration.id,'event_id',p_event_id,'ticket_number',v_registration.ticket_number,'qr_token',v_registration.qr_token,'payment_status',v_registration.payment_status);
END;
$$;
REVOKE ALL ON FUNCTION public.register_apssi_event(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_apssi_event(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.check_in_event_participant(p_event_id uuid, p_qr_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.apssi_events%ROWTYPE;
  v_registration public.apssi_event_registrations%ROWTYPE;
  v_participant_name text;
  v_official_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_event FROM public.apssi_events WHERE id=p_event_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Event tidak ditemukan' USING ERRCODE='P0002'; END IF;
  IF NOT (public.has_role(auth.uid(),'admin'::public.app_role) OR public.can_manage_apssi_chapter(auth.uid(),v_event.chapter_id)) THEN
    RAISE EXCEPTION 'Tidak berhak melakukan presensi event' USING ERRCODE='42501';
  END IF;
  SELECT id INTO v_official_id FROM public.apssi_officials
  WHERE user_id=auth.uid() AND status='active' AND CURRENT_DATE BETWEEN tenure_start AND tenure_end
  ORDER BY tenure_start DESC LIMIT 1;

  SELECT * INTO v_registration FROM public.apssi_event_registrations WHERE event_id=p_event_id AND qr_token=btrim(p_qr_token);
  IF NOT FOUND THEN RAISE EXCEPTION 'Tiket QR tidak valid' USING ERRCODE='P0002'; END IF;

  UPDATE public.apssi_event_registrations
  SET registration_status='attended', attended_at=coalesce(attended_at,now())
  WHERE id=v_registration.id
  RETURNING * INTO v_registration;

  IF v_event.cpd_points > 0 THEN
    INSERT INTO public.coach_cpd_records(coach_user_id,event_id,certificate_id,event_title,cpd_points,completion_date,verified_by_official_id,notes)
    SELECT v_registration.user_id,v_event.id,NULL,v_event.title,v_event.cpd_points,CURRENT_DATE,v_official_id,'Presensi QR event APSSI'
    WHERE NOT EXISTS (SELECT 1 FROM public.coach_cpd_records r WHERE r.coach_user_id=v_registration.user_id AND r.event_id=v_event.id);
  END IF;

  SELECT coalesce(coach_profile.full_name, profile.display_name, 'Peserta APSSI') INTO v_participant_name
  FROM auth.users u
  LEFT JOIN public.profiles profile ON profile.id=u.id
  LEFT JOIN public.coach_apssi_profiles coach_profile ON coach_profile.coach_user_id=u.id
  WHERE u.id=v_registration.user_id;
  IF v_participant_name IS NULL THEN v_participant_name:='Peserta APSSI'; END IF;

  RETURN jsonb_build_object('registration_id',v_registration.id,'event_id',v_event.id,'participant_name',v_participant_name,'status',v_registration.registration_status,'attended_at',v_registration.attended_at);
END;
$$;
REVOKE ALL ON FUNCTION public.check_in_event_participant(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_in_event_participant(uuid,text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.issue_event_certificates(p_event_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_event public.apssi_events%ROWTYPE;
  v_registration record;
  v_certificate_id uuid;
  v_number text;
  v_sequence integer;
  v_month text;
  v_name text;
  v_count integer:=0;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_event FROM public.apssi_events WHERE id=p_event_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Event tidak ditemukan' USING ERRCODE='P0002'; END IF;
  IF NOT (public.has_role(auth.uid(),'admin'::public.app_role) OR public.can_manage_apssi_chapter(auth.uid(),v_event.chapter_id)) THEN
    RAISE EXCEPTION 'Tidak berhak menerbitkan sertifikat' USING ERRCODE='42501';
  END IF;

  v_month:=to_char(CURRENT_DATE,'MM');
  FOR v_registration IN
    SELECT r.* FROM public.apssi_event_registrations r
    WHERE r.event_id=p_event_id AND r.registration_status='attended'
  LOOP
    IF EXISTS (SELECT 1 FROM public.apssi_certificates c WHERE c.registration_id=v_registration.id) THEN CONTINUE; END IF;
    SELECT coalesce(k.full_name,p.display_name,'Peserta APSSI') INTO v_name
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id=u.id
    LEFT JOIN public.coach_apssi_profiles k ON k.coach_user_id=u.id
    WHERE u.id=v_registration.user_id;

    SELECT count(*)+1 INTO v_sequence FROM public.apssi_certificates WHERE event_id=p_event_id;
    v_number:=format('APSSI-CPD/%s/%s/%s',to_char(CURRENT_DATE,'YYYY'),v_month,lpad(v_sequence::text,4,'0'));

    INSERT INTO public.apssi_certificates(certificate_no,event_id,registration_id,user_id,recipient_name,certificate_type,title,cpd_points,issue_date,signatory_name,signatory_position,status,metadata)
    VALUES(v_number,p_event_id,v_registration.id,v_registration.user_id,coalesce(v_name,'Peserta APSSI'),
      CASE WHEN v_event.cpd_points>0 THEN 'cpd_completion' ELSE 'event_participation' END,
      v_event.title,v_event.cpd_points,CURRENT_DATE,'Ketua APSSI','Ketua', 'active',jsonb_build_object('chapter_id',v_event.chapter_id,'event_type',v_event.event_type))
    RETURNING id INTO v_certificate_id;

    UPDATE public.coach_cpd_records SET certificate_id=v_certificate_id
    WHERE coach_user_id=v_registration.user_id AND event_id=p_event_id;
    v_count:=v_count+1;
  END LOOP;
  RETURN jsonb_build_object('event_id',p_event_id,'issued_count',v_count);
END;
$$;
REVOKE ALL ON FUNCTION public.issue_event_certificates(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_event_certificates(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.verify_apssi_certificate(p_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path=public
AS $$
  SELECT jsonb_build_object(
    'certificate_no', c.certificate_no,
    'recipient_name', c.recipient_name,
    'title', c.title,
    'cpd_points', c.cpd_points,
    'issue_date', c.issue_date,
    'status', c.status,
    'chapter_name', chapter.name,
    'event_venue', event.venue
  )
  FROM public.apssi_certificates c
  LEFT JOIN public.apssi_events event ON event.id=c.event_id
  LEFT JOIN public.apssi_chapters chapter ON chapter.id=event.chapter_id
  WHERE c.verification_token=btrim(p_token)
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.verify_apssi_certificate(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_apssi_certificate(text) TO anon,authenticated,service_role;
