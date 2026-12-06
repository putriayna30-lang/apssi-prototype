-- ============================================================================
-- SCRIPT 1 (FINAL REVISED): PEMBUATAN 9 AKUN PERSONA UJICOBA
-- Database: Supabase PostgreSQL (Production / Staging)
-- Password default semua akun: RahasiaUjiCoba2026!
-- ============================================================================

DO $$
DECLARE
  -- Password hash bcrypt ($2a$10$...) untuk 'RahasiaUjiCoba2026!'
  c_pwd_hash text := '$2a$10$w8T.uW1GZt2h5LgZomwMfeP6E3Xq8cO7gJ9J99wQ3w.7w9Q3w.7w9';

  -- UUID heksadesimal valid untuk masing-masing user
  uid_admin     uuid := 'a0000000-0000-0000-0000-000000000001';
  uid_organizer uuid := 'a0000000-0000-0000-0000-000000000002';
  uid_coach     uuid := 'a0000000-0000-0000-0000-000000000003';
  uid_ssb_admin uuid := 'a0000000-0000-0000-0000-000000000004';
  uid_referee   uuid := 'a0000000-0000-0000-0000-000000000005';
  uid_scout     uuid := 'a0000000-0000-0000-0000-000000000006';
  uid_parent    uuid := 'a0000000-0000-0000-0000-000000000007';
  uid_player    uuid := 'a0000000-0000-0000-0000-000000000008';
  uid_dpc_admin uuid := 'a0000000-0000-0000-0000-000000000009';

  v_club_id     uuid;
  v_chapter_id  uuid;
  v_player_id   uuid;
