// @ts-nocheck -- raw SQL rows in this DB-only e2e suite are untyped
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import postgres, { type Sql } from "postgres";
import { afterAll, describe, expect, it } from "vitest";

const databaseUrl = process.env.SUPABASE_E2E_DB_URL;
const database = databaseUrl ? postgres(databaseUrl, { max: 1, prepare: false }) : undefined;
const workflowDescribe = databaseUrl ? describe : describe.skip;
const rollbackSignal = Symbol("rollback-e2e-fixture");

type TestSql = Sql;

type AuthUser = { id: string; email: string };
type Club = { id: string; name: string };
type Player = { id: string; footballId: string; passportToken: string };
type Tournament = { id: string; name: string };

async function rollbackFixture(run: (tx: TestSql) => Promise<void>) {
  if (!database) throw new Error("SUPABASE_E2E_DB_URL is required for database workflow tests");
  try {
    await database.begin(async (tx) => {
      await run(tx);
      throw rollbackSignal;
    });
  } catch (error) {
    if (error !== rollbackSignal) throw error;
  }
}

async function createAuthUser(
  tx: TestSql,
  label: string,
  providedEmail?: string,
): Promise<AuthUser> {
  const id = randomUUID();
  const email = providedEmail ?? `e2e-${label}-${id}@example.test`;
  await tx.unsafe(
    `INSERT INTO auth.users (
      id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) VALUES ($1, 'authenticated', 'authenticated', $2, '', now(), $3::jsonb, $4::jsonb, now(), now())`,
    [
      id,
      email,
      JSON.stringify({ provider: "email", providers: ["email"] }),
      JSON.stringify({ full_name: `E2E ${label}` }),
    ],
  );
  return { id, email };
}

async function addRole(tx: TestSql, userId: string, role: "admin" | "organizer") {
  await tx.unsafe(
    "INSERT INTO public.user_roles (user_id, role) VALUES ($1, $2::public.app_role) ON CONFLICT (user_id, role) DO NOTHING",
    [userId, role],
  );
}

async function createClub(tx: TestSql, name: string): Promise<Club> {
  const id = randomUUID();
  await tx.unsafe(
    `INSERT INTO public.clubs (id, name, city, verified, legal_status, verification_status)
     VALUES ($1, $2, 'Makassar', true, 'verified', 'active')`,
    [id, name],
  );
  return { id, name };
}

async function addClubMember(
  tx: TestSql,
  clubId: string,
  userId: string,
  role: "admin" | "coach" | "staff",
) {
  await tx.unsafe("INSERT INTO public.club_members (club_id, user_id, role) VALUES ($1, $2, $3)", [
    clubId,
    userId,
    role,
  ]);
}

async function createPlayer(
  tx: TestSql,
  club: Club,
  fullName: string,
  footballId: string,
  birthYear = 2012,
): Promise<Player> {
  const rows = await tx.unsafe(
    `INSERT INTO public.players (football_id, full_name, team, category, birth_year, position, club_id)
     VALUES ($1, $2, $3, 'U14', $4, 'MF', $5)
     RETURNING id, football_id, passport_token`,
    [footballId, fullName, club.name, birthYear, club.id],
  );
  return {
    id: String(rows[0]!.id),
    footballId: String(rows[0]!.football_id),
    passportToken: String(rows[0]!.passport_token),
  };
}

async function createTournament(tx: TestSql, name: string): Promise<Tournament> {
  const rows = await tx.unsafe(
    `INSERT INTO public.tournaments (
      name, slug, description, start_date, end_date, status
    ) VALUES ($1, $2, 'E2E transaction fixture', CURRENT_DATE + 1, CURRENT_DATE + 14,
      'open_registration')
     RETURNING id, name`,
    [name, `e2e-${randomUUID()}`],
  );
  return { id: String(rows[0]!.id), name: String(rows[0]!.name) };
}

async function submitAndApproveSanction(
  tx: TestSql,
  tournamentId: string,
  organizerId: string,
  associationAdminId: string,
) {
  await asAuthenticated(tx, organizerId, () =>
    tx.unsafe("UPDATE public.tournaments SET sanction_status = 'submitted' WHERE id = $1", [
      tournamentId,
    ]),
  );
  await asAuthenticated(tx, associationAdminId, () =>
    tx.unsafe("SELECT public.review_tournament_sanction($1, 'approved', $2, NULL)", [
      tournamentId,
      `E2E-SANCTION-${randomUUID().slice(0, 8)}`,
    ]),
  );
}

