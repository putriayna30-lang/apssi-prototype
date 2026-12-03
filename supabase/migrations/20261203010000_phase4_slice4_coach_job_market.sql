CREATE TABLE public.coach_job_postings (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
	title text NOT NULL,
	employment_type text NOT NULL CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'freelance')),
	age_groups text[] NOT NULL DEFAULT '{}',
	min_license text NOT NULL,
	preferred_chapter_id uuid REFERENCES public.apssi_chapters(id) ON DELETE SET NULL,
	location_details text NOT NULL DEFAULT '',
	salary_range text,
	description text NOT NULL,
	requirements text,
	deadline date NOT NULL,
	status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'draft')),
	created_by uuid NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX coach_job_postings_club_status_idx
	ON public.coach_job_postings (club_id, status, deadline DESC);
CREATE INDEX coach_job_postings_deadline_idx
	ON public.coach_job_postings (deadline)
	WHERE status = 'open';

CREATE TABLE public.coach_job_applications (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	job_id uuid NOT NULL REFERENCES public.coach_job_postings(id) ON DELETE CASCADE,
	coach_user_id uuid NOT NULL,
	kta_profile_id uuid REFERENCES public.coach_apssi_profiles(id) ON DELETE SET NULL,
	applied_license_level text NOT NULL,
	cover_letter text NOT NULL,
	portfolio_summary text,
	status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'shortlisted', 'interview', 'accepted', 'rejected', 'withdrawn')),
	review_notes text,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT coach_job_applications_unique UNIQUE (job_id, coach_user_id)
);

CREATE INDEX coach_job_applications_job_status_idx
	ON public.coach_job_applications (job_id, status, created_at DESC);
CREATE INDEX coach_job_applications_coach_idx
	ON public.coach_job_applications (coach_user_id, created_at DESC);

ALTER TABLE public.coach_job_postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_job_applications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.coach_job_postings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.coach_job_postings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.coach_job_postings TO authenticated;
GRANT ALL ON TABLE public.coach_job_postings TO service_role;

REVOKE ALL ON TABLE public.coach_job_applications FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.coach_job_applications TO authenticated;
GRANT ALL ON TABLE public.coach_job_applications TO service_role;

CREATE POLICY "Public can read open coach job postings"
	ON public.coach_job_postings FOR SELECT TO anon, authenticated
	USING (status = 'open');

CREATE POLICY "Club members read their coach job postings"
	ON public.coach_job_postings FOR SELECT TO authenticated
	USING (public.is_club_member(club_id));

CREATE POLICY "Club admin or staff create coach job postings"
	ON public.coach_job_postings FOR INSERT TO authenticated
	WITH CHECK (
		public.is_club_member(club_id, 'admin')
		OR public.is_club_member(club_id, 'staff')
	);

CREATE POLICY "Club admin or staff update coach job postings"
	ON public.coach_job_postings FOR UPDATE TO authenticated
	USING (
		public.is_club_member(club_id, 'admin')
		OR public.is_club_member(club_id, 'staff')
	)
	WITH CHECK (
		public.is_club_member(club_id, 'admin')
		OR public.is_club_member(club_id, 'staff')
	);

CREATE POLICY "Club admin or staff delete coach job postings"
	ON public.coach_job_postings FOR DELETE TO authenticated
	USING (
		public.is_club_member(club_id, 'admin')
		OR public.is_club_member(club_id, 'staff')
	);

CREATE POLICY "Coaches read their own job applications"
	ON public.coach_job_applications FOR SELECT TO authenticated
	USING (coach_user_id = auth.uid());

CREATE POLICY "Club evaluators read applications for their postings"
	ON public.coach_job_applications FOR SELECT TO authenticated
	USING (
		EXISTS (
			SELECT 1
			FROM public.coach_job_postings AS posting
			WHERE posting.id = coach_job_applications.job_id
				AND (
					public.is_club_member(posting.club_id, 'admin')
					OR public.is_club_member(posting.club_id, 'staff')
				)
		)
	);

CREATE POLICY "Coaches withdraw their own job applications"
	ON public.coach_job_applications FOR UPDATE TO authenticated
	USING (coach_user_id = auth.uid())
	WITH CHECK (
		coach_user_id = auth.uid()
		AND status = 'withdrawn'
	);

CREATE POLICY "Club evaluators review job applications"
	ON public.coach_job_applications FOR UPDATE TO authenticated
	USING (
		EXISTS (
			SELECT 1
			FROM public.coach_job_postings AS posting
			WHERE posting.id = coach_job_applications.job_id
				AND (
					public.is_club_member(posting.club_id, 'admin')
					OR public.is_club_member(posting.club_id, 'staff')
				)
		)
	)
	WITH CHECK (
		EXISTS (
			SELECT 1
			FROM public.coach_job_postings AS posting
			WHERE posting.id = coach_job_applications.job_id
				AND (
					public.is_club_member(posting.club_id, 'admin')
					OR public.is_club_member(posting.club_id, 'staff')
				)
		)
	);