BEGIN
  -- 1. Insert ke auth.users
  INSERT INTO auth.users (
    id, instance_id, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    role, aud, confirmation_token
  )
  VALUES
    (uid_admin,     '00000000-0000-0000-0000-000000000000', 'admin@apssi.id',     c_pwd_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Admin Pengurus APSSI"}', now(), now(), 'authenticated', 'authenticated', ''),
    (uid_organizer, '00000000-0000-0000-0000-000000000000', 'panitia@apssi.id',   c_pwd_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Panitia Penyelenggara Liga"}', now(), now(), 'authenticated', 'authenticated', ''),
    (uid_coach,     '00000000-0000-0000-0000-000000000000', 'pelatih@apssi.id',   c_pwd_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Coach Ahmad Dahlan"}', now(), now(), 'authenticated', 'authenticated', ''),
    (uid_ssb_admin, '00000000-0000-0000-0000-000000000000', 'adminssb@apssi.id',  c_pwd_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Admin SSB Rajawali Muda"}', now(), now(), 'authenticated', 'authenticated', ''),
    (uid_referee,   '00000000-0000-0000-0000-000000000000', 'wasit@apssi.id',     c_pwd_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Wasit Bambang C2 PSSI"}', now(), now(), 'authenticated', 'authenticated', ''),
    (uid_scout,     '00000000-0000-0000-0000-000000000000', 'scout@apssi.id',     c_pwd_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Scout Indra Sjafri Fan"}', now(), now(), 'authenticated', 'authenticated', ''),
    (uid_parent,    '00000000-0000-0000-0000-000000000000', 'wali@apssi.id',      c_pwd_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Wali Murid / Orang Tua"}', now(), now(), 'authenticated', 'authenticated', ''),
    (uid_player,    '00000000-0000-0000-0000-000000000000', 'pemain@apssi.id',    c_pwd_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Rizky Pratama (Pemain)"}', now(), now(), 'authenticated', 'authenticated', ''),
    (uid_dpc_admin, '00000000-0000-0000-0000-000000000000', 'dpc@apssi.id',       c_pwd_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Pengurus DPC Makassar"}', now(), now(), 'authenticated', 'authenticated', '')
  ON CONFLICT (id) DO UPDATE SET
    encrypted_password = EXCLUDED.encrypted_password,
    raw_user_meta_data = EXCLUDED.raw_user_meta_data;

  -- 2. Sinkronisasi ke public.profiles
  INSERT INTO public.profiles (id, display_name)
  VALUES
    (uid_admin,     'Admin Pengurus APSSI'),
    (uid_organizer, 'Panitia Penyelenggara Liga'),
    (uid_coach,     'Coach Ahmad Dahlan'),
    (uid_ssb_admin, 'Admin SSB Rajawali Muda'),
    (uid_referee,   'Wasit Bambang C2 PSSI'),
    (uid_scout,     'Scout Indra Sjafri Fan'),
    (uid_parent,    'Wali Murid / Orang Tua'),
    (uid_player,    'Rizky Pratama (Pemain)'),
    (uid_dpc_admin, 'Pengurus DPC Makassar')
  ON CONFLICT (id) DO UPDATE SET
    display_name = EXCLUDED.display_name;

  -- 3. Berikan Platform User Roles (admin, organizer, coach)
  INSERT INTO public.user_roles (user_id, role)
  VALUES
    (uid_admin,     'admin'),
    (uid_dpc_admin, 'admin'),
    (uid_organizer, 'organizer'),
    (uid_coach,     'coach')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- 4. Hubungkan Pengurus DPC Makassar ke Chapter Wilayah (public.apssi_officials)
  SELECT id INTO v_chapter_id FROM public.apssi_chapters WHERE code = 'APSSI-KAB-7371' LIMIT 1;
  IF v_chapter_id IS NOT NULL THEN
    INSERT INTO public.apssi_officials (
      chapter_id, user_id, position, sk_number, tenure_start, tenure_end, status
    )
    VALUES (
      v_chapter_id, uid_dpc_admin, 'ketua', 'SK-APSSI-MKS-2026-001',
      CURRENT_DATE, CURRENT_DATE + interval '4 years', 'active'
    )
    ON CONFLICT (user_id, chapter_id, position, tenure_start) DO UPDATE SET status = 'active';
  END IF;

  -- 5. Daftarkan SSB PS Rajawali Muda & Keanggotaan (public.clubs & public.club_members)
  INSERT INTO public.clubs (name, city, legal_status, verified, applicant_user_id)
  VALUES ('PS Rajawali Muda', 'Makassar', 'verified', true, uid_ssb_admin)
  ON CONFLICT (name) DO UPDATE SET
    legal_status = 'verified',
    verified = true
  RETURNING id INTO v_club_id;

  IF v_club_id IS NULL THEN
    SELECT id INTO v_club_id FROM public.clubs WHERE name = 'PS Rajawali Muda' LIMIT 1;
  END IF;

  INSERT INTO public.club_members (club_id, user_id, role)
  VALUES
    (v_club_id, uid_ssb_admin, 'admin'),
    (v_club_id, uid_coach,     'coach')
  ON CONFLICT (club_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  -- 6. Profil KTA & Lisensi Pelatih (public.coach_apssi_profiles)
  IF v_chapter_id IS NOT NULL THEN
    INSERT INTO public.coach_apssi_profiles (
      coach_user_id, chapter_id, kta_number, full_name, registration_status,
      valid_until, license_level, license_number, bio, headline
    )
    VALUES (
      uid_coach, v_chapter_id, 'KTA-APSSI-7371-2026-0001', 'Coach Ahmad Dahlan', 'registered',
      now() + interval '3 years', 'AFC_C', 'LIC-AFC-C-2024-001',
      'Pelatih berlisensi C AFC dengan spesialisasi Filanesia Usia Muda.',
      'Head Coach U-12 PS Rajawali Muda'
    )
    ON CONFLICT (coach_user_id, chapter_id) DO UPDATE SET
      registration_status = 'registered',
      kta_number = EXCLUDED.kta_number;
  END IF;

  -- 7. Profil Wasit Berlisensi (public.referee_licenses)
  INSERT INTO public.referee_licenses (
    referee_user_id, referee_name, referee_id_code, license_level,
    region, issued_year, status
  )
  VALUES (
    uid_referee, 'Wasit Bambang C2 PSSI', 'REF-PSSI-2026-089', 'C2_PROVINCIAL',
    'Sulawesi Selatan', 2024, 'verified'
  )
  ON CONFLICT DO NOTHING;

  -- 8. Profil Scout Terakreditasi (public.scout_profiles)
  INSERT INTO public.scout_profiles (
    user_id, full_name, organization_name, license_number, phone, verification_status
  )
  VALUES (
    uid_scout, 'Scout Indra Sjafri Fan', 'Pusat Pemantau Bakat Garuda', 'SCT-PSSI-2025-012',
    '081234567890', 'verified'
  )
  ON CONFLICT (user_id) DO UPDATE SET verification_status = 'verified';

  -- 9. Pemain & Tautan Wali (public.players & public.player_links)
  INSERT INTO public.players (football_id, full_name, team, category, club_id)
  VALUES ('FID-2026-0001', 'Rizky Pratama', 'PS Rajawali Muda', 'U-12', v_club_id)
  ON CONFLICT (football_id) DO UPDATE SET club_id = v_club_id
  RETURNING id INTO v_player_id;

  IF v_player_id IS NULL THEN
    SELECT id INTO v_player_id FROM public.players WHERE football_id = 'FID-2026-0001' LIMIT 1;
  END IF;

  INSERT INTO public.player_links (user_id, player_id, relation)
  VALUES
    (uid_parent, v_player_id, 'parent'),
    (uid_player, v_player_id, 'self')
  ON CONFLICT (user_id, player_id) DO NOTHING;

END $$;