async function createCategory(tx: TestSql, tournamentId: string) {
  const rows = await tx.unsafe(
    `INSERT INTO public.tournament_categories (tournament_id, code, max_birth_year, min_birth_year, max_squad_size)
     VALUES ($1, 'U14', 2012, 2012, 18)
     RETURNING id`,
    [tournamentId],
  );
  return String(rows[0]!.id);
}

async function asAuthenticated<T>(tx: TestSql, userId: string, run: () => Promise<T>): Promise<T> {
  await tx.unsafe("SET LOCAL ROLE authenticated");
  await tx.unsafe(
    "SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
    [userId, JSON.stringify({ sub: userId, role: "authenticated", aud: "authenticated" })],
  );
  try {
    return await run();
  } finally {
    await tx.unsafe("RESET ROLE");
    await tx.unsafe(
      "SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '{}', true)",
    );
  }
}

async function asAnon<T>(tx: TestSql, run: () => Promise<T>): Promise<T> {
  await tx.unsafe("SET LOCAL ROLE anon");
  await tx.unsafe("SELECT set_config('request.jwt.claims', '{\"role\":\"anon\"}', true)");
  try {
    return await run();
  } finally {
    await tx.unsafe("RESET ROLE");
    await tx.unsafe("SELECT set_config('request.jwt.claims', '{}', true)");
  }
}

function jsonObject(value: unknown): Record<string, unknown> {
  return typeof value === "string"
    ? (JSON.parse(value) as Record<string, unknown>)
    : (value as Record<string, unknown>);
}

afterAll(async () => {
  await database?.end();
});

