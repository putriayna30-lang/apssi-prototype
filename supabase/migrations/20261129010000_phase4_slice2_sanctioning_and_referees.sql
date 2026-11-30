ALTER TABLE public.tournaments
	ADD COLUMN sanction_status text NOT NULL DEFAULT 'draft'
		CHECK (sanction_status IN ('draft', 'submitted', 'approved', 'rejected')),
	ADD COLUMN sanction_number text DEFAULT NULL,
	ADD COLUMN sanction_letter_url text DEFAULT NULL,
	ADD COLUMN sanctioned_at timestamptz DEFAULT NULL,
	ADD COLUMN sanctioned_by uuid DEFAULT NULL,
	ADD COLUMN rejection_reason text DEFAULT NULL;

UPDATE public.tournaments
SET sanction_status = 'approved',
	sanction_number = CASE
		WHEN status IN ('open_registration', 'ongoing', 'completed')
			THEN 'REK-PSSI-LEGACY/' || upper(substr(replace(id::text, '-', ''), 1, 8))
		ELSE NULL
	END,
	sanctioned_at = CASE
		WHEN status IN ('open_registration', 'ongoing', 'completed') THEN now()
		ELSE NULL
	END;

CREATE INDEX tournaments_sanction_status_idx
	ON public.tournaments (sanction_status);

CREATE OR REPLACE FUNCTION public.guard_tournament_sanction_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_is_admin boolean := coalesce(
		public.has_role(auth.uid(), 'admin'::public.app_role), false
	);
BEGIN
	IF v_is_admin THEN
		RETURN NEW;
	END IF;

	IF TG_OP = 'INSERT' THEN
		IF NEW.sanction_status <> 'draft'
			OR NEW.sanction_number IS NOT NULL
			OR NEW.sanction_letter_url IS NOT NULL
			OR NEW.sanctioned_at IS NOT NULL
			OR NEW.sanctioned_by IS NOT NULL
			OR NEW.rejection_reason IS NOT NULL THEN
			RAISE EXCEPTION 'Only association admins may set tournament sanction details'
				USING ERRCODE = '42501';
		END IF;
		RETURN NEW;
	END IF;

	IF NEW.sanction_number IS DISTINCT FROM OLD.sanction_number
		OR NEW.sanction_letter_url IS DISTINCT FROM OLD.sanction_letter_url
		OR NEW.sanctioned_at IS DISTINCT FROM OLD.sanctioned_at
		OR NEW.sanctioned_by IS DISTINCT FROM OLD.sanctioned_by
		OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
		RAISE EXCEPTION 'Only association admins may set tournament sanction details'
			USING ERRCODE = '42501';
	END IF;

	IF NEW.sanction_status IS DISTINCT FROM OLD.sanction_status
		AND NEW.sanction_status <> 'submitted' THEN
		RAISE EXCEPTION 'Organizers may only submit tournament sanctions'
			USING ERRCODE = '42501';
	END IF;

	RETURN NEW;
END;
$$;

CREATE TRIGGER tournaments_guard_sanction_fields
BEFORE INSERT OR UPDATE ON public.tournaments
FOR EACH ROW EXECUTE FUNCTION public.guard_tournament_sanction_fields();

REVOKE ALL ON FUNCTION public.guard_tournament_sanction_fields() FROM PUBLIC, anon, authenticated;

CREATE POLICY "Organizers submit tournament sanctions"
	ON public.tournaments FOR UPDATE TO authenticated
	USING ((SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role)))
	WITH CHECK (
		(SELECT public.has_role((SELECT auth.uid()), 'organizer'::public.app_role))
		AND sanction_status = 'submitted'
	);

