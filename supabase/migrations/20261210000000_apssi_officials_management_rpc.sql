CREATE OR REPLACE FUNCTION public.upsert_apssi_official(
  p_chapter_id uuid,
  p_user_id uuid,
  p_position text,
  p_sk_number text,
  p_tenure_start date,
  p_tenure_end date,
  p_status text DEFAULT 'active',
  p_sk_document_url text DEFAULT NULL
)
RETURNS public.apssi_officials
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_official public.apssi_officials;
  v_authorized boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;

  v_authorized := public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.can_manage_apssi_chapter(auth.uid(), p_chapter_id);

  IF NOT v_authorized THEN
    RAISE EXCEPTION 'Anda tidak memiliki wewenang untuk mengangkat pengurus di wilayah ini' USING ERRCODE = '42501';
  END IF;

  IF p_tenure_start IS NULL OR p_tenure_end IS NULL OR p_tenure_end < p_tenure_start THEN
    RAISE EXCEPTION 'Tanggal berakhir masa bakti harus setelah tanggal mulai' USING ERRCODE = '22023';
  END IF;

  IF p_position IS NULL OR p_position NOT IN (
    'ketua', 'wakil_ketua', 'sekretaris', 'bendahara', 'komisi_diklat',
    'komisi_organisasi', 'komisi_disiplin', 'staf_admin'
  ) THEN
    RAISE EXCEPTION 'Posisi jabatan tidak valid' USING ERRCODE = '22023';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('active', 'demisioner', 'revoked') THEN
    RAISE EXCEPTION 'Status kepengurusan tidak valid' USING ERRCODE = '22023';
  END IF;

  IF NULLIF(btrim(p_sk_number), '') IS NULL THEN
    RAISE EXCEPTION 'Nomor SK wajib diisi' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.apssi_officials (
    chapter_id, user_id, position, sk_number,
    tenure_start, tenure_end, status, sk_document_url
  )
  VALUES (
    p_chapter_id, p_user_id, p_position, btrim(p_sk_number),
    p_tenure_start, p_tenure_end, p_status, NULLIF(btrim(p_sk_document_url), '')
  )
  ON CONFLICT (user_id, chapter_id, position, tenure_start)
  DO UPDATE SET
    sk_number = EXCLUDED.sk_number,
    tenure_end = EXCLUDED.tenure_end,
    status = EXCLUDED.status,
    sk_document_url = EXCLUDED.sk_document_url,
    updated_at = now()
  RETURNING * INTO v_official;

  RETURN v_official;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_apssi_official(uuid, uuid, text, text, date, date, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_apssi_official(uuid, uuid, text, text, date, date, text, text)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.search_apssi_official_candidates(
  p_chapter_id uuid,
  p_query text
)
RETURNS TABLE(user_id uuid, display_name text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_query text := btrim(coalesce(p_query, ''));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;

  IF NOT (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.can_manage_apssi_chapter(auth.uid(), p_chapter_id)
  ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki wewenang untuk mencari calon pengurus di wilayah ini' USING ERRCODE = '42501';
  END IF;

  IF length(v_query) < 2 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT profile.id, profile.display_name
  FROM public.profiles AS profile
  JOIN auth.users AS account ON account.id = profile.id
  WHERE NULLIF(btrim(profile.display_name), '') IS NOT NULL
    AND strpos(lower(profile.display_name), lower(v_query)) > 0
  ORDER BY profile.display_name
  LIMIT 20;
END;
$$;

REVOKE ALL ON FUNCTION public.search_apssi_official_candidates(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_apssi_official_candidates(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_verified_clubs_directory()
RETURNS TABLE(
  id uuid,
  name text,
  city text,
  registration_number text,
  contact_name text,
  contact_phone text,
  logo_url text,
  legal_status text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Anda tidak memiliki wewenang untuk mengakses direktori klub' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT club.id, club.name, club.city, club.registration_number,
         club.contact_name, club.contact_phone, club.logo_url, club.legal_status
  FROM public.clubs AS club
  WHERE club.legal_status = 'verified'
  ORDER BY club.name;
END;
$$;

REVOKE ALL ON FUNCTION public.get_verified_clubs_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_verified_clubs_directory() TO authenticated, service_role;