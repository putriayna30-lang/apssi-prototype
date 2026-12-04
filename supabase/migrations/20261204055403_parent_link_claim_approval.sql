CREATE TABLE public.parent_link_claims (
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	claimant_user_id uuid NOT NULL,
	player_id uuid NOT NULL REFERENCES public.players (id) ON DELETE CASCADE,
	status text NOT NULL DEFAULT 'pending'
		CHECK (status IN ('pending', 'approved', 'rejected')),
	review_note text,
	created_at timestamptz NOT NULL DEFAULT now(),
	reviewed_at timestamptz,
	reviewed_by uuid
);

CREATE INDEX parent_link_claims_player_status_idx
	ON public.parent_link_claims (player_id, status, created_at DESC);
CREATE INDEX parent_link_claims_claimant_created_idx
	ON public.parent_link_claims (claimant_user_id, created_at DESC);
CREATE UNIQUE INDEX parent_link_claims_one_pending_per_user_player_idx
	ON public.parent_link_claims (claimant_user_id, player_id)
	WHERE status = 'pending';

ALTER TABLE public.parent_link_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.parent_link_claims FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.parent_link_claims TO authenticated;
GRANT ALL ON TABLE public.parent_link_claims TO service_role;

CREATE POLICY "Users read their own parent link claims"
	ON public.parent_link_claims FOR SELECT TO authenticated
	USING (claimant_user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.request_parent_link_claim(
	p_football_id text,
	p_birth_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_user_id uuid := auth.uid();
	v_player public.players%ROWTYPE;
	v_claim_id uuid;
BEGIN
	IF v_user_id IS NULL THEN
		RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
	END IF;
	IF NULLIF(btrim(p_football_id), '') IS NULL
		OR p_birth_date IS NULL
		OR p_birth_date > CURRENT_DATE
		OR p_birth_date < DATE '1900-01-01' THEN
		RAISE EXCEPTION 'Football ID dan tanggal lahir valid wajib diisi' USING ERRCODE = '22023';
	END IF;

	SELECT * INTO v_player
	FROM public.players AS p
	WHERE upper(btrim(p.football_id)) = upper(btrim(p_football_id))
		AND p.birth_year = EXTRACT(YEAR FROM p_birth_date)::integer;

	IF v_player.id IS NULL THEN
		RAISE EXCEPTION 'Football ID atau tanggal lahir tidak cocok' USING ERRCODE = '22023';
	END IF;

	IF EXISTS (
		SELECT 1 FROM public.player_links AS pl
		WHERE pl.player_id = v_player.id
			AND pl.user_id = v_user_id
			AND pl.relation = 'parent'
	) THEN
		RETURN jsonb_build_object('status', 'linked');
	END IF;

	IF EXISTS (
		SELECT 1 FROM public.player_links AS pl
		WHERE pl.player_id = v_player.id AND pl.user_id = v_user_id
	) THEN
		RAISE EXCEPTION 'Akun ini sudah tertaut dengan peran lain' USING ERRCODE = '23505';
	END IF;

	INSERT INTO public.parent_link_claims (claimant_user_id, player_id)
	VALUES (v_user_id, v_player.id)
	ON CONFLICT DO NOTHING
	RETURNING id INTO v_claim_id;

	IF v_claim_id IS NULL THEN
		SELECT id INTO v_claim_id
		FROM public.parent_link_claims
		WHERE claimant_user_id = v_user_id
			AND player_id = v_player.id
			AND status = 'pending';
	END IF;

	RETURN jsonb_build_object('status', 'pending', 'claim_id', v_claim_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_parent_link_claims()
RETURNS TABLE (
	claim_id uuid,
	player_id uuid,
	status text,
	review_note text,
	created_at timestamptz,
	reviewed_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
	SELECT plc.id, plc.player_id, plc.status, plc.review_note, plc.created_at, plc.reviewed_at
	FROM public.parent_link_claims AS plc
	WHERE plc.claimant_user_id = (SELECT auth.uid())
	ORDER BY plc.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.get_pending_parent_link_claims()
RETURNS TABLE (
	claim_id uuid,
	player_id uuid,
	player_name text,
	football_id text,
	club_id uuid,
	club_name text,
	claimant_user_id uuid,
	created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
	SELECT plc.id, p.id, p.full_name, p.football_id, p.club_id, c.name,
		plc.claimant_user_id, plc.created_at
	FROM public.parent_link_claims AS plc
	JOIN public.players AS p ON p.id = plc.player_id
	JOIN public.clubs AS c ON c.id = p.club_id
	WHERE plc.status = 'pending'
		AND public.is_club_member(p.club_id, 'admin')
	ORDER BY plc.created_at ASC;
$$;

CREATE OR REPLACE FUNCTION public.review_parent_link_claim(
	p_claim_id uuid,
	p_decision text,
	p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
	v_user_id uuid := auth.uid();
	v_claim public.parent_link_claims%ROWTYPE;
	v_club_id uuid;
	v_existing_relation text;
BEGIN
	IF v_user_id IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
		RAISE EXCEPTION 'Autentikasi dan keputusan valid diperlukan' USING ERRCODE = '22023';
	END IF;

	SELECT plc.* INTO v_claim
	FROM public.parent_link_claims AS plc
	WHERE plc.id = p_claim_id
	FOR UPDATE;

	IF v_claim.id IS NULL OR v_claim.status <> 'pending' THEN
		RAISE EXCEPTION 'Permintaan tautan tidak ditemukan atau sudah ditinjau' USING ERRCODE = 'P0002';
	END IF;

	SELECT p.club_id INTO v_club_id
	FROM public.players AS p
	WHERE p.id = v_claim.player_id;
	IF NOT public.is_club_member(v_club_id, 'admin') THEN
		RAISE EXCEPTION 'Hanya admin SSB terkait yang dapat meninjau permintaan' USING ERRCODE = '42501';
	END IF;
	IF p_decision = 'rejected' AND NULLIF(btrim(p_note), '') IS NULL THEN
		RAISE EXCEPTION 'Alasan penolakan wajib diisi' USING ERRCODE = '22023';
	END IF;

	IF p_decision = 'approved' THEN
		INSERT INTO public.player_links (user_id, player_id, relation)
		VALUES (v_claim.claimant_user_id, v_claim.player_id, 'parent')
		ON CONFLICT (user_id, player_id) DO NOTHING;

		SELECT pl.relation INTO v_existing_relation
		FROM public.player_links AS pl
		WHERE pl.user_id = v_claim.claimant_user_id
			AND pl.player_id = v_claim.player_id;
		IF v_existing_relation IS DISTINCT FROM 'parent' THEN
			RAISE EXCEPTION 'Akun pemohon sudah tertaut dengan peran lain' USING ERRCODE = '23505';
		END IF;
	END IF;

	UPDATE public.parent_link_claims
	SET status = p_decision,
		review_note = NULLIF(btrim(p_note), ''),
		reviewed_at = now(),
		reviewed_by = v_user_id
	WHERE id = p_claim_id;
END;
$$;

REVOKE ALL ON FUNCTION public.request_parent_link_claim(text, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_parent_link_claims() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_pending_parent_link_claims() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_parent_link_claim(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_parent_link_claim(text, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_parent_link_claims() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_pending_parent_link_claims() TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_parent_link_claim(uuid, text, text) TO authenticated;