workflowDescribe("staging database E2E workflows (real PostgreSQL, rollback fixtures)", () => {
  it("runs the staging seed twice without creating duplicate operational records", async () => {
    await rollbackFixture(async (tx) => {
      const emailAliases = [
        "association-admin@staging.example.invalid",
        "organizer@staging.example.invalid",
        "rajawali-admin@staging.example.invalid",
        "hasanuddin-admin@staging.example.invalid",
        "referee-c2@staging.example.invalid",
        "referee-c3@staging.example.invalid",
        "coach@staging.example.invalid",
        "scout@staging.example.invalid",
        "parent@staging.example.invalid",
      ];
      for (const [index, email] of emailAliases.entries()) {
        await createAuthUser(tx, `seed-${index}`, email);
      }

      const seedSql = (await readFile("scripts/seed-staging-accounts.sql", "utf8"))
        .replace(/^\s*BEGIN;\s*$/im, "")
        .replace(/^\s*COMMIT;\s*$/im, "");
      await tx.unsafe(seedSql);
      await tx.unsafe(seedSql);

      const results = await tx.unsafe(
        `SELECT
          (SELECT count(*)::integer FROM public.user_roles WHERE user_id = (SELECT id FROM auth.users WHERE email = $1)) AS association_roles,
          (SELECT count(*)::integer FROM public.clubs WHERE name IN ('PS Rajawali Muda Makassar', 'Hasanuddin FC')) AS clubs,
          (SELECT count(*)::integer FROM public.players WHERE football_id IN ('IDN-FB-2012-930001', 'IDN-FB-2013-930002')) AS players,
          (SELECT count(*)::integer FROM public.referee_licenses WHERE referee_id_code IN ('STG-C2-7371', 'STG-C3-7371')) AS referees,
          (SELECT count(*)::integer FROM public.coach_apssi_profiles WHERE kta_number = '73.71.9001') AS coach_kta,
          (SELECT count(*)::integer FROM public.scout_profiles WHERE user_id = (SELECT id FROM auth.users WHERE email = 'scout@staging.example.invalid')) AS scouts`,
        [emailAliases[0]],
      );
      expect(results[0]).toMatchObject({
        association_roles: 1,
        clubs: 2,
        players: 2,
        referees: 2,
        coach_kta: 1,
        scouts: 1,
      });
    });
  });

  it("registers club squads, approves them, and generates knockout matches", async () => {
    await rollbackFixture(async (tx) => {
      const organizer = await createAuthUser(tx, "organizer");
      const clubAdminA = await createAuthUser(tx, "club-admin-a");
      const clubAdminB = await createAuthUser(tx, "club-admin-b");
      await addRole(tx, organizer.id, "organizer");
      await addRole(tx, organizer.id, "admin");
      const clubA = await createClub(tx, `E2E Rajawali ${randomUUID()}`);
      const clubB = await createClub(tx, `E2E Hasanuddin ${randomUUID()}`);
      await addClubMember(tx, clubA.id, clubAdminA.id, "admin");
      await addClubMember(tx, clubB.id, clubAdminB.id, "admin");
      const playerA = await createPlayer(
        tx,
        clubA,
        "Pemain E2E Rajawali",
        `IDN-FB-2012-${randomUUID().slice(0, 8)}`,
      );
      const playerB = await createPlayer(
        tx,
        clubB,
        "Pemain E2E Hasanuddin",
        `IDN-FB-2012-${randomUUID().slice(0, 8)}`,
      );
      const tournament = await createTournament(tx, `E2E Cup ${randomUUID()}`);
      await submitAndApproveSanction(tx, tournament.id, organizer.id, organizer.id);
      const categoryId = await createCategory(tx, tournament.id);

      const registrationA = await asAuthenticated(tx, clubAdminA.id, async () => {
        const rows = await tx.unsafe(
          `INSERT INTO public.tournament_registrations (tournament_id, category_id, club_id, registered_by)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [tournament.id, categoryId, clubA.id, clubAdminA.id],
        );
        const registrationId = String(rows[0]!.id);
        await tx.unsafe(
          "INSERT INTO public.tournament_squad (registration_id, player_id, jersey_number) VALUES ($1, $2, 7)",
          [registrationId, playerA.id],
        );
        return registrationId;
      });
      const registrationB = await asAuthenticated(tx, clubAdminB.id, async () => {
        const rows = await tx.unsafe(
          `INSERT INTO public.tournament_registrations (tournament_id, category_id, club_id, registered_by)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [tournament.id, categoryId, clubB.id, clubAdminB.id],
        );
        const registrationId = String(rows[0]!.id);
        await tx.unsafe(
          "INSERT INTO public.tournament_squad (registration_id, player_id, jersey_number) VALUES ($1, $2, 8)",
          [registrationId, playerB.id],
        );
        return registrationId;
      });

      const approved = await asAuthenticated(tx, organizer.id, async () =>
        tx.unsafe(
          "UPDATE public.tournament_registrations SET status = 'approved' WHERE id IN ($1, $2) RETURNING id",
          [registrationA, registrationB],
        ),
      );
      expect(approved).toHaveLength(2);

      const draws = await asAuthenticated(tx, organizer.id, async () =>
        tx.unsafe(
          "SELECT public.generate_tournament_draw($1, $2, 'single_elimination', '{\"has_third_place_match\":false}'::jsonb) AS draw_id",
          [tournament.id, categoryId],
        ),
      );
      expect(draws[0]?.draw_id).toBeTruthy();
      const matches = await tx.unsafe(
        "SELECT count(*)::integer AS count FROM public.matches WHERE tournament_id = $1 AND category_id = $2",
        [tournament.id, categoryId],
      );
      expect(Number(matches[0]?.count)).toBeGreaterThan(0);
    });
  });

  it("assigns a referee, checks in a passport, invoices a red card, and reports next-match suspension", async () => {
    await rollbackFixture(async (tx) => {
      const organizer = await createAuthUser(tx, "match-organizer");
      const coach = await createAuthUser(tx, "match-coach");
      const referee = await createAuthUser(tx, "match-referee");
      await addRole(tx, organizer.id, "organizer");
      await addRole(tx, organizer.id, "admin");
      const club = await createClub(tx, `E2E Card Club ${randomUUID()}`);
      const opponent = await createClub(tx, `E2E Opponent ${randomUUID()}`);
      await addClubMember(tx, club.id, coach.id, "coach");
      const player = await createPlayer(
        tx,
        club,
        "Pemain Kartu E2E",
        `IDN-FB-2012-${randomUUID().slice(0, 8)}`,
      );
      const tournament = await createTournament(tx, `E2E Card Cup ${randomUUID()}`);
      await submitAndApproveSanction(tx, tournament.id, organizer.id, organizer.id);
      const categoryId = await createCategory(tx, tournament.id);
      const registrationRows = await tx.unsafe(
        `INSERT INTO public.tournament_registrations (tournament_id, category_id, club_id, status, registered_by)
         VALUES ($1, $2, $3, 'approved', $4) RETURNING id`,
        [tournament.id, categoryId, club.id, coach.id],
      );
      const registrationId = String(registrationRows[0]!.id);
      await tx.unsafe(
        "INSERT INTO public.tournament_squad (registration_id, player_id, jersey_number) VALUES ($1, $2, 9)",
        [registrationId, player.id],
      );
      await tx.unsafe(
        `INSERT INTO public.referee_licenses (referee_user_id, referee_name, referee_id_code, license_level, region, issued_year, expiry_date, status, verified_at)
         VALUES ($1, 'Wasit E2E', $2, 'C3_DISTRICT', 'Makassar', 2025, CURRENT_DATE + 365, 'verified', now())`,
        [referee.id, `E2E-${randomUUID().slice(0, 8)}`],
      );
      await tx.unsafe(
        `INSERT INTO public.tournament_rules (tournament_id, yellow_card_fine, red_card_fine, two_yellow_fine, enforce_fine_suspension, payment_deadline_type)
         VALUES ($1, 20000, 50000, 40000, true, 'before_next_match')`,
        [tournament.id],
      );
      const matchRows = await tx.unsafe(
        `INSERT INTO public.matches (tournament_id, category_id, tournament_name, category, home_team, away_team, kickoff_at, venue, status)
         VALUES ($1, $2, $3, 'U14', $4, $5, now() + interval '1 day', 'Lapangan E2E', 'in_progress')
         RETURNING id`,
        [tournament.id, categoryId, tournament.name, club.name, opponent.name],
      );
      const matchId = String(matchRows[0]!.id);
      const nextMatchRows = await tx.unsafe(
        `INSERT INTO public.matches (tournament_id, category_id, tournament_name, category, home_team, away_team, kickoff_at, venue)
         VALUES ($1, $2, $3, 'U14', $4, $5, now() + interval '4 days', 'Lapangan E2E 2')
         RETURNING id`,
        [tournament.id, categoryId, tournament.name, club.name, opponent.name],
      );
      const nextMatchId = String(nextMatchRows[0]!.id);

      await asAuthenticated(tx, organizer.id, () =>
        tx.unsafe("SELECT public.assign_match_referee($1, $2)", [matchId, referee.id]),
      );
      await asAuthenticated(tx, coach.id, () =>
        tx.unsafe(
          `INSERT INTO public.match_lineups (match_id, registration_id, player_id, lineup_type, jersey_number, position, is_captain)
           VALUES ($1, $2, $3, 'starter', 9, 'FW', false)`,
          [matchId, registrationId, player.id],
        ),
      );
      const checkInRows = await asAuthenticated(tx, organizer.id, () =>
        tx.unsafe("SELECT public.check_in_player($1, $2, 'qr') AS result", [
          matchId,
          `BOLAID:P:${player.passportToken}`,
        ]),
      );
      expect(jsonObject(checkInRows[0]?.result).status).toBe("ok");

      const eventPrerequisites = await tx.unsafe(
        `SELECT ml.checked_in_at AS lineup_checkin, mc.checked_in_at AS checkin_record
         FROM public.match_lineups AS ml
         LEFT JOIN public.match_checkins AS mc ON mc.match_id = ml.match_id AND mc.player_id = ml.player_id
         WHERE ml.match_id = $1 AND ml.player_id = $2`,
        [matchId, player.id],
      );
      expect(eventPrerequisites[0]?.lineup_checkin).toBeTruthy();
      expect(eventPrerequisites[0]?.checkin_record).toBeTruthy();
      await asAuthenticated(tx, referee.id, () =>
        tx.unsafe(
          `INSERT INTO public.match_events (match_id, team_id, player_id, event_type, minute)
           VALUES ($1, $2, $3, 'red_card', 32)`,
          [matchId, club.id, player.id],
        ),
      );
      const invoices = await tx.unsafe(
        "SELECT amount, status, due_date FROM public.invoices WHERE match_id = $1 AND player_id = $2 AND category = 'denda_kartu'",
        [matchId, player.id],
      );
      expect(invoices).toHaveLength(1);
      expect(Number(invoices[0]?.amount)).toBe(50000);
      expect(invoices[0]?.status).toBe("pending");

      const suspensionRows = await asAuthenticated(tx, coach.id, () =>
        tx.unsafe("SELECT public.get_player_suspension_status($1, $2) AS result", [
          nextMatchId,
          player.id,
        ]),
      );
      const suspension = jsonObject(suspensionRows[0]?.result);
      expect(suspension).toMatchObject({
        suspended: true,
        reason: "red_card",
        has_unpaid_fines: true,
        has_overdue_fines: true,
      });
    });
  });

  it("issues a KTA through review, verifies its public token, and lets the coach apply to a job", async () => {
    await rollbackFixture(async (tx) => {
      const coach = await createAuthUser(tx, "kta-coach");
      const associationAdmin = await createAuthUser(tx, "kta-admin");
      await addRole(tx, associationAdmin.id, "admin");
      const club = await createClub(tx, `E2E Coach Club ${randomUUID()}`);
      const chapterRows = await tx.unsafe(
        "SELECT id FROM public.apssi_chapters WHERE code = 'APSSI-KAB-7371'",
      );
      const chapterId = String(chapterRows[0]!.id);
      const provinceRows = await tx.unsafe(
        "SELECT id FROM public.apssi_chapters WHERE code = 'APSSI-PROV-73'",
      );
      const gowaRows = await tx.unsafe(
        "SELECT id FROM public.apssi_chapters WHERE code = 'APSSI-KAB-7306'",
      );
      const provinceId = String(provinceRows[0]!.id);
      const gowaChapterId = String(gowaRows[0]!.id);
      const dpdOfficer = await createAuthUser(tx, "kta-dpd-officer");
      const dpcOfficer = await createAuthUser(tx, "kta-dpc-officer");
      const gowaOfficer = await createAuthUser(tx, "kta-gowa-officer");
      await tx.unsafe(
        `INSERT INTO public.apssi_officials (user_id, chapter_id, position, sk_number, tenure_start, tenure_end)
         VALUES ($1, $2, 'ketua', 'SK-DPD-E2E', CURRENT_DATE - 1, CURRENT_DATE + 1),
                ($3, $4, 'ketua', 'SK-DPC-E2E', CURRENT_DATE - 1, CURRENT_DATE + 1),
                ($5, $6, 'ketua', 'SK-GOWA-E2E', CURRENT_DATE - 1, CURRENT_DATE + 1)`,
        [dpdOfficer.id, provinceId, dpcOfficer.id, chapterId, gowaOfficer.id, gowaChapterId],
      );
      const dpdScopeRows = await asAuthenticated(tx, dpdOfficer.id, () =>
        tx.unsafe("SELECT public.can_manage_apssi_chapter(auth.uid(), $1) AS allowed", [chapterId]),
      );
      const siblingDpcScopeRows = await asAuthenticated(tx, gowaOfficer.id, () =>
        tx.unsafe("SELECT public.can_manage_apssi_chapter(auth.uid(), $1) AS allowed", [chapterId]),
      );
      expect(dpdScopeRows[0]?.allowed).toBe(true);
      expect(siblingDpcScopeRows[0]?.allowed).toBe(false);
      await tx.unsafe(
        `INSERT INTO public.coach_licenses (coach_user_id, coach_name, club_id, license_level, license_number, issued_year, expiry_date, status, verified_at)
         VALUES ($1, 'Coach E2E', $2, 'PSSI_D', $3, 2025, CURRENT_DATE + 365, 'verified', now())`,
        [coach.id, club.id, `E2E-LIC-${randomUUID().slice(0, 8)}`],
      );

      const applicationRows = await asAuthenticated(tx, coach.id, () =>
        tx.unsafe(
          `SELECT public.submit_coach_kta_application(
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10
          ) AS result`,
          [
            chapterId,
            "Coach E2E",
            "1234567890123456",
            "1985-04-12",
            "Makassar",
            "male",
            `${coach.id}/photo/e2e.jpg`,
            `${coach.id}/identity/e2e.pdf`,
            "+6281234567890",
            null,
          ],
        ),
      );
      const application = jsonObject(applicationRows[0]?.result);
      expect(application.success).toBe(true);
      const profileId = String(application.profile_id);

      const dpcReviewRows = await asAuthenticated(tx, dpcOfficer.id, () =>
        tx.unsafe(
          "SELECT public.review_coach_kta_application($1, 'dpc', 'recommend', $2) AS result",
          [profileId, "Dokumen identitas dan lisensi sesuai"],
        ),
      );
      expect(jsonObject(dpcReviewRows[0]?.result).registration_status).toBe("verified_dpc");
      const reviewRows = await asAuthenticated(tx, dpdOfficer.id, () =>
        tx.unsafe("SELECT public.review_coach_kta_application($1, 'dpd', 'approve', NULL) AS result", [profileId]),
      );
      const reviewed = jsonObject(reviewRows[0]?.result);
      expect(reviewed.registration_status).toBe("registered");
      expect(reviewed.verification_token).toMatch(/^BOLAID:KTA:/);
      const coachRoleRows = await tx.unsafe("SELECT public.is_coach($1) AS is_coach", [coach.id]);
      expect(coachRoleRows[0]?.is_coach).toBe(true);

      const verificationRows = await asAnon(tx, () =>
        tx.unsafe("SELECT public.verify_coach_kta($1) AS result", [reviewed.verification_token]),
      );
      expect(jsonObject(verificationRows[0]?.result)).toMatchObject({
        valid: true,
        registration_status: "registered",
      });

      const jobRows = await tx.unsafe(
        `INSERT INTO public.coach_job_postings (
          club_id, title, employment_type, age_groups, min_license, location_details,
          description, deadline, status, created_by
        ) VALUES ($1, 'Coach E2E', 'part_time', ARRAY['U14'], 'PSSI_D', 'Makassar',
          'E2E posting', CURRENT_DATE + 30, 'open', $2) RETURNING id`,
        [club.id, associationAdmin.id],
      );
      const jobId = String(jobRows[0]!.id);
      const submittedRows = await asAuthenticated(tx, coach.id, () =>
        tx.unsafe(
          "SELECT public.apply_coach_job($1, 'Saya siap melatih.', 'Pengalaman E2E') AS result",
          [jobId],
        ),
      );
      expect(jsonObject(submittedRows[0]?.result).success).toBe(true);
      const saved = await tx.unsafe(
        "SELECT status FROM public.coach_job_applications WHERE job_id = $1 AND coach_user_id = $2",
        [jobId, coach.id],
      );
      expect(saved[0]?.status).toBe("submitted");
    });
  });

  it("keeps a guardian claim pending until club approval and releases scout contact only on approval", async () => {
    await rollbackFixture(async (tx) => {
      const parent = await createAuthUser(tx, "guardian");
      const scout = await createAuthUser(tx, "scout");
      const clubAdmin = await createAuthUser(tx, "guardian-club-admin");
      const club = await createClub(tx, `E2E Scouting Club ${randomUUID()}`);
      await addClubMember(tx, club.id, clubAdmin.id, "admin");
      const player = await createPlayer(
        tx,
        club,
        "Pemain Privasi E2E",
        `IDN-FB-2012-${randomUUID().slice(0, 8)}`,
      );
      await tx.unsafe(
        "INSERT INTO public.account_role_applications (user_id, role_key, status) VALUES ($1, 'parent', 'verified')",
        [parent.id],
      );
      await tx.unsafe(
        "INSERT INTO public.scout_profiles (user_id, full_name, organization_name, verification_status) VALUES ($1, 'Scout E2E', 'Akademi E2E', 'verified')",
        [scout.id],
      );

      const claimRows = await asAuthenticated(tx, parent.id, () =>
        tx.unsafe("SELECT public.request_parent_link_claim($1, '2012-09-10'::date) AS result", [
          player.footballId,
        ]),
      );
      const claim = jsonObject(claimRows[0]?.result);
      expect(claim.status).toBe("pending");
      const unlinkedPlayerRows = await asAuthenticated(tx, parent.id, () =>
        tx.unsafe("SELECT id FROM public.players WHERE id = $1", [player.id]),
      );
      expect(unlinkedPlayerRows).toHaveLength(0);

      const pendingClaims = await asAuthenticated(tx, clubAdmin.id, () =>
        tx.unsafe(
          "SELECT claim_id, claimant_email FROM public.get_pending_parent_link_claims() WHERE claim_id = $1",
          [claim.claim_id],
        ),
      );
      expect(pendingClaims[0]?.claimant_email).toBe(parent.email);
      await asAuthenticated(tx, clubAdmin.id, () =>
        tx.unsafe("SELECT public.review_parent_link_claim($1, 'approved', NULL)", [claim.claim_id]),
      );
      const linkedPlayerRows = await asAuthenticated(tx, parent.id, () =>
        tx.unsafe("SELECT id FROM public.players WHERE id = $1", [player.id]),
      );
      expect(linkedPlayerRows).toHaveLength(1);
      await asAuthenticated(tx, parent.id, () =>
        tx.unsafe(
          "INSERT INTO public.player_consents (player_id, parent_id, scouting_allowed, media_allowed, medical_share_allowed) VALUES ($1, $2, true, false, false)",
          [player.id, parent.id],
        ),
      );

      const talentRows = await asAuthenticated(tx, scout.id, () =>
        tx.unsafe(
          "SELECT player_id, masked_football_id FROM public.get_scouting_talent_pool(NULL, NULL, NULL, 0) WHERE player_id = $1",
          [player.id],
        ),
      );
      expect(talentRows).toHaveLength(1);
      expect(String(talentRows[0]?.masked_football_id)).not.toContain(player.footballId);

      const approvedRequest = await asAuthenticated(tx, scout.id, () =>
        tx.unsafe(
          "SELECT public.request_scout_contact($1, 'Undangan Trial', 'Permohonan kontak E2E') AS request_id",
          [player.id],
        ),
      );
      const rejectedRequest = await asAuthenticated(tx, scout.id, () =>
        tx.unsafe(
          "SELECT public.request_scout_contact($1, 'Pemantauan', 'Permohonan kedua E2E') AS request_id",
          [player.id],
        ),
      );
      const approvedId = String(approvedRequest[0]!.request_id);
      const rejectedId = String(rejectedRequest[0]!.request_id);
      const privateBeforeApproval = await asAuthenticated(tx, scout.id, () =>
        tx.unsafe(
          "SELECT guardian_contact_email FROM public.scout_contact_requests WHERE id = $1",
          [approvedId],
        ),
      );
      expect(privateBeforeApproval[0]?.guardian_contact_email).toBeNull();

      await asAuthenticated(tx, parent.id, async () => {
        await tx.unsafe(
          "SELECT public.respond_scout_contact($1, 'approved', 'Silakan hubungi saya')",
          [approvedId],
        );
        await tx.unsafe("SELECT public.respond_scout_contact($1, 'rejected', 'Belum sesuai')", [
          rejectedId,
        ]);
      });
      const parentRequests = await asAuthenticated(tx, parent.id, () =>
        tx.unsafe("SELECT request_id, status FROM public.get_parent_scout_contact_requests($1)", [
          player.id,
        ]),
      );
      expect(parentRequests).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ request_id: approvedId, status: "approved" }),
          expect.objectContaining({ request_id: rejectedId, status: "rejected" }),
        ]),
      );

      const releasedContacts = await asAuthenticated(tx, scout.id, () =>
        tx.unsafe(
          "SELECT id, guardian_contact_email FROM public.scout_contact_requests WHERE id IN ($1, $2)",
          [approvedId, rejectedId],
        ),
      );
      const approvedContact = releasedContacts.find((row) => row.id === approvedId);
      const rejectedContact = releasedContacts.find((row) => row.id === rejectedId);
      expect(approvedContact?.guardian_contact_email).toBe(parent.email);
      expect(rejectedContact?.guardian_contact_email).toBeNull();
    });
  });

  it("blocks player-link claims for an account whose role verification is pending", async () => {
    await rollbackFixture(async (tx) => {
      const parent = await createAuthUser(tx, "pending-guardian");
      const club = await createClub(tx, `E2E Pending Claim Club ${randomUUID()}`);
      const player = await createPlayer(
        tx,
        club,
        "Pemain Pending E2E",
        `IDN-FB-2012-${randomUUID().slice(0, 8)}`,
      );
      await tx.unsafe(
        "INSERT INTO public.account_role_applications (user_id, role_key, status) VALUES ($1, 'parent', 'pending')",
        [parent.id],
      );

      const eligibility = await asAuthenticated(tx, parent.id, () =>
        tx.unsafe("SELECT public.can_link_account_entities() AS allowed"),
      );
      expect(eligibility[0]?.allowed).toBe(false);

      await asAuthenticated(tx, parent.id, () =>
        tx.unsafe(`DO $guard$
          BEGIN
            BEGIN
              PERFORM public.request_parent_link_claim('${player.footballId}', '2012-09-10'::date);
              RAISE EXCEPTION 'Expected an unverified account to be rejected';
            EXCEPTION WHEN insufficient_privilege THEN
              NULL;
            END;
          END
        $guard$;`),
      );

      const claims = await tx.unsafe(
        "SELECT count(*)::integer AS total FROM public.parent_link_claims WHERE claimant_user_id = $1",
        [parent.id],
      );
      expect(claims[0]?.total).toBe(0);
    });
  });

  it("allows a player-link claim when the account already has an active linked role", async () => {
    await rollbackFixture(async (tx) => {
      const parent = await createAuthUser(tx, "active-guardian");
      const club = await createClub(tx, `E2E Active Claim Club ${randomUUID()}`);
      const linkedPlayer = await createPlayer(
        tx,
        club,
        "Pemain Tertaut E2E",
        `IDN-FB-2012-${randomUUID().slice(0, 8)}`,
      );
      const requestedPlayer = await createPlayer(
        tx,
        club,
        "Pemain Baru E2E",
        `IDN-FB-2012-${randomUUID().slice(0, 8)}`,
      );
      await tx.unsafe(
        "INSERT INTO public.player_links (user_id, player_id, relation) VALUES ($1, $2, 'parent')",
        [parent.id, linkedPlayer.id],
      );

      const eligibility = await asAuthenticated(tx, parent.id, () =>
        tx.unsafe("SELECT public.can_link_account_entities() AS allowed"),
      );
      expect(eligibility[0]?.allowed).toBe(true);

      const claimRows = await asAuthenticated(tx, parent.id, () =>
        tx.unsafe(
          "SELECT public.request_parent_link_claim($1, '2012-09-10'::date) AS result",
          [requestedPlayer.footballId],
        ),
      );
      expect(jsonObject(claimRows[0]?.result).status).toBe("pending");
    });
  });

  it("allows an active account to request authority review while its role is pending", async () => {
    await rollbackFixture(async (tx) => {
      const parent = await createAuthUser(tx, "active-pending-guardian");
      const club = await createClub(tx, `E2E Active Account Club ${randomUUID()}`);
      const player = await createPlayer(
        tx,
        club,
        "Pemain Akun Aktif E2E",
        `IDN-FB-2012-${randomUUID().slice(0, 8)}`,
      );
      await tx.unsafe(
        "UPDATE public.account_onboarding SET selected_intent = 'parent', completed_at = now() WHERE user_id = $1",
        [parent.id],
      );
      await tx.unsafe(
        "INSERT INTO public.account_role_applications (user_id, role_key, status) VALUES ($1, 'parent', 'pending')",
        [parent.id],
      );

      const eligibility = await asAuthenticated(tx, parent.id, () =>
        tx.unsafe("SELECT public.can_link_account_entities() AS allowed"),
      );
      expect(eligibility[0]?.allowed).toBe(true);

      const claimRows = await asAuthenticated(tx, parent.id, () =>
        tx.unsafe(
          "SELECT public.request_parent_link_claim($1, '2012-09-10'::date) AS result",
          [player.footballId],
        ),
      );
      expect(jsonObject(claimRows[0]?.result).status).toBe("pending");
    });
  });
});
