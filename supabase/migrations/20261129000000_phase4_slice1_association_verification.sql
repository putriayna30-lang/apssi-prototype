ALTER TABLE public.clubs
	ADD COLUMN legal_status text NOT NULL DEFAULT 'unverified'
		CHECK (legal_status IN ('unverified', 'pending', 'verified', 'rejected')),
	ADD COLUMN registration_number text DEFAULT NULL,
	ADD COLUMN document_url text DEFAULT NULL,
	ADD COLUMN verified_at timestamptz DEFAULT NULL,
	ADD COLUMN verified_by uuid DEFAULT NULL,
	ADD COLUMN rejection_reason text DEFAULT NULL;

UPDATE public.clubs
SET legal_status = 'verified'
WHERE verified IS TRUE;

CREATE OR REPLACE FUNCTION public.sync_club_verification_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
	NEW.verified := (NEW.legal_status = 'verified');
	RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_club_verification_status() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER clubs_sync_verification_status
BEFORE INSERT OR UPDATE OF legal_status, verified ON public.clubs
FOR EACH ROW EXECUTE FUNCTION public.sync_club_verification_status();

REVOKE UPDATE ON public.clubs FROM anon, authenticated;
GRANT UPDATE (legal_status, registration_number, document_url) ON public.clubs TO authenticated;

CREATE POLICY "Club admins submit legal verification"
	ON public.clubs FOR UPDATE TO authenticated
	USING ((SELECT public.is_club_member(id, 'admin')))
	WITH CHECK (
		(SELECT public.is_club_member(id, 'admin'))
		AND legal_status = 'pending'
	);

CREATE TABLE public.coach_licenses (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	coach_user_id uuid NOT NULL,
	coach_name text NOT NULL,
	club_id uuid REFERENCES public.clubs (id) ON DELETE SET NULL,
	license_level text NOT NULL
		CHECK (license_level IN ('AFC_PRO', 'AFC_A', 'AFC_B', 'AFC_C', 'PSSI_D', 'GRASSROOTS')),
	license_number text NOT NULL,
	issued_year integer NOT NULL,
	expiry_date date DEFAULT NULL,
	status text NOT NULL DEFAULT 'pending'
		CHECK (status IN ('pending', 'verified', 'rejected')),
	verified_at timestamptz DEFAULT NULL,
	verified_by uuid DEFAULT NULL,
	rejection_reason text DEFAULT NULL,
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX coach_licenses_status_created_at_idx
	ON public.coach_licenses (status, created_at DESC);
CREATE INDEX coach_licenses_coach_user_id_idx
	ON public.coach_licenses (coach_user_id);
CREATE INDEX coach_licenses_club_id_idx
	ON public.coach_licenses (club_id);

REVOKE ALL ON TABLE public.coach_licenses FROM anon, authenticated;
GRANT SELECT, INSERT ON public.coach_licenses TO authenticated;
GRANT ALL ON public.coach_licenses TO service_role;
ALTER TABLE public.coach_licenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Coaches and relevant club members read licenses"
	ON public.coach_licenses FOR SELECT TO authenticated
	USING (
		coach_user_id = (SELECT auth.uid())
		OR (SELECT public.is_club_member(club_id))
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	);

CREATE POLICY "Coaches submit their own licenses"
	ON public.coach_licenses FOR INSERT TO authenticated
	WITH CHECK (
		coach_user_id = (SELECT auth.uid())
		AND status = 'pending'
		AND verified_at IS NULL
		AND verified_by IS NULL
		AND rejection_reason IS NULL
	);

CREATE POLICY "Association admins update coach license reviews"
	ON public.coach_licenses FOR UPDATE TO authenticated
	USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
	WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Association admins delete coach licenses"
	ON public.coach_licenses FOR DELETE TO authenticated
	USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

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
BEGIN
	IF auth.uid() IS NULL OR NOT coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
		RAISE EXCEPTION 'Only association admins may review club verification'
			USING ERRCODE = '42501';
	END IF;

	IF p_status NOT IN ('verified', 'rejected') THEN
		RAISE EXCEPTION 'Invalid club verification review status: %', p_status
			USING ERRCODE = '22023';
	END IF;

	IF p_status = 'rejected' AND NULLIF(btrim(p_reason), '') IS NULL THEN
		RAISE EXCEPTION 'A rejection reason is required'
			USING ERRCODE = '22023';
	END IF;

	UPDATE public.clubs
	SET legal_status = p_status,
		verified = (p_status = 'verified'),
		verified_at = now(),
		verified_by = auth.uid(),
		rejection_reason = CASE WHEN p_status = 'rejected' THEN btrim(p_reason) ELSE NULL END
	WHERE id = p_club_id;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Club not found';
	END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_coach_license(
	p_license_id uuid,
	p_status text,
	p_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	IF auth.uid() IS NULL OR NOT coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
		RAISE EXCEPTION 'Only association admins may review coach licenses'
			USING ERRCODE = '42501';
	END IF;

	IF p_status NOT IN ('verified', 'rejected') THEN
		RAISE EXCEPTION 'Invalid coach license review status: %', p_status
			USING ERRCODE = '22023';
	END IF;

	IF p_status = 'rejected' AND NULLIF(btrim(p_reason), '') IS NULL THEN
		RAISE EXCEPTION 'A rejection reason is required'
			USING ERRCODE = '22023';
	END IF;

	UPDATE public.coach_licenses
	SET status = p_status,
		verified_at = now(),
		verified_by = auth.uid(),
		rejection_reason = CASE WHEN p_status = 'rejected' THEN btrim(p_reason) ELSE NULL END
	WHERE id = p_license_id;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Coach license not found';
	END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_club_verification(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_coach_license(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_club_verification(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.review_coach_license(uuid, text, text) TO authenticated, service_role;