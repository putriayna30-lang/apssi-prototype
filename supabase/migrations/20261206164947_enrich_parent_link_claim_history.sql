DROP FUNCTION public.get_my_parent_link_claims();

CREATE FUNCTION public.get_my_parent_link_claims()
RETURNS TABLE (
	claim_id uuid,
	player_id uuid,
	player_name text,
	football_id text,
	category text,
	club_id uuid,
	club_name text,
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
	SELECT
		plc.id,
		p.id,
		p.full_name,
		p.football_id,
		p.category,
		p.club_id,
		c.name,
		plc.status,
		plc.review_note,
		plc.created_at,
		plc.reviewed_at
	FROM public.parent_link_claims AS plc
	JOIN public.players AS p ON p.id = plc.player_id
	JOIN public.clubs AS c ON c.id = p.club_id
	WHERE plc.claimant_user_id = (SELECT auth.uid())
	ORDER BY plc.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_my_parent_link_claims() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_parent_link_claims() TO authenticated;
