DROP FUNCTION public.get_pending_parent_link_claims();

CREATE FUNCTION public.get_pending_parent_link_claims()
RETURNS TABLE (
	claim_id uuid,
	player_id uuid,
	player_name text,
	football_id text,
	club_id uuid,
	club_name text,
	claimant_user_id uuid,
	claimant_email text,
	created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
	SELECT plc.id, p.id, p.full_name, p.football_id, p.club_id, c.name,
		plc.claimant_user_id, u.email, plc.created_at
	FROM public.parent_link_claims AS plc
	JOIN public.players AS p ON p.id = plc.player_id
	JOIN public.clubs AS c ON c.id = p.club_id
	LEFT JOIN auth.users AS u ON u.id = plc.claimant_user_id
	WHERE plc.status = 'pending'
		AND public.is_club_member(p.club_id, 'admin')
	ORDER BY plc.created_at ASC;
$$;

REVOKE ALL ON FUNCTION public.get_pending_parent_link_claims() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pending_parent_link_claims() TO authenticated;
