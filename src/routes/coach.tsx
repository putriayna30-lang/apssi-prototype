import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  BadgeCheck,
  ClipboardCheck,
  FileText,
  MapPin,
  Timer,
  ChevronRight,
} from "lucide-react";
import { PageHeader, Panel, Pill, SectionTitle, Stat, buttonVariants } from "@/components/kit";
import { RoleGuard } from "@/components/role-guard";
import { cn } from "@/lib/utils";
import { CoachApssiKta } from "@/components/coach-apssi-kta";
import { CoachJobMarket } from "@/components/coach-job-market";
import { CoachCvEditor } from "@/components/coach-cv-editor";
import { CoachLicenseDialog } from "@/components/coach-license-dialog";
import { disciplineSupabase as supabase } from "@/integrations/supabase/discipline.types";
import { QRCodeSVG } from "qrcode.react";
import { fetchCoachCpdSummary, type CoachCpdSummary } from "@/lib/apssi-events";
import { fetchIntelligenceMetrics } from "@/lib/apssi-intelligence";
import { fetchCoachSanctions } from "@/lib/coach-harmony";
import { useUserRoles } from "@/lib/user-roles";
import { useSessionUserId } from "@/components/player-record";

export const Route = createFileRoute("/coach")({
  head: () => ({
    meta: [
      { title: "Dashboard Pelatih · BolaID" },
      {
        name: "description",
        content:
          "Sesi latihan hari ini, absensi tim, dan penilaian perkembangan pemain untuk pelatih SSB.",
      },
      { property: "og:title", content: "Dashboard Pelatih · BolaID" },
      {
        property: "og:description",
        content: "Rencana latihan, absensi, dan penilaian pemain dalam satu layar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CoachRouteEntry,
});

function CoachRouteEntry() {
  const userId = useSessionUserId();
  const roleAccess = useUserRoles();
  const onboardingQ = useQuery({
    queryKey: ["coach-onboarding-intent", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("account_onboarding")
        .select("selected_intent")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return data?.selected_intent ?? null;
    },
  });

  if (
    userId === undefined ||
    roleAccess.isLoading ||
    (Boolean(userId) && onboardingQ.isLoading)
  ) {
    return <p role="status" className="p-6 text-sm text-muted-foreground">Memeriksa dashboard pelatih…</p>;
  }

  if (roleAccess.roles.includes("coach")) return <CoachPage />;
  if (userId && onboardingQ.data === "coach") return <CoachApplicationDashboard />;

  return (
    <RoleGuard allowedRoles={["coach"]}>
      <CoachPage />
    </RoleGuard>
  );
}

function CoachApplicationDashboard() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Dashboard Pelatih" title="Pengajuan KTA Digital" />
      <Panel className="mb-4 border-warning/40 bg-warning/10">
        <p className="text-sm">
          Akun aktif. Fitur operasional pelatih akan terbuka setelah verifikasi KTA dan lisensi oleh
          APSSI.
        </p>
      </Panel>
      <CoachApssiKta />
    </div>
  );
}

function CoachPage() {
  const [authUserId, setAuthUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const dashboardQuery = useQuery({
    queryKey: ["coach-dashboard", authUserId],
    enabled: typeof window !== "undefined" && authUserId !== undefined,
    staleTime: 60_000,
    queryFn: async () => {
      if (!authUserId) return null;
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user || authData.user.id !== authUserId) return null;

      const user = authData.user;
      const [profileResult, membershipResult, ktaResult, licenseResult, roleResult] =
        await Promise.all([
          supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
          supabase
            .from("club_members")
            .select("club_id, role, club:clubs(id, name, city)")
            .eq("user_id", user.id)
            .in("role", ["coach", "admin", "owner", "staff"]),
          supabase
            .from("coach_apssi_profiles")
            .select("full_name, kta_number, registration_status, chapter:apssi_chapters(id, code, name, level)")
            .eq("coach_user_id", user.id)
            .maybeSingle(),
          supabase
            .from("coach_licenses")
            .select("license_level, license_number, expiry_date, issued_year, status")
            .eq("coach_user_id", user.id)
            .order("issued_year", { ascending: false }),
          supabase.from("user_roles").select("role").eq("user_id", user.id),
        ]);
      for (const result of [
        profileResult,
        membershipResult,
        ktaResult,
        licenseResult,
        roleResult,
      ]) {
        if (result.error) throw result.error;
      }

      const memberships = membershipResult.data ?? [];
      const clubIds = [...new Set(memberships.map((membership) => membership.club_id))];
      const clubNames = [
        ...new Set(
          memberships.flatMap((membership) =>
            membership.club?.name ? [membership.club.name] : [],
          ),
        ),
      ];
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const tomorrowStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      ).toISOString();

      const [playersResult, sessionsResult, matchesResult] = await Promise.all([
        clubIds.length
          ? supabase.from("players").select("id").in("club_id", clubIds)
          : Promise.resolve({ data: [], error: null }),
        clubIds.length
          ? supabase
              .from("training_sessions")
              .select("id, title, starts_at, venue, team, session_plan:coaching_session_plans(id, title, training_objective, phases, total_duration_minutes)")
              .in("club_id", clubIds)
              .gte("starts_at", todayStart)
              .lt("starts_at", tomorrowStart)
              .order("starts_at")
          : Promise.resolve({ data: [], error: null }),
        clubNames.length
          ? supabase
              .from("matches")
              .select(
                "id, tournament_name, category, home_team, away_team, kickoff_at, venue, status",
              )
              .eq("status", "scheduled")
              .gte("kickoff_at", now.toISOString())
              .order("kickoff_at")
              .limit(200)
          : Promise.resolve({ data: [], error: null }),
      ]);
      for (const result of [playersResult, sessionsResult, matchesResult]) {
        if (result.error) throw result.error;
      }

      const upcomingMatches = (matchesResult.data ?? []).filter(
        (match) => clubNames.includes(match.home_team) || clubNames.includes(match.away_team),
      );
      const [homeResults, awayResults] = clubNames.length
        ? await Promise.all([
            supabase
              .from("matches")
              .select("id")
              .eq("status", "completed")
              .in("home_team", clubNames),
            supabase
              .from("matches")
              .select("id")
              .eq("status", "completed")
              .in("away_team", clubNames),
          ])
        : [
            { data: [], error: null },
            { data: [], error: null },
          ];
      if (homeResults.error) throw homeResults.error;
      if (awayResults.error) throw awayResults.error;
      const completedMatchIds = [
        ...new Set(
          [...(homeResults.data ?? []), ...(awayResults.data ?? [])].map((match) => match.id),
        ),
      ];
      const playerIds = (playersResult.data ?? []).map((player) => player.id);
      const [lineupsResult, evaluationsResult] =
        completedMatchIds.length && playerIds.length
          ? await Promise.all([
              supabase
                .from("match_lineups")
                .select("match_id, player_id")
                .in("match_id", completedMatchIds)
                .in("player_id", playerIds),
              supabase
                .from("match_evaluations")
                .select("match_id, player_id")
                .in("match_id", completedMatchIds)
                .in("player_id", playerIds),
            ])
          : [
              { data: [], error: null },
              { data: [], error: null },
            ];
      if (lineupsResult.error) throw lineupsResult.error;
      if (evaluationsResult.error) throw evaluationsResult.error;
      const evaluated = new Set(
        (evaluationsResult.data ?? []).map((item) => `${item.match_id}:${item.player_id}`),
      );

      return {
        user,
        profile: profileResult.data,
        memberships,
        kta: ktaResult.data,
        licenses: licenseResult.data ?? [],
        hasCoachRole: roleResult.data?.some((item) => item.role === "coach") ?? false,
        playerCount: playersResult.data?.length ?? 0,
        sessions: sessionsResult.data ?? [],
        upcomingMatches,
        pendingEvaluations: (lineupsResult.data ?? []).filter(
          (item) => !evaluated.has(`${item.match_id}:${item.player_id}`),
        ).length,
      };
    },
  });
  const intelligenceQ = useQuery({
    queryKey: ["coach-football-intelligence"],
    queryFn: () => fetchIntelligenceMetrics(supabase),
  });
  const sanctionsQ = useQuery({
    queryKey: ["coach-active-sanctions", authUserId],
    enabled: !!authUserId,
    queryFn: () => fetchCoachSanctions(authUserId!),
  });
  const cpdQ = useQuery({
    queryKey: ["coach-cpd-summary", authUserId],
    enabled: !!authUserId,
    queryFn: () => fetchCoachCpdSummary(authUserId!),
  });
  const dashboard = dashboardQuery.data;
  const hasClub = (dashboard?.memberships?.length ?? 0) > 0;
  const coachName =
    dashboard?.kta?.full_name ||
    dashboard?.profile?.display_name ||
    dashboard?.user.email ||
    "Dashboard Pelatih";
  const approvedLicense = dashboard?.licenses.find((license: any) => license.status === "verified");
  const primaryMembership = dashboard?.memberships.find((membership: any) => ["coach", "admin"].includes(membership.role));

  return (
    <div>
      <PageHeader eyebrow={dashboard?.kta?.kta_number || "Pelatih"} title={coachName}>
        {dashboard && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {approvedLicense && (
              <Pill tone="success">
                <BadgeCheck className="h-3 w-3" /> Lisensi {approvedLicense.license_level}
              </Pill>
            )}
            {dashboard.memberships.map((membership) => (
              <Pill key={membership.club_id}>{membership.club?.name ?? "Klub"}</Pill>
            ))}
            {dashboard.kta?.registration_status && (
              <Pill
                tone={dashboard.kta.registration_status === "registered" ? "success" : "warning"}
              >
                KTA {dashboard.kta.registration_status}
              </Pill>
            )}
          </p>
        )}
      </PageHeader>

      {dashboard && (
        <section className="mb-4" aria-label="Status kredensial kepelatihan terintegrasi">
          <SectionTitle eyebrow="Harmoni kepelatihan" title="Status Kredensial Kepelatihan Terintegrasi" />
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <Panel>
              <Pill tone="pitch">APSSI</Pill>
              <p className="mt-2 text-sm font-semibold">Profesi &amp; KTA</p>
              <p className="mt-1 text-sm">{dashboard.kta?.kta_number ?? "Nomor KTA belum tersedia"}</p>
              <p className="mt-1 text-xs text-muted-foreground">Status: {dashboard.kta?.registration_status ?? "draft"}</p>
              <p className="mt-1 text-xs text-muted-foreground">{dashboard.kta?.chapter?.name ?? "Chapter DPC/DPD belum terdata"}</p>
            </Panel>
            <Panel>
              <Pill tone={approvedLicense ? "success" : "warning"}>PSSI</Pill>
              <p className="mt-2 text-sm font-semibold">Lisensi Resmi</p>
              <p className="mt-1 text-sm">{approvedLicense?.license_level ?? dashboard.licenses[0]?.license_level ?? "Belum ada lisensi"}</p>
              <p className="mt-1 text-xs text-muted-foreground">Nomor: {approvedLicense?.license_number ?? dashboard.licenses[0]?.license_number ?? "Belum tersedia"}</p>
              <p className="mt-1 text-xs text-muted-foreground">Status: {approvedLicense ? "Terverifikasi asosiasi" : dashboard.licenses[0]?.status === "pending" ? "Menunggu verifikasi" : "Belum terverifikasi"}</p>
            </Panel>
            <Panel>
              <Pill tone={sanctionsQ.data?.length ? "danger" : "success"}>SSB &amp; Integritas</Pill>
              <p className="mt-2 text-sm font-semibold">{primaryMembership?.club?.name ?? "Belum terafiliasi SSB"}</p>
              <p className="mt-1 text-xs text-muted-foreground">Keanggotaan: {primaryMembership?.role ?? "Belum aktif"}</p>
              <p className={`mt-2 text-sm font-semibold ${sanctionsQ.data?.length ? "text-destructive" : "text-success"}`}>
                {sanctionsQ.data?.length ? "Memiliki sanksi aktif Komdis" : "Bebas Sanksi Komdis"}
              </p>
            </Panel>
          </div>
          {sanctionsQ.data?.length ? (
            <Panel className="mt-3 border-destructive/40 bg-destructive/5">
              <div className="flex gap-3 text-sm text-destructive">
                <AlertCircle className="h-5 w-5 shrink-0" />
                <p><b>Sanksi Komdis aktif:</b> SK {sanctionsQ.data[0].sk_decision_number} · berlaku sampai {sanctionsQ.data[0].end_date ? new Date(`${sanctionsQ.data[0].end_date}T00:00:00`).toLocaleDateString("id-ID") : "tidak terbatas"}.</p>
              </div>
            </Panel>
          ) : null}
        </section>
      )}

      <CoachApssiKta />
      {dashboard && (
        <div className="my-4 flex justify-end">
          <CoachLicenseDialog coachUserId={dashboard.user.id} coachName={coachName} />
        </div>
      )}
      {dashboard && <CoachCvEditor coachUserId={dashboard.user.id} />}
      <div id="job-market">
        <CoachJobMarket />
      </div>
      {dashboard && (
        <>
          {intelligenceQ.data && (
            <Panel className="my-4 border-primary/25 bg-primary/5">
              <SectionTitle eyebrow="APSSI Connect" title="Football Intelligence: Ekosistem Pelatih Nasional" />
              <p className="mt-2 text-sm text-muted-foreground">
                {intelligenceQ.data.coaches.total} pelatih terdaftar, {intelligenceQ.data.coaches.activeKta} KTA aktif, dan {intelligenceQ.data.education.totalCpdPoints} poin CPD diterbitkan. Tingkatkan lisensi dan CPD untuk memperkuat rekomendasi lisensi berikutnya.
              </p>
            </Panel>
          )}
          <CoachCpdPanel summary={cpdQ.data} loading={cpdQ.isLoading} />
        </>
      )}

      {dashboardQuery.isPending ? (
        <Panel>
          <p className="text-sm text-muted-foreground">Memuat data pelatih...</p>
        </Panel>
      ) : dashboardQuery.isError ? (
        <Panel>
          <p className="text-sm text-destructive">
            Data dashboard gagal dimuat. Coba muat ulang halaman.
          </p>
        </Panel>
      ) : !dashboard ? (
        <Panel className="border-warning/40 bg-warning/5">
          <p className="font-semibold">Pratinjau Demo - Masuk untuk melihat data pelatih Anda</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Data klub, pemain, dan latihan hanya ditampilkan setelah masuk dengan akun yang
            terdaftar.
          </p>
          <Link
            to="/auth"
            search={{ redirect: "/coach", mode: undefined, recovery: false }}
            className={cn(buttonVariants({ variant: "signal" }), "mt-4")}
          >
            Masuk ke akun
          </Link>
        </Panel>
      ) : !dashboard.hasCoachRole && dashboard.memberships.length === 0 ? (
        <Panel>
          <p className="font-semibold">Belum ada akses pelatih yang terhubung</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Hubungi administrator klub atau asosiasi untuk mengaktifkan keanggotaan pelatih.
          </p>
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Klub" value={dashboard.memberships.length} />
            <Stat label="Pemain terdaftar" value={dashboard.playerCount} />
            <Stat label="Evaluasi belum diisi" value={dashboard.pendingEvaluations} />
          </div>

          {hasClub && <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div className="space-y-4">
              <Panel>
                <SectionTitle eyebrow="Agenda klub" title="Sesi latihan hari ini" />
                {dashboard.sessions.length ? (
                  <ul className="space-y-3">
                    {dashboard.sessions.map((session) => (
                      <li key={session.id} className="rounded-xl border p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Pill tone="signal">{session.team}</Pill>
                          <span className="font-mono text-sm font-bold">
                            {new Date(session.starts_at).toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <h3 className="mt-3 font-display text-lg font-bold">{session.title}</h3>
                        <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                          <MapPin className="h-4 w-4" />
                          {session.venue || "Lokasi belum ditentukan"}
                          <Timer className="ml-2 h-4 w-4" />
                          {new Date(session.starts_at).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "long",
                          })}
                        </p>
                        {session.session_plan ? (
                          <div className="mt-3 border-t pt-3">
                            <p className="text-xs font-semibold">{session.session_plan.title}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{session.session_plan.training_objective} · {session.session_plan.total_duration_minutes} menit</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {(session.session_plan.phases as Array<{ type: string; title: string; duration_minutes: number }> | null | undefined)?.slice(0, 4).map((phase: { type: string; title: string; duration_minutes: number }) => (
                                <Pill key={phase.type} tone="pitch">{phase.duration_minutes}' · {phase.title}</Pill>
                              ))}
                            </div>
                            <Link to="/coach/knowledge" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-3")}>Buka Lembar Latihan Lengkap</Link>
                          </div>
                        ) : (
                          <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
                            Belum ada session plan Filanesia yang ditautkan ke sesi ini.
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap gap-2">
                          <p className="self-center text-xs text-muted-foreground">
                            Absensi dan administrasi sesi dikelola pengurus SSB.
                          </p>
                          <Link
                            to="/coach/assessment"
                            className={cn(buttonVariants({ variant: "signal", size: "sm" }))}
                          >
                            <ClipboardCheck className="h-4 w-4" />
                            Penilaian
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-5">
                    <p className="text-sm text-muted-foreground">
                      Belum ada sesi latihan yang dijadwalkan untuk hari ini.
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Jadwal latihan dikelola oleh pengurus SSB.
                    </p>
                  </div>
                )}
              </Panel>
            </div>

            <div className="space-y-4">
              <Panel>
                <SectionTitle eyebrow="Kompetisi" title="Pertandingan terdekat" />
                {dashboard.upcomingMatches[0] ? (
                  <div className="rounded-xl bg-muted p-4">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {dashboard.upcomingMatches[0].tournament_name} ·{" "}
                      {dashboard.upcomingMatches[0].category}
                    </p>
                    <p className="mt-2 text-sm font-bold">
                      {dashboard.upcomingMatches[0].home_team}{" "}
                      <span className="px-1 font-mono text-muted-foreground">vs</span>{" "}
                      {dashboard.upcomingMatches[0].away_team}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {new Date(dashboard.upcomingMatches[0].kickoff_at).toLocaleString("id-ID", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}{" "}
                      · {dashboard.upcomingMatches[0].venue || "Venue belum ditentukan"}
                    </p>
                    <Link
                      to="/match/$matchId"
                      params={{ matchId: dashboard.upcomingMatches[0].id }}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary"
                    >
                      Lihat match sheet <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                    Belum ada pertandingan terjadwal untuk klub Anda.
                  </p>
                )}
              </Panel>

              <Panel>
                <SectionTitle eyebrow="Status evaluasi" title="Penilaian laga" />
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 text-primary" />
                  <p className="text-sm text-muted-foreground">
                    {dashboard.pendingEvaluations
                      ? `${dashboard.pendingEvaluations} pemain dari laga selesai belum memiliki evaluasi.`
                      : "Tidak ada evaluasi laga tertunda dari data yang tersedia."}
                  </p>
                </div>
              </Panel>

              <Link
                to="/coach/assessment"
                className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-card transition-colors hover:bg-muted"
              >
                <FileText className="h-5 w-5 text-primary" />
                <span className="flex-1">
                  <span className="block text-sm font-bold">Buka penilaian pemain</span>
                  <span className="block text-xs text-muted-foreground">
                    Perbarui evaluasi perkembangan klub Anda
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-muted-foreground" />
              </Link>
            </div>
          </div>}
          {!hasClub && (
            <Panel className="mt-4 border-warning/30 bg-warning/5 p-6">
              <SectionTitle eyebrow="Afiliasi Klub" title="Belum Terafiliasi dengan Klub / SSB" />
              <p className="mt-2 text-sm text-muted-foreground">
                Akun pelatih Anda belum terhubung dengan staf klub SSB mana pun. Agenda latihan,
                jadwal pertandingan, dan penilaian pemain akan aktif otomatis setelah pengurus SSB
                menambahkan Anda ke daftar staf pelatih.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href="#job-market"
                  className={buttonVariants({ variant: "signal", size: "sm" })}
                >
                  Cari Peluang di Bursa Kerja
                </a>
                <Link
                  to="/coach/knowledge"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  Buka Knowledge Hub
                </Link>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

function CoachCpdPanel({ summary, loading }: { summary: CoachCpdSummary | undefined; loading: boolean }) {
  if (loading) return <Panel className="my-4"><p className="text-sm text-muted-foreground">Memuat edukasi & CPD…</p></Panel>;
  const registrations = summary?.registrations ?? [];
  const certificates = summary?.certificates ?? [];
  const total = summary?.totalPoints ?? 0;
  const percent = summary?.completionPercent ?? 0;

  return (
    <Panel className="my-4">
      <SectionTitle eyebrow="Edukasi pelatih" title="Edukasi & CPD Pelatih" />
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Total Jam Kredit CPD" value={`${total} jam`} sub="Target 30 jam" />
        <Stat label="Pemenuhan Periodik" value={`${percent}%`} sub={percent >= 100 ? "Target tercapai" : "Menuju rekomendasi lisensi"} />
        <Stat label="Sertifikat Aktif" value={certificates.filter((certificate) => certificate.status === "active").length} sub="Sertifikat digital" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold">Tiket Saya</h3>
          {!registrations.length ? (
            <p className="text-xs text-muted-foreground">Belum ada event APSSI yang didaftarkan.</p>
          ) : (
            <div className="grid gap-2">
              {registrations.map((registration) => (
                <article key={registration.id} className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="h-16 w-16 shrink-0 rounded-md bg-white p-1"><QRCodeSVG value={registration.qr_token} size={56} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{registration.apssi_events?.title ?? "Event APSSI"}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{registration.ticket_number}</p>
                    <Pill tone={registration.registration_status === "attended" ? "success" : "neutral"}>{registration.registration_status}</Pill>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold">Sertifikat Digital</h3>
          {!certificates.length ? (
            <p className="text-xs text-muted-foreground">Belum ada sertifikat digital.</p>
          ) : (
            <div className="grid gap-2">
              {certificates.map((certificate) => {
                const verificationUrl = typeof window === "undefined" ? "" : `${window.location.origin}/verify/certificate?token=${encodeURIComponent(certificate.verification_token ?? "")}`;
                return (
                  <article key={certificate.certificate_no} className="flex items-center gap-3 rounded-lg border p-3">
                    <div className="h-16 w-16 shrink-0 rounded-md bg-white p-1"><QRCodeSVG value={verificationUrl} size={56} /></div>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{certificate.title}</p><p className="text-xs text-muted-foreground">{certificate.certificate_no} · {certificate.cpd_points} CPD</p></div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
