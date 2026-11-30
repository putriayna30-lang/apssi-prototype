CREATE TABLE public.apssi_chapters (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	code text NOT NULL UNIQUE,
	name text NOT NULL,
	level text NOT NULL CHECK (level IN ('provinsi', 'kab_kota')),
	parent_id uuid REFERENCES public.apssi_chapters (id) ON DELETE SET NULL,
	city_regency text NOT NULL,
	province text NOT NULL DEFAULT 'Sulawesi Selatan',
	created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE public.apssi_chapters FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.apssi_chapters TO anon, authenticated;
GRANT ALL ON TABLE public.apssi_chapters TO service_role;
ALTER TABLE public.apssi_chapters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read APSSI chapters"
	ON public.apssi_chapters FOR SELECT TO anon, authenticated
	USING (true);

INSERT INTO public.apssi_chapters (code, name, level, city_regency)
VALUES ('APSSI-PROV-73', 'APSSI Provinsi Sulawesi Selatan', 'provinsi', 'Sulawesi Selatan')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
	level = EXCLUDED.level,
	city_regency = EXCLUDED.city_regency,
	parent_id = NULL,
	province = EXCLUDED.province;

INSERT INTO public.apssi_chapters (code, name, level, parent_id, city_regency, province)
SELECT districts.code,
	districts.name,
	'kab_kota',
	province.id,
	districts.city_regency,
	'Sulawesi Selatan'
FROM public.apssi_chapters AS province
CROSS JOIN (VALUES
	('APSSI-KAB-7371', 'APSSI Kota Makassar', 'Kota Makassar'),
	('APSSI-KAB-7306', 'APSSI Kab. Gowa', 'Gowa'),
	('APSSI-KAB-7309', 'APSSI Kab. Maros', 'Maros'),
	('APSSI-KAB-7310', 'APSSI Kab. Pangkajene dan Kepulauan', 'Pangkajene dan Kepulauan'),
	('APSSI-KAB-7311', 'APSSI Kab. Barru', 'Barru'),
	('APSSI-KAB-7308', 'APSSI Kab. Bone', 'Bone'),
	('APSSI-KAB-7312', 'APSSI Kab. Soppeng', 'Soppeng'),
	('APSSI-KAB-7313', 'APSSI Kab. Wajo', 'Wajo'),
	('APSSI-KAB-7302', 'APSSI Kab. Bulukumba', 'Bulukumba'),
	('APSSI-KAB-7303', 'APSSI Kab. Bantaeng', 'Bantaeng'),
	('APSSI-KAB-7304', 'APSSI Kab. Jeneponto', 'Jeneponto'),
	('APSSI-KAB-7305', 'APSSI Kab. Takalar', 'Takalar'),
	('APSSI-KAB-7307', 'APSSI Kab. Sinjai', 'Sinjai'),
	('APSSI-KAB-7301', 'APSSI Kab. Kepulauan Selayar', 'Kepulauan Selayar'),
	('APSSI-KAB-7372', 'APSSI Kota Parepare', 'Kota Parepare'),
	('APSSI-KAB-7315', 'APSSI Kab. Pinrang', 'Pinrang'),
	('APSSI-KAB-7314', 'APSSI Kab. Sidenreng Rappang', 'Sidenreng Rappang'),
	('APSSI-KAB-7316', 'APSSI Kab. Enrekang', 'Enrekang'),
	('APSSI-KAB-7317', 'APSSI Kab. Luwu', 'Luwu'),
	('APSSI-KAB-7322', 'APSSI Kab. Luwu Utara', 'Luwu Utara'),
	('APSSI-KAB-7324', 'APSSI Kab. Luwu Timur', 'Luwu Timur'),
	('APSSI-KAB-7373', 'APSSI Kota Palopo', 'Kota Palopo'),
	('APSSI-KAB-7318', 'APSSI Kab. Tana Toraja', 'Tana Toraja'),
	('APSSI-KAB-7326', 'APSSI Kab. Toraja Utara', 'Toraja Utara')
) AS districts(code, name, city_regency)
WHERE province.code = 'APSSI-PROV-73'
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
	level = EXCLUDED.level,
	parent_id = EXCLUDED.parent_id,
	city_regency = EXCLUDED.city_regency,
	province = EXCLUDED.province;

CREATE TABLE public.coach_apssi_profiles (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	coach_user_id uuid NOT NULL,
	chapter_id uuid NOT NULL REFERENCES public.apssi_chapters (id) ON DELETE RESTRICT,
	kta_number text UNIQUE,
	full_name text NOT NULL,
	registration_status text NOT NULL DEFAULT 'registered'
		CHECK (registration_status IN ('pending', 'registered', 'suspended', 'banned')),
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (coach_user_id, chapter_id)
);

CREATE INDEX coach_apssi_profiles_chapter_status_idx
	ON public.coach_apssi_profiles (chapter_id, registration_status);
CREATE INDEX coach_apssi_profiles_user_id_idx
	ON public.coach_apssi_profiles (coach_user_id);

REVOKE ALL ON TABLE public.coach_apssi_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.coach_apssi_profiles TO authenticated;
GRANT ALL ON TABLE public.coach_apssi_profiles TO service_role;
ALTER TABLE public.coach_apssi_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Coaches and association admins read APSSI profiles"
	ON public.coach_apssi_profiles FOR SELECT TO authenticated
	USING (
		coach_user_id = (SELECT auth.uid())
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	);

CREATE TABLE public.disciplinary_sanctions (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	target_type text NOT NULL CHECK (target_type IN ('coach', 'club')),
	target_id uuid NOT NULL,
	target_name text NOT NULL,
	issuer_org text NOT NULL CHECK (issuer_org IN ('apssi_provinsi', 'apssi_kab_kota', 'association_komdis')),
	violation_category text NOT NULL CHECK (violation_category IN (
		'pencurian_umur',
		'pemalsuan_dokumen',
		'pelanggaran_lisensi',
		'kekerasan_etika',
		'manipulasi_pertandingan',
		'pemain_ilegal',
		'indisipliner_lainnya'
	)),
	sanction_type text NOT NULL CHECK (sanction_type IN ('teguran', 'denda', 'skorsing_sementara', 'banned_permanen')),
	sk_decision_number text NOT NULL,
	start_date date NOT NULL DEFAULT CURRENT_DATE,
	end_date date,
	status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
	reason text NOT NULL,
	revoke_reason text,
	created_by uuid NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	CHECK (end_date IS NULL OR end_date >= start_date),
	CHECK (sanction_type <> 'banned_permanen' OR end_date IS NULL)
);

CREATE INDEX disciplinary_sanctions_target_status_idx
	ON public.disciplinary_sanctions (target_type, target_id, status, start_date DESC);
CREATE INDEX disciplinary_sanctions_status_created_idx
	ON public.disciplinary_sanctions (status, created_at DESC);

REVOKE ALL ON TABLE public.disciplinary_sanctions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.disciplinary_sanctions TO anon, authenticated;
GRANT ALL ON TABLE public.disciplinary_sanctions TO service_role;
ALTER TABLE public.disciplinary_sanctions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public reads disciplinary sanctions"
	ON public.disciplinary_sanctions FOR SELECT TO anon, authenticated
	USING (true);

ALTER TABLE public.clubs
	ADD COLUMN verification_status text NOT NULL DEFAULT 'active'
		CHECK (verification_status IN ('active', 'suspended'));

CREATE OR REPLACE FUNCTION public.sync_club_verification_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
	NEW.verified := (NEW.legal_status = 'verified' AND NEW.verification_status <> 'suspended');
	RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clubs_sync_verification_status ON public.clubs;
CREATE TRIGGER clubs_sync_verification_status
BEFORE INSERT OR UPDATE OF legal_status, verified, verification_status ON public.clubs
FOR EACH ROW EXECUTE FUNCTION public.sync_club_verification_status();

CREATE OR REPLACE FUNCTION public.issue_disciplinary_sanction(
	p_target_type text,
	p_target_id uuid,
	p_target_name text,
	p_issuer_org text,
	p_violation_category text,
	p_sanction_type text,
	p_sk_decision_number text,
	p_reason text,
	p_end_date date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_sanction_id uuid;
BEGIN
	IF auth.uid() IS NULL OR NOT coalesce(
		public.has_role(auth.uid(), 'admin'::public.app_role), false
	) THEN
		RAISE EXCEPTION 'Only association admins may issue disciplinary sanctions'
			USING ERRCODE = '42501';
	END IF;

	IF p_target_type IS NULL OR p_target_type NOT IN ('coach', 'club') THEN
		RAISE EXCEPTION 'Invalid disciplinary target type' USING ERRCODE = '22023';
	END IF;
	IF p_target_id IS NULL OR NULLIF(btrim(p_target_name), '') IS NULL THEN
		RAISE EXCEPTION 'A target ID and name are required' USING ERRCODE = '22023';
	END IF;
	IF NULLIF(btrim(p_sk_decision_number), '') IS NULL OR NULLIF(btrim(p_reason), '') IS NULL THEN
		RAISE EXCEPTION 'A decision number and reason are required' USING ERRCODE = '22023';
	END IF;
	IF p_end_date IS NOT NULL AND p_end_date < CURRENT_DATE THEN
		RAISE EXCEPTION 'Sanction end date cannot be in the past' USING ERRCODE = '22023';
	END IF;
	IF p_target_type = 'club' AND NOT EXISTS (
		SELECT 1 FROM public.clubs WHERE id = p_target_id
	) THEN
		RAISE EXCEPTION 'Target club not found' USING ERRCODE = '22023';
	END IF;

	INSERT INTO public.disciplinary_sanctions (
		target_type, target_id, target_name, issuer_org, violation_category,
		sanction_type, sk_decision_number, end_date, reason, created_by
	)
	VALUES (
		p_target_type, p_target_id, btrim(p_target_name), p_issuer_org, p_violation_category,
		p_sanction_type, btrim(p_sk_decision_number), p_end_date, btrim(p_reason), auth.uid()
	)
	RETURNING id INTO v_sanction_id;

	IF p_target_type = 'coach' AND p_sanction_type IN ('skorsing_sementara', 'banned_permanen') THEN
		UPDATE public.coach_apssi_profiles
		SET registration_status = CASE
			WHEN p_sanction_type = 'banned_permanen' THEN 'banned'
			ELSE 'suspended'
		END,
		updated_at = now()
		WHERE coach_user_id = p_target_id;
	ELSIF p_target_type = 'club'
		AND p_violation_category IN ('pencurian_umur', 'pemalsuan_dokumen') THEN
		UPDATE public.clubs
		SET verification_status = 'suspended'
		WHERE id = p_target_id;
	END IF;

	RETURN v_sanction_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_disciplinary_sanction(
	p_sanction_id uuid,
	p_revoke_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_sanction public.disciplinary_sanctions%ROWTYPE;
BEGIN
	IF auth.uid() IS NULL OR NOT coalesce(
		public.has_role(auth.uid(), 'admin'::public.app_role), false
	) THEN
		RAISE EXCEPTION 'Only association admins may revoke disciplinary sanctions'
			USING ERRCODE = '42501';
	END IF;
	IF NULLIF(btrim(p_revoke_reason), '') IS NULL THEN
		RAISE EXCEPTION 'A revoke reason is required' USING ERRCODE = '22023';
	END IF;

	UPDATE public.disciplinary_sanctions
	SET status = 'revoked',
		revoke_reason = btrim(p_revoke_reason),
		updated_at = now()
	WHERE id = p_sanction_id AND status = 'active'
	RETURNING * INTO v_sanction;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Active disciplinary sanction not found';
	END IF;

	IF v_sanction.target_type = 'coach'
		AND v_sanction.sanction_type IN ('skorsing_sementara', 'banned_permanen')
		AND NOT EXISTS (
			SELECT 1 FROM public.disciplinary_sanctions AS other
			WHERE other.target_type = 'coach'
				AND other.target_id = v_sanction.target_id
				AND other.status = 'active'
				AND (other.end_date IS NULL OR other.end_date >= CURRENT_DATE)
		) THEN
		UPDATE public.coach_apssi_profiles
		SET registration_status = 'registered', updated_at = now()
		WHERE coach_user_id = v_sanction.target_id
			AND registration_status IN ('suspended', 'banned');
	ELSIF v_sanction.target_type = 'club'
		AND v_sanction.violation_category IN ('pencurian_umur', 'pemalsuan_dokumen')
		AND NOT EXISTS (
			SELECT 1 FROM public.disciplinary_sanctions AS other
			WHERE other.target_type = 'club'
				AND other.target_id = v_sanction.target_id
				AND other.status = 'active'
				AND (other.end_date IS NULL OR other.end_date >= CURRENT_DATE)
		) THEN
		UPDATE public.clubs
		SET verification_status = 'active'
		WHERE id = v_sanction.target_id AND verification_status = 'suspended';
	END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.check_entity_ban_status(
	p_target_type text,
	p_target_id uuid
)
RETURNS TABLE (
	is_banned boolean,
	sanction_type text,
	sk_decision_number text,
	violation_category text,
	end_date date
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	IF p_target_type IS NULL OR p_target_type NOT IN ('coach', 'club') OR p_target_id IS NULL THEN
		RAISE EXCEPTION 'Invalid disciplinary target' USING ERRCODE = '22023';
	END IF;

	RETURN QUERY
	SELECT EXISTS (
		SELECT 1 FROM public.disciplinary_sanctions AS active
		WHERE active.target_type = p_target_type
			AND active.target_id = p_target_id
			AND active.status = 'active'
			AND (
				active.sanction_type IN ('skorsing_sementara', 'banned_permanen')
				OR (p_target_type = 'club' AND active.violation_category IN ('pencurian_umur', 'pemalsuan_dokumen'))
			)
			AND (active.end_date IS NULL OR active.end_date >= CURRENT_DATE)
	),
	(SELECT active.sanction_type FROM public.disciplinary_sanctions AS active
		WHERE active.target_type = p_target_type AND active.target_id = p_target_id
			AND active.status = 'active'
			AND (active.sanction_type IN ('skorsing_sementara', 'banned_permanen')
				OR (p_target_type = 'club' AND active.violation_category IN ('pencurian_umur', 'pemalsuan_dokumen')))
			AND (active.end_date IS NULL OR active.end_date >= CURRENT_DATE)
		ORDER BY active.start_date DESC, active.created_at DESC LIMIT 1),
	(SELECT active.sk_decision_number FROM public.disciplinary_sanctions AS active
		WHERE active.target_type = p_target_type AND active.target_id = p_target_id
			AND active.status = 'active'
			AND (active.sanction_type IN ('skorsing_sementara', 'banned_permanen')
				OR (p_target_type = 'club' AND active.violation_category IN ('pencurian_umur', 'pemalsuan_dokumen')))
			AND (active.end_date IS NULL OR active.end_date >= CURRENT_DATE)
		ORDER BY active.start_date DESC, active.created_at DESC LIMIT 1),
	(SELECT active.violation_category FROM public.disciplinary_sanctions AS active
		WHERE active.target_type = p_target_type AND active.target_id = p_target_id
			AND active.status = 'active'
			AND (active.sanction_type IN ('skorsing_sementara', 'banned_permanen')
				OR (p_target_type = 'club' AND active.violation_category IN ('pencurian_umur', 'pemalsuan_dokumen')))
			AND (active.end_date IS NULL OR active.end_date >= CURRENT_DATE)
		ORDER BY active.start_date DESC, active.created_at DESC LIMIT 1),
	(SELECT active.end_date FROM public.disciplinary_sanctions AS active
		WHERE active.target_type = p_target_type AND active.target_id = p_target_id
			AND active.status = 'active'
			AND (active.sanction_type IN ('skorsing_sementara', 'banned_permanen')
				OR (p_target_type = 'club' AND active.violation_category IN ('pencurian_umur', 'pemalsuan_dokumen')))
			AND (active.end_date IS NULL OR active.end_date >= CURRENT_DATE)
		ORDER BY active.start_date DESC, active.created_at DESC LIMIT 1);
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_club_sanction_on_registration()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_sk_number text;
BEGIN
	SELECT s.sk_decision_number INTO v_sk_number
	FROM public.disciplinary_sanctions AS s
	WHERE s.target_type = 'club'
		AND s.target_id = NEW.club_id
		AND s.status = 'active'
		AND (
			s.sanction_type IN ('skorsing_sementara', 'banned_permanen')
			OR s.violation_category IN ('pencurian_umur', 'pemalsuan_dokumen')
		)
		AND (s.end_date IS NULL OR s.end_date >= CURRENT_DATE)
	ORDER BY s.start_date DESC, s.created_at DESC
	LIMIT 1;

	IF v_sk_number IS NOT NULL THEN
		RAISE EXCEPTION 'Club registration blocked by disciplinary sanction %', v_sk_number
			USING ERRCODE = '42501';
	END IF;
	RETURN NEW;
END;
$$;

CREATE TRIGGER tournament_registrations_enforce_club_sanction
BEFORE INSERT ON public.tournament_registrations
FOR EACH ROW EXECUTE FUNCTION public.enforce_club_sanction_on_registration();

CREATE OR REPLACE FUNCTION public.enforce_coach_sanction_on_lineup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_sk_number text;
BEGIN
	IF auth.uid() IS NULL THEN
		RETURN NEW;
	END IF;

	SELECT s.sk_decision_number INTO v_sk_number
	FROM public.disciplinary_sanctions AS s
	WHERE s.target_type = 'coach'
		AND s.target_id = auth.uid()
		AND s.status = 'active'
		AND s.sanction_type IN ('skorsing_sementara', 'banned_permanen')
		AND (s.end_date IS NULL OR s.end_date >= CURRENT_DATE)
	ORDER BY s.start_date DESC, s.created_at DESC
	LIMIT 1;

	IF v_sk_number IS NOT NULL THEN
		RAISE EXCEPTION 'Lineup blocked by coach disciplinary sanction %', v_sk_number
			USING ERRCODE = '42501';
	END IF;
	RETURN NEW;
END;
$$;

CREATE TRIGGER match_lineups_enforce_coach_sanction
BEFORE INSERT OR UPDATE ON public.match_lineups
FOR EACH ROW EXECUTE FUNCTION public.enforce_coach_sanction_on_lineup();

REVOKE ALL ON FUNCTION public.issue_disciplinary_sanction(text, uuid, text, text, text, text, text, text, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_disciplinary_sanction(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.check_entity_ban_status(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_club_sanction_on_registration() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_coach_sanction_on_lineup() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.issue_disciplinary_sanction(text, uuid, text, text, text, text, text, text, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_disciplinary_sanction(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_entity_ban_status(text, uuid) TO anon, authenticated, service_role;