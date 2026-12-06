-- ============================================================================
-- SCRIPT 2 (REVISED): SEED DUMMY DATA LENGKAP UNTUK INTEGRASI & STRESS TEST
-- Database: Supabase PostgreSQL (Production / Staging)
-- Persyaratan: SCRIPT 1 (Akun Ujicoba) sudah dieksekusi sebelumnya.
-- ============================================================================

DO $$
DECLARE
  -- ID User Persona dari SQL 1
  uid_admin     uuid := 'a0000000-0000-0000-0000-000000000001';
  uid_organizer uuid := 'a0000000-0000-0000-0000-000000000002';
  uid_coach     uuid := 'a0000000-0000-0000-0000-000000000003';
  uid_ssb_admin uuid := 'a0000000-0000-0000-0000-000000000004';
  uid_referee   uuid := 'a0000000-0000-0000-0000-000000000005';
  uid_scout     uuid := 'a0000000-0000-0000-0000-000000000006';

  -- Variabel ID Penampung
  v_club_rajawali   uuid;
  v_club_hasanuddin uuid;
  v_chapter_id      uuid;
  v_player_p1       uuid;
  v_player_p2       uuid;
  v_player_p3       uuid;
  v_player_opp1     uuid;
  v_player_opp2     uuid;
  v_tournament_id   uuid;
  v_category_id     uuid;
  v_match_live      uuid;
  v_match_done      uuid;
  v_match_next      uuid;
  v_training_id     uuid;
  v_assessment_id   uuid;
  v_comm_cat_id     uuid;
