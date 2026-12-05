ALTER TABLE public.coach_apssi_profiles
	ADD COLUMN headline text NOT NULL DEFAULT '',
	ADD COLUMN bio text NOT NULL DEFAULT '',
	ADD COLUMN domicile text NOT NULL DEFAULT '',
	ADD COLUMN phone_contact text NOT NULL DEFAULT '',
	ADD COLUMN specializations text[] NOT NULL DEFAULT '{}',
	ADD COLUMN target_age_groups text[] NOT NULL DEFAULT '{}',
	ADD COLUMN cv_slug text UNIQUE;

GRANT UPDATE (headline, bio, domicile, phone_contact, specializations, target_age_groups, cv_slug)
	ON public.coach_apssi_profiles TO authenticated;

CREATE POLICY "Coaches update their own CV fields"
	ON public.coach_apssi_profiles FOR UPDATE TO authenticated
	USING (coach_user_id = (SELECT auth.uid()))
	WITH CHECK (coach_user_id = (SELECT auth.uid()));

CREATE TABLE public.coach_experiences (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	coach_user_id uuid NOT NULL,
	organization_name text NOT NULL,
	role_title text NOT NULL,
	age_group text,
	start_year integer NOT NULL CHECK (start_year BETWEEN 1950 AND 2200),
	end_year integer CHECK (end_year IS NULL OR end_year BETWEEN 1950 AND 2200),
	is_current boolean NOT NULL DEFAULT false,
	achievements text,
	created_at timestamptz NOT NULL DEFAULT now(),
	CHECK (end_year IS NULL OR end_year >= start_year),
	CHECK ((is_current AND end_year IS NULL) OR (NOT is_current AND end_year IS NOT NULL))
);

CREATE INDEX coach_experiences_coach_year_idx
	ON public.coach_experiences (coach_user_id, start_year DESC);