CREATE TABLE public.referee_licenses (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	referee_user_id uuid NOT NULL,
	referee_name text NOT NULL,
	referee_id_code text NOT NULL,
	license_level text NOT NULL
		CHECK (license_level IN ('C1_NATIONAL', 'C2_PROVINCIAL', 'C3_DISTRICT', 'GRASSROOTS')),
	region text NOT NULL,
	issued_year integer NOT NULL,
	expiry_date date DEFAULT NULL,
	status text NOT NULL DEFAULT 'pending'
		CHECK (status IN ('pending', 'verified', 'rejected')),
	verified_at timestamptz DEFAULT NULL,
	verified_by uuid DEFAULT NULL,
	rejection_reason text DEFAULT NULL,
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX referee_licenses_status_created_at_idx
	ON public.referee_licenses (status, created_at DESC);
CREATE INDEX referee_licenses_referee_user_id_idx
	ON public.referee_licenses (referee_user_id);

REVOKE ALL ON TABLE public.referee_licenses FROM anon, authenticated;
GRANT SELECT ON TABLE public.referee_licenses TO anon;
GRANT SELECT, INSERT ON TABLE public.referee_licenses TO authenticated;
GRANT UPDATE, DELETE ON TABLE public.referee_licenses TO authenticated;
GRANT ALL ON TABLE public.referee_licenses TO service_role;
ALTER TABLE public.referee_licenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public reads verified referee licenses"
	ON public.referee_licenses FOR SELECT TO anon
	USING (status = 'verified');

CREATE POLICY "Owners and admins read referee licenses"
	ON public.referee_licenses FOR SELECT TO authenticated
	USING (
		referee_user_id = (SELECT auth.uid())
		OR status = 'verified'
		OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
	);

CREATE POLICY "Referees submit their own licenses"
	ON public.referee_licenses FOR INSERT TO authenticated
	WITH CHECK (
		referee_user_id = (SELECT auth.uid())
		AND status = 'pending'
		AND verified_at IS NULL
		AND verified_by IS NULL
		AND rejection_reason IS NULL
	);

CREATE POLICY "Association admins update referee licenses"
	ON public.referee_licenses FOR UPDATE TO authenticated
	USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
	WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Association admins delete referee licenses"
	ON public.referee_licenses FOR DELETE TO authenticated
	USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE OR REPLACE FUNCTION public.review_tournament_sanction(
	p_tournament_id uuid,
	p_status text,
	p_sanction_number text DEFAULT NULL,
	p_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
	IF auth.uid() IS NULL OR NOT coalesce(
		public.has_role(auth.uid(), 'admin'::public.app_role), false
	) THEN
		RAISE EXCEPTION 'Only association admins may review tournament sanctions'
			USING ERRCODE = '42501';
	END IF;

	IF p_status IS NULL OR p_status NOT IN ('approved', 'rejected') THEN
		RAISE EXCEPTION 'Invalid tournament sanction status: %', p_status
			USING ERRCODE = '22023';
	END IF;

	IF p_status = 'approved' AND NULLIF(btrim(p_sanction_number), '') IS NULL THEN
		RAISE EXCEPTION 'A sanction number is required for approval'
			USING ERRCODE = '22023';
	END IF;

	IF p_status = 'rejected' AND NULLIF(btrim(p_reason), '') IS NULL THEN
		RAISE EXCEPTION 'A rejection reason is required'
			USING ERRCODE = '22023';
	END IF;

	UPDATE public.tournaments
	SET sanction_status = p_status,
		sanction_number = CASE WHEN p_status = 'approved' THEN btrim(p_sanction_number) ELSE sanction_number END,
		sanctioned_at = now(),
		sanctioned_by = auth.uid(),
		rejection_reason = CASE WHEN p_status = 'rejected' THEN btrim(p_reason) ELSE NULL END
	WHERE id = p_tournament_id AND sanction_status = 'submitted';

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Tournament not found or sanction is not submitted';
	END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_referee_license(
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
	IF auth.uid() IS NULL OR NOT coalesce(
		public.has_role(auth.uid(), 'admin'::public.app_role), false
	) THEN
		RAISE EXCEPTION 'Only association admins may review referee licenses'
			USING ERRCODE = '42501';
	END IF;

	IF p_status IS NULL OR p_status NOT IN ('verified', 'rejected') THEN
		RAISE EXCEPTION 'Invalid referee license status: %', p_status
			USING ERRCODE = '22023';
	END IF;

	IF p_status = 'rejected' AND NULLIF(btrim(p_reason), '') IS NULL THEN
		RAISE EXCEPTION 'A rejection reason is required'
			USING ERRCODE = '22023';
	END IF;

	UPDATE public.referee_licenses
	SET status = p_status,
		verified_at = now(),
		verified_by = auth.uid(),
		rejection_reason = CASE WHEN p_status = 'rejected' THEN btrim(p_reason) ELSE NULL END
	WHERE id = p_license_id;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'Referee license not found';
	END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_tournament_sanction(uuid, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_referee_license(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_tournament_sanction(uuid, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.review_referee_license(uuid, text, text) TO authenticated, service_role;