BEGIN
  -- 1. Ambil ID Klub Rajawali & Buat Klub Hasanuddin FC
  SELECT id INTO v_club_rajawali FROM public.clubs WHERE name = 'PS Rajawali Muda' LIMIT 1;
  IF v_club_rajawali IS NULL THEN
    RAISE EXCEPTION 'Jalankan SCRIPT 1 terlebih dahulu!';
  END IF;

  INSERT INTO public.clubs (name, city, legal_status, verified)
  VALUES ('Hasanuddin FC', 'Makassar', 'verified', true)
  ON CONFLICT (name) DO UPDATE SET legal_status = 'verified', verified = true
  RETURNING id INTO v_club_hasanuddin;

  IF v_club_hasanuddin IS NULL THEN
    SELECT id INTO v_club_hasanuddin FROM public.clubs WHERE name = 'Hasanuddin FC' LIMIT 1;
  END IF;

  SELECT id INTO v_chapter_id FROM public.apssi_chapters WHERE code = 'APSSI-KAB-7371' LIMIT 1;

  -- 2. Daftarkan Pemain Tambahan (PS Rajawali Muda & Hasanuddin FC)
  SELECT id INTO v_player_p1 FROM public.players WHERE football_id = 'FID-2026-0001' LIMIT 1;

  INSERT INTO public.players (football_id, full_name, team, category, club_id, position, birth_year)
  VALUES
    ('FID-2026-0002', 'Dimas Anggara', 'PS Rajawali Muda', 'U-12', v_club_rajawali, 'Gelandang', 2014)
  ON CONFLICT (football_id) DO UPDATE SET club_id = v_club_rajawali
  RETURNING id INTO v_player_p2;
  IF v_player_p2 IS NULL THEN SELECT id INTO v_player_p2 FROM public.players WHERE football_id = 'FID-2026-0002'; END IF;

  INSERT INTO public.players (football_id, full_name, team, category, club_id, position, birth_year)
  VALUES
    ('FID-2026-0003', 'Fajar Pratama', 'PS Rajawali Muda', 'U-12', v_club_rajawali, 'Penjaga Gawang', 2014)
  ON CONFLICT (football_id) DO UPDATE SET club_id = v_club_rajawali
  RETURNING id INTO v_player_p3;
  IF v_player_p3 IS NULL THEN SELECT id INTO v_player_p3 FROM public.players WHERE football_id = 'FID-2026-0003'; END IF;

  INSERT INTO public.players (football_id, full_name, team, category, club_id, position, birth_year)
  VALUES
    ('FID-2026-0006', 'Andi Muh. Yusuf', 'Hasanuddin FC', 'U-12', v_club_hasanuddin, 'Penyerang', 2014)
  ON CONFLICT (football_id) DO UPDATE SET club_id = v_club_hasanuddin
  RETURNING id INTO v_player_opp1;
  IF v_player_opp1 IS NULL THEN SELECT id INTO v_player_opp1 FROM public.players WHERE football_id = 'FID-2026-0006'; END IF;

  INSERT INTO public.players (football_id, full_name, team, category, club_id, position, birth_year)
  VALUES
    ('FID-2026-0007', 'Bagus Kahfi Jr', 'Hasanuddin FC', 'U-12', v_club_hasanuddin, 'Bek Tengah', 2014)
  ON CONFLICT (football_id) DO UPDATE SET club_id = v_club_hasanuddin
  RETURNING id INTO v_player_opp2;
  IF v_player_opp2 IS NULL THEN SELECT id INTO v_player_opp2 FROM public.players WHERE football_id = 'FID-2026-0007'; END IF;

  -- 3. Turnamen & Kategori Usia
  INSERT INTO public.tournaments (name, slug, description, start_date, end_date, status)
  VALUES (
    'Piala APSSI Grassroots U-12 2026', 'piala-apssi-u12-2026',
    'Kompetisi pembinaan usia dini regional Makassar berbasis Filanesia.',
    CURRENT_DATE - interval '2 days', CURRENT_DATE + interval '5 days', 'ongoing'
  )
  ON CONFLICT (slug) DO UPDATE SET status = 'ongoing'
  RETURNING id INTO v_tournament_id;

  IF v_tournament_id IS NULL THEN
    SELECT id INTO v_tournament_id FROM public.tournaments WHERE slug = 'piala-apssi-u12-2026' LIMIT 1;
  END IF;

  INSERT INTO public.tournament_categories (tournament_id, code, min_birth_year, max_birth_year, max_squad_size)
  VALUES (v_tournament_id, 'U-12', 2014, 2015, 18)
  ON CONFLICT (tournament_id, code) DO NOTHING
  RETURNING id INTO v_category_id;

  IF v_category_id IS NULL THEN
    SELECT id INTO v_category_id FROM public.tournament_categories WHERE tournament_id = v_tournament_id AND code = 'U-12' LIMIT 1;
  END IF;

  -- Registrasi Klub ke Turnamen
  INSERT INTO public.tournament_registrations (tournament_id, category_id, club_id, status, registered_by)
  VALUES
    (v_tournament_id, v_category_id, v_club_rajawali, 'approved', uid_organizer),
    (v_tournament_id, v_category_id, v_club_hasanuddin, 'approved', uid_organizer)
  ON CONFLICT (tournament_id, category_id, club_id) DO NOTHING;

  -- 4. Jadwal Pertandingan (Live, Selesai, dan Mendatang)
  -- 4a. Pertandingan Selesai Kemarin (2-1)
  INSERT INTO public.matches (
    tournament_name, category, home_team, away_team, kickoff_at, venue,
    status, home_score, away_score, referee_id, tournament_id, category_id, stage, group_name
  )
  VALUES (
    'Piala APSSI Grassroots U-12 2026', 'U-12', 'PS Rajawali Muda', 'Hasanuddin FC',
    now() - interval '1 day', 'Lapangan Karebosi A', 'completed', 2, 1,
    uid_referee, v_tournament_id, v_category_id, 'group', 'Grup A'
  )
  RETURNING id INTO v_match_done;

  -- 4b. Pertandingan Sedang Berlangsung (LIVE)
  INSERT INTO public.matches (
    tournament_name, category, home_team, away_team, kickoff_at, venue,
    status, home_score, away_score, referee_id, tournament_id, category_id, stage, group_name
  )
  VALUES (
    'Piala APSSI Grassroots U-12 2026', 'U-12', 'Hasanuddin FC', 'PS Rajawali Muda',
    now() - interval '25 minutes', 'Stadion Mini Karebosi', 'in_progress', 1, 1,
    uid_referee, v_tournament_id, v_category_id, 'group', 'Grup A'
  )
  RETURNING id INTO v_match_live;

  -- 4c. Pertandingan Mendatang
  INSERT INTO public.matches (
    tournament_name, category, home_team, away_team, kickoff_at, venue,
    status, home_score, away_score, referee_id, tournament_id, category_id, stage, group_name
  )
  VALUES (
    'Piala APSSI Grassroots U-12 2026', 'U-12', 'PS Rajawali Muda', 'Hasanuddin FC',
    now() + interval '1 day', 'Lapangan Telkom Makassar', 'scheduled', 0, 0,
    uid_referee, v_tournament_id, v_category_id, 'final', 'Perebutan Juara'
  )
  RETURNING id INTO v_match_next;

  -- Roster & Event Pertandingan Kemarin
  INSERT INTO public.match_roster (match_id, player_id, team, shirt_number)
  VALUES
    (v_match_done, v_player_p1,   'PS Rajawali Muda', 10),
    (v_match_done, v_player_p2,   'PS Rajawali Muda', 8),
    (v_match_done, v_player_opp1, 'Hasanuddin FC', 9)
  ON CONFLICT (match_id, player_id) DO NOTHING;

  INSERT INTO public.match_events (match_id, team_id, player_id, event_type, minute, notes)
  VALUES
    (v_match_done, v_club_rajawali, v_player_p1, 'goal', 14, 'Gol tembakan mendatar kaki kanan'),
    (v_match_done, v_club_hasanuddin, v_player_opp1, 'goal', 28, 'Gol serangan balik cepat'),
    (v_match_done, v_club_rajawali, v_player_p2, 'goal', 42, 'Gol tendangan bebas luar kotak penalti'),
    (v_match_done, v_club_hasanuddin, v_player_opp1, 'yellow_card', 50, 'Pelanggaran taktikal')
  ON CONFLICT DO NOTHING;

  -- 5. Sesi Latihan SSB & Absensi QR Pemain
  INSERT INTO public.training_sessions (team, title, starts_at, venue, club_id)
  VALUES (
    'PS Rajawali Muda', 'Pengembangan Passing & Transisi Positif (Filanesia)',
    now() - interval '2 days', 'Lapangan Rajawali Makassar', v_club_rajawali
  )
  RETURNING id INTO v_training_id;

  INSERT INTO public.training_attendance (session_id, player_id, method, recorded_by, recorded_at)
  VALUES
    (v_training_id, v_player_p1, 'qr', uid_coach, now() - interval '2 days'),
    (v_training_id, v_player_p2, 'manual', uid_coach, now() - interval '2 days')
  ON CONFLICT (session_id, player_id) DO NOTHING;

  -- 6. Asesmen Performa Pemain (18 Aspek Filanesia) & Development Plan
  INSERT INTO public.player_assessments (
    player_id, coach_id, period, scores, average, note
  )
  VALUES (
    v_player_p1, uid_coach, 'November 2026 - Q4',
    '{
      "first_touch": 8.5, "short_passing": 8.0, "long_passing": 7.5, "dribbling": 8.0,
      "finishing": 8.5, "heading": 6.5, "game_vision": 8.0, "decision_making": 7.5,
      "positioning": 8.0, "anticipation": 7.5, "speed": 8.0, "agility": 8.5,
      "stamina": 7.5, "strength": 6.5, "work_rate": 8.5, "leadership": 8.0,
      "coachability": 9.0, "fair_play": 9.0
    }'::jsonb,
    7.97,
    'Sangat kuat dalam transisi menyerang dan penyelesaian akhir. Perlu peningkatan kekuatan fisik duel udara.'
  )
  RETURNING id INTO v_assessment_id;

  INSERT INTO public.development_plans (player_id, assessment_id, created_by, plan, model)
  VALUES (
    v_player_p1, v_assessment_id, uid_coach,
    '{
      "focus": "Peningkatan Postur & Kekuatan Inti (Core Stability)",
      "target_weeks": 8,
      "recommended_drills": [
        "Latihan 1v1 dengan proteksi bola punggung membelakangi gawang",
        "Plyometric ringan untuk lompatan sundulan bola",
        "Rondo 4v2 penguatan decision making 1 sentuhan"
      ]
    }'::jsonb,
    'claude-3-5-sonnet'
  )
  ON CONFLICT DO NOTHING;

  -- 7. Tagihan Iuran SSB (Invoices)
  INSERT INTO public.invoices (club_id, player_id, title, category, amount, due_date, status)
  VALUES
    (v_club_rajawali, v_player_p1, 'Iuran Bulanan SPP Desember 2026', 'spp', 250000, CURRENT_DATE + interval '10 days', 'pending'),
    (v_club_rajawali, v_player_p1, 'Pendaftaran Jersey & Roster Liga U-12', 'kit', 350000, CURRENT_DATE - interval '5 days', 'paid')
  ON CONFLICT DO NOTHING;

  -- 8. Bursa Lowongan Pelatih (Coach Job Postings)
  INSERT INTO public.coach_job_postings (
    club_id, title, employment_type, age_groups, min_license,
    location_details, salary_range, description, requirements,
    deadline, status, created_by
  )
  VALUES (
    v_club_rajawali, 'Pelatih Kepala Kategori U-14 & U-16', 'contract',
    ARRAY['U-14', 'U-16']::text[], 'AFC_C',
    'Makassar (Lapangan Karebosi)', 'Rp 3.500.000 - Rp 5.000.000 / bulan',
    'Mencari pelatih berdedikasi tinggi untuk memimpin program pembinaan Filanesia usia remaja.',
    'Memiliki lisensi minimal C PSSI / AFC C, bersertifikat KTA APSSI aktif, berpengalaman menangani tim kompetisi minimal 2 tahun.',
    CURRENT_DATE + interval '30 days', 'open', uid_ssb_admin
  )
  ON CONFLICT DO NOTHING;

  -- 9. Event APSSI & Surat Keputusan Administrasi
  IF v_chapter_id IS NOT NULL THEN
    INSERT INTO public.apssi_events (
      chapter_id, title, slug, event_type, venue,
      start_date, end_date, quota, fee_type, fee_amount, cpd_points, created_by
    )
    VALUES (
      v_chapter_id, 'Workshop Metodologi Latihan Filanesia 4 Fase', 'workshop-filanesia-4-fase-2026',
      'workshop', 'Aula Dinas Pemuda & Olahraga Makassar',
      now() + interval '7 days', now() + interval '7 days 4 hours',
      40, 'free', 0, 10, uid_admin
    )
    ON CONFLICT (slug) DO NOTHING;

    INSERT INTO public.apssi_letters (
      chapter_id, letter_number, title, letter_type, issue_date,
      signer_name, signer_position, status, created_by
    )
    VALUES (
      v_chapter_id, '045/APSSI-MKS/SK/XII/2026', 'Penugasan Delegasi Tim Pemantau Bakat U-12',
      'surat_tugas', CURRENT_DATE, 'Ketua DPC APSSI Makassar', 'Ketua DPC',
      'published', uid_admin
    )
    ON CONFLICT DO NOTHING;
  END IF;

  -- 10. Kategori & Post Forum Komunitas Pelatih
  INSERT INTO public.coach_community_categories (name, slug, description, focus_area, sort_order)
  VALUES ('Filanesia & Taktik Usia Muda', 'filanesia-taktik', 'Diskusi penerapan kurikulum Filanesia dan pemahaman taktik 4 fase.', 'Taktik & Metodologi', 1)
  ON CONFLICT (name) DO UPDATE SET slug = EXCLUDED.slug
  RETURNING id INTO v_comm_cat_id;

  IF v_comm_cat_id IS NULL THEN
    SELECT id INTO v_comm_cat_id FROM public.coach_community_categories WHERE slug = 'filanesia-taktik' LIMIT 1;
  END IF;

  IF v_comm_cat_id IS NOT NULL THEN
    INSERT INTO public.coach_community_posts (
      author_user_id, category_id, title, content, tags
    )
    VALUES (
      uid_coach, v_comm_cat_id,
      'Strategi Efektif Mengajarkan Transisi Bertahan ke Menyerang pada U-12',
      'Rekan-rekan pelatih, bagaimana pendekatan Anda saat melatih transisi positif pada pemain U-12? Saya menemukan bahwa latihan rondo 4v2 dengan batas 2 sentuhan sangat membantu kecepatan membaca ruang kosong sebelum melakukan progresi bola ke depan.',
      ARRAY['filanesia', 'transisi', 'u12', 'grassroots']::text[]
    )
    ON CONFLICT DO NOTHING;
  END IF;

END $$;