CREATE OR REPLACE FUNCTION public.apply_coach_job(
	_job_id uuid,
	_cover_letter text,
	_portfolio_summary text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_user_id uuid := auth.uid();
	v_posting public.coach_job_postings%ROWTYPE;
	v_profile public.coach_apssi_profiles%ROWTYPE;
	v_license_level text;
	v_application_id uuid;
BEGIN
	IF v_user_id IS NULL THEN
		RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
	END IF;
	IF NULLIF(btrim(_cover_letter), '') IS NULL THEN
		RAISE EXCEPTION 'Surat motivasi wajib diisi' USING ERRCODE = '22023';
	END IF;

	SELECT * INTO v_posting
	FROM public.coach_job_postings
	WHERE id = _job_id
	FOR SHARE;

	IF v_posting.id IS NULL THEN
		RAISE EXCEPTION 'Lowongan tidak ditemukan' USING ERRCODE = 'P0002';
	END IF;
	IF v_posting.status <> 'open' OR v_posting.deadline < CURRENT_DATE THEN
		RAISE EXCEPTION 'Lowongan sudah ditutup atau kedaluwarsa' USING ERRCODE = '22023';
	END IF;

	SELECT * INTO v_profile
	FROM public.coach_apssi_profiles
	WHERE coach_user_id = v_user_id
		AND registration_status = 'registered'
		AND (valid_until IS NULL OR valid_until >= now())
	ORDER BY updated_at DESC
	LIMIT 1;

	IF v_profile.id IS NULL THEN
		RAISE EXCEPTION 'Wajib memiliki KTA APSSI aktif untuk melamar lowongan ini'
			USING ERRCODE = '42501';
	END IF;

	IF EXISTS (
		SELECT 1
		FROM public.disciplinary_sanctions AS sanction
		WHERE sanction.target_type = 'coach'
			AND sanction.target_id = v_user_id
			AND sanction.status = 'active'
			AND sanction.start_date <= CURRENT_DATE
			AND (sanction.end_date IS NULL OR sanction.end_date >= CURRENT_DATE)
	) THEN
		RAISE EXCEPTION 'Anda sedang dalam masa sanksi Komdis APSSI sehingga tidak dapat melamar'
			USING ERRCODE = '42501';
	END IF;

	SELECT license_level INTO v_license_level
	FROM public.coach_licenses
	WHERE coach_user_id = v_user_id
	ORDER BY created_at DESC
	LIMIT 1;

	IF NULLIF(v_license_level, '') IS NULL THEN
		RAISE EXCEPTION 'Lisensi kepelatihan terverifikasi wajib tersedia'
			USING ERRCODE = '42501';
	END IF;

	INSERT INTO public.coach_job_applications (
		job_id,
		coach_user_id,
		kta_profile_id,
		applied_license_level,
		cover_letter,
		portfolio_summary,
		status
	)
	VALUES (
		_job_id,
		v_user_id,
		v_profile.id,
		v_license_level,
		btrim(_cover_letter),
		NULLIF(btrim(_portfolio_summary), ''),
		'submitted'
	)
	ON CONFLICT (job_id, coach_user_id) DO NOTHING
	RETURNING id INTO v_application_id;

	IF v_application_id IS NULL THEN
		RAISE EXCEPTION 'Anda sudah melamar lowongan ini' USING ERRCODE = '23505';
	END IF;

	RETURN jsonb_build_object('success', true, 'application_id', v_application_id);
END;
$$;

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

	SELECT * INTO v_application
	FROM public.coach_job_applications
	WHERE id = _application_id
	FOR UPDATE;

	IF v_application.id IS NULL THEN
		RAISE EXCEPTION 'Lamaran tidak ditemukan' USING ERRCODE = 'P0002';
	END IF;

	SELECT * INTO v_posting
	FROM public.coach_job_postings
	WHERE id = v_application.job_id;

	IF NOT (
		public.is_club_member(v_posting.club_id, 'admin')
		OR public.is_club_member(v_posting.club_id, 'staff')
	) THEN
		RAISE EXCEPTION 'Anda bukan evaluator klub untuk lowongan ini'
			USING ERRCODE = '42501';
	END IF;

	UPDATE public.coach_job_applications
	SET status = _new_status,
		review_notes = NULLIF(btrim(_review_notes), ''),
		updated_at = now()
	WHERE id = _application_id
	RETURNING * INTO v_application;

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

REVOKE ALL ON FUNCTION public.apply_coach_job(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_coach_job_application(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_coach_job(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_coach_job_application(uuid, text, text) TO authenticated;