CREATE TABLE public.coach_achievements (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	coach_user_id uuid NOT NULL,
	title text NOT NULL,
	year integer NOT NULL CHECK (year BETWEEN 1950 AND 2200),
	description text,
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX coach_achievements_coach_year_idx
	ON public.coach_achievements (coach_user_id, year DESC);

ALTER TABLE public.coach_experiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_achievements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.coach_experiences, public.coach_achievements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.coach_experiences, public.coach_achievements TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.coach_experiences, public.coach_achievements TO authenticated;
GRANT ALL ON TABLE public.coach_experiences, public.coach_achievements TO service_role;

CREATE POLICY "Coaches read own or verified public experiences"
	ON public.coach_experiences FOR SELECT TO anon, authenticated
	USING (
		coach_user_id = (SELECT auth.uid())
		OR EXISTS (
			SELECT 1 FROM public.coach_apssi_profiles AS profile
			WHERE profile.coach_user_id = coach_experiences.coach_user_id
				AND profile.registration_status = 'registered'
				AND (profile.valid_until IS NULL OR profile.valid_until >= CURRENT_DATE)
		)
	);

CREATE POLICY "Coaches manage their own experiences"
	ON public.coach_experiences FOR INSERT TO authenticated
	WITH CHECK (coach_user_id = (SELECT auth.uid()));
CREATE POLICY "Coaches update their own experiences"
	ON public.coach_experiences FOR UPDATE TO authenticated
	USING (coach_user_id = (SELECT auth.uid()))
	WITH CHECK (coach_user_id = (SELECT auth.uid()));
CREATE POLICY "Coaches delete their own experiences"
	ON public.coach_experiences FOR DELETE TO authenticated
	USING (coach_user_id = (SELECT auth.uid()));

CREATE POLICY "Coaches read own or verified public achievements"
	ON public.coach_achievements FOR SELECT TO anon, authenticated
	USING (
		coach_user_id = (SELECT auth.uid())
		OR EXISTS (
			SELECT 1 FROM public.coach_apssi_profiles AS profile
			WHERE profile.coach_user_id = coach_achievements.coach_user_id
				AND profile.registration_status = 'registered'
				AND (profile.valid_until IS NULL OR profile.valid_until >= CURRENT_DATE)
		)
	);

CREATE POLICY "Coaches manage their own achievements"
	ON public.coach_achievements FOR INSERT TO authenticated
	WITH CHECK (coach_user_id = (SELECT auth.uid()));
CREATE POLICY "Coaches update their own achievements"
	ON public.coach_achievements FOR UPDATE TO authenticated
	USING (coach_user_id = (SELECT auth.uid()))
	WITH CHECK (coach_user_id = (SELECT auth.uid()));
CREATE POLICY "Coaches delete their own achievements"
	ON public.coach_achievements FOR DELETE TO authenticated
	USING (coach_user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.get_public_coach_cv(p_kta_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_profile public.coach_apssi_profiles%ROWTYPE;
	v_license_level text;
	result jsonb;
BEGIN
	SELECT * INTO v_profile
	FROM public.coach_apssi_profiles AS profile
	WHERE profile.verification_token = p_kta_token
		AND profile.registration_status = 'registered'
		AND (profile.valid_until IS NULL OR profile.valid_until >= CURRENT_DATE)
	ORDER BY profile.updated_at DESC
	LIMIT 1;

	IF v_profile.id IS NULL THEN
		RETURN NULL;
	END IF;

	SELECT license.license_level INTO v_license_level
	FROM public.coach_licenses AS license
	WHERE license.coach_user_id = v_profile.coach_user_id
		AND license.status = 'verified'
		AND (license.expiry_date IS NULL OR license.expiry_date >= CURRENT_DATE)
	ORDER BY license.verified_at DESC NULLS LAST, license.created_at DESC
	LIMIT 1;

	SELECT jsonb_build_object(
		'full_name', v_profile.full_name,
		'kta_number', v_profile.kta_number,
		'headline', v_profile.headline,
		'bio', v_profile.bio,
		'domicile', v_profile.domicile,
		'specializations', v_profile.specializations,
		'target_age_groups', v_profile.target_age_groups,
		'license_level', v_license_level,
		'experiences', coalesce((
			SELECT jsonb_agg(jsonb_build_object(
				'id', experience.id,
				'organization_name', experience.organization_name,
				'role_title', experience.role_title,
				'age_group', experience.age_group,
				'start_year', experience.start_year,
				'end_year', experience.end_year,
				'is_current', experience.is_current,
				'achievements', experience.achievements
			) ORDER BY experience.start_year DESC, experience.created_at DESC)
			FROM public.coach_experiences AS experience
			WHERE experience.coach_user_id = v_profile.coach_user_id
		), '[]'::jsonb),
		'achievements', coalesce((
			SELECT jsonb_agg(jsonb_build_object(
				'id', achievement.id,
				'title', achievement.title,
				'year', achievement.year,
				'description', achievement.description
			) ORDER BY achievement.year DESC, achievement.created_at DESC)
			FROM public.coach_achievements AS achievement
			WHERE achievement.coach_user_id = v_profile.coach_user_id
		), '[]'::jsonb)
	) INTO result;

	RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_coach_cv(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_coach_cv(text) TO anon, authenticated;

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
	v_cv_snapshot jsonb;
	v_application_snapshot text;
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
		SELECT 1 FROM public.disciplinary_sanctions AS sanction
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
		AND status = 'verified'
		AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)
	ORDER BY verified_at DESC NULLS LAST, created_at DESC
	LIMIT 1;
	IF NULLIF(v_license_level, '') IS NULL THEN
		RAISE EXCEPTION 'Lisensi kepelatihan terverifikasi wajib tersedia'
			USING ERRCODE = '42501';
	END IF;

	SELECT jsonb_build_object(
		'headline', v_profile.headline,
		'bio', v_profile.bio,
		'domicile', v_profile.domicile,
		'specializations', v_profile.specializations,
		'target_age_groups', v_profile.target_age_groups,
		'experiences', coalesce((
			SELECT jsonb_agg(jsonb_build_object(
				'organization_name', experience.organization_name,
				'role_title', experience.role_title,
				'age_group', experience.age_group,
				'start_year', experience.start_year,
				'end_year', experience.end_year,
				'is_current', experience.is_current,
				'achievements', experience.achievements
			) ORDER BY experience.start_year DESC, experience.created_at DESC)
			FROM public.coach_experiences AS experience
			WHERE experience.coach_user_id = v_user_id
		), '[]'::jsonb),
		'achievements', coalesce((
			SELECT jsonb_agg(jsonb_build_object(
				'title', achievement.title,
				'year', achievement.year,
				'description', achievement.description
			) ORDER BY achievement.year DESC, achievement.created_at DESC)
			FROM public.coach_achievements AS achievement
			WHERE achievement.coach_user_id = v_user_id
		), '[]'::jsonb)
	) INTO v_cv_snapshot;

	v_application_snapshot := concat_ws(E'\n\n',
		'CV SNAPSHOT: ' || jsonb_pretty(v_cv_snapshot),
		'KTA APSSI: ' || v_profile.kta_number,
		'Lisensi verified: ' || v_license_level,
		NULLIF(btrim(_portfolio_summary), '')
	);

	INSERT INTO public.coach_job_applications (
		job_id, coach_user_id, kta_profile_id, applied_license_level,
		cover_letter, portfolio_summary, status
	) VALUES (
		_job_id, v_user_id, v_profile.id, v_license_level,
		btrim(_cover_letter), v_application_snapshot, 'submitted'
	)
	ON CONFLICT (job_id, coach_user_id) DO NOTHING
	RETURNING id INTO v_application_id;

	IF v_application_id IS NULL THEN
		RAISE EXCEPTION 'Anda sudah melamar lowongan ini' USING ERRCODE = '23505';
	END IF;

	RETURN jsonb_build_object('success', true, 'application_id', v_application_id);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_coach_job(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_coach_job(uuid, text, text) TO authenticated;
