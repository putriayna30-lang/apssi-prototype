import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  UserRoundPlus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Segmented, Stat } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { TournamentFinesManager, TournamentRulesForm } from "@/components/organizer-tournament-finance";
import { OrganizerDrawWorkbench } from "@/components/organizer-draw-workbench";
import { assignMatchReferee, fetchAccreditedReferees } from "@/lib/referee";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/organizer")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    return { user: data.user };
  },
  head: () => ({
    meta: [
      { title: "Kelola Turnamen · Makassar Youth Cup 2027 · BolaID" },
      {
        name: "description",
        content:
          "Pendaftaran tim, pembayaran, verifikasi roster Football ID, drawing, dan penugasan wasit.",
      },
      { property: "og:title", content: "Kelola Turnamen · BolaID" },
      {
        property: "og:description",
        content: "Semua operasional turnamen usia dini dalam satu dashboard.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OrganizerPage,
});

function OrganizerPage() {
  const { user } = Route.useRouteContext();
  const rolesQ = useQuery({
    queryKey: ["my-roles", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      if (error) throw error;
      return data.map((item) => item.role);
    },
  });
  if (rolesQ.isLoading) return <p className="text-sm text-muted-foreground">Memuat akses panitia…</p>;
  if (rolesQ.isError) return <p className="text-sm text-destructive">Akses panitia gagal dimuat.</p>;
  if (!rolesQ.data?.some((role) => role === "organizer" || role === "admin")) {
    return (
      <Panel className="mx-auto max-w-lg">
        <div className="flex gap-3 text-sm">
          <ShieldAlert className="h-6 w-6 shrink-0 text-warning" />
          <p>Dashboard ini hanya tersedia untuk akun organizer atau admin.</p>
        </div>
      </Panel>
    );
  }
  return <OrganizerTournamentDashboard />;
}

type TournamentSummary = {
  id: string;
  name: string;
  status: string;
  start_date: string;
  end_date: string;
  sanction_status: string;
  referee_assignment_authority: string;
};

function OrganizerTournamentDashboard() {
  const tournamentsQ = useQuery({
    queryKey: ["organizer-tournaments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournaments")
        .select("id, name, status, start_date, end_date, sanction_status, referee_assignment_authority")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  if (tournamentsQ.isLoading) return <p className="text-sm text-muted-foreground">Memuat turnamen…</p>;
  if (tournamentsQ.isError) return <p className="text-sm text-destructive">Data turnamen gagal dimuat.</p>;
  const tournaments = tournamentsQ.data ?? [];
  if (!tournaments.length) {
    return (
      <div>
        <PageHeader eyebrow="Operasional kompetisi" title="Belum ada turnamen" />
        <Panel>
          <p className="text-sm text-muted-foreground">Turnamen yang sudah dibuat akan tampil di dashboard ini.</p>
        </Panel>
      </div>
    );
  }
  return <TournamentRegistrations tournaments={tournaments} />;
}

function TournamentRegistrations({ tournaments }: { tournaments: TournamentSummary[] }) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState(tournaments[0]!.id);
  const [activeTab, setActiveTab] = useState<"schedule" | "draw" | "registration" | "rules" | "fines">("schedule");
  const tournament = tournaments.find((item) => item.id === selectedId) ?? tournaments[0]!;
  const registrationsQ = useQuery({
    queryKey: ["tournament-registrations", tournament.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_registrations")
        .select("id, status, created_at, tournament_categories(code), clubs(name)")
        .eq("tournament_id", tournament.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const registrationIds = (registrationsQ.data ?? []).map((item) => item.id);
  const squadsQ = useQuery({
    queryKey: ["tournament-squad-screening", tournament.id, registrationIds],
    enabled: registrationIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_squad")
        .select("registration_id, screening_status")
        .in("registration_id", registrationIds);
      if (error) throw error;
      return data;
    },
  });
  const updateStatus = useMutation({
    mutationFn: async ({ registrationId, status }: { registrationId: string; status: "approved" | "rejected" }) => {
      const { data, error } = await supabase
        .from("tournament_registrations")
        .update({ status })
        .eq("id", registrationId)
        .eq("status", "pending")
        .select("id")
        .single();
      if (error) throw error;
      return { data, status };
    },
    onSuccess: ({ status }) => {
      toast.success(status === "approved" ? "Pendaftaran disetujui" : "Pendaftaran ditolak");
      void queryClient.invalidateQueries({ queryKey: ["tournament-registrations", tournament.id] });
    },
    onError: () => toast.error("Status pendaftaran gagal diperbarui."),
  });

  const registrations = registrationsQ.data ?? [];
  const squads = squadsQ.data ?? [];
  const squadCounts = new Map<string, number>();
  for (const squad of squads) squadCounts.set(squad.registration_id, (squadCounts.get(squad.registration_id) ?? 0) + 1);
  const pending = registrations.filter((item) => item.status === "pending").length;
  const approved = registrations.filter((item) => item.status === "approved").length;
  const screeningCounts = {
    eligible: squads.filter((item) => item.screening_status === "eligible").length,
    overage: squads.filter((item) => item.screening_status === "overage").length,
    unverified: squads.filter((item) => item.screening_status === "unverified").length,
  };

  return (
    <div>
      <PageHeader eyebrow={`${tournament.start_date} – ${tournament.end_date}`} title={tournament.name}>
        <Link to="/organizer/checkin">
          <Btn variant="signal"><ScanLine className="h-4 w-4" /> Check-in pemain</Btn>
        </Link>
      </PageHeader>
      {tournaments.length > 1 && (
        <Segmented
          className="mb-4 max-w-xl"
          value={tournament.id}
          onChange={setSelectedId}
          options={tournaments.map((item) => ({ value: item.id, label: item.name }))}
        />
      )}
      <Segmented
        className="mb-4 max-w-3xl"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: "schedule", label: "Jadwal" },
          { value: "draw", label: "Drawing & Bagan" },
          { value: "registration", label: "Pendaftaran & Skuad" },
          { value: "rules", label: "Regulasi & Denda Kartu" },
          { value: "fines", label: "Monitoring Denda Kartu" },
        ]}
      />
      {activeTab === "schedule" && <TournamentSchedule tournament={tournament} />}
      {activeTab === "draw" && <OrganizerDrawWorkbench key={tournament.id} initialTournamentId={tournament.id} />}
      {activeTab === "registration" && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Tim terdaftar" value={registrations.length} />
            <Stat label="Pemain terscreening" value={squads.length} />
            <Stat label="Menunggu approval" value={pending} />
            <Stat label="Disetujui" value={approved} />
          </div>
          <Panel className="mt-4">
            <SectionTitle eyebrow="Screening skuad" title="Status pemain" />
            {squadsQ.isError && <p className="text-sm text-destructive">Data screening gagal dimuat.</p>}
            <div className="grid grid-cols-3 gap-3">
              <Stat label="Memenuhi syarat" value={screeningCounts.eligible} />
              <Stat label="Lewat umur" value={screeningCounts.overage} />
              <Stat label="Perlu verifikasi" value={screeningCounts.unverified} />
            </div>
          </Panel>
          <Panel className="mt-4 p-0 sm:p-0">
            <div className="p-4 pb-3 sm:p-5">
              <SectionTitle eyebrow="Pendaftaran masuk" title="Tim peserta" />
            </div>
            {registrationsQ.isLoading && <p className="px-5 pb-4 text-sm text-muted-foreground">Memuat pendaftaran…</p>}
            {registrationsQ.isError && <p className="px-5 pb-4 text-sm text-destructive">Pendaftaran gagal dimuat.</p>}
            {!registrationsQ.isLoading && !registrationsQ.isError && !registrations.length && (
              <p className="border-t px-5 py-5 text-sm text-muted-foreground">Belum ada tim yang mendaftar.</p>
            )}
            {!!registrations.length && (
              <ul className="divide-y border-t">
                {registrations.map((registration) => (
                  <li key={registration.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <Pill tone="pitch">{registration.tournament_categories?.code ?? "Kategori"}</Pill>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{registration.clubs?.name ?? "Klub"}</p>
                      <p className="text-xs text-muted-foreground">
                        {squadCounts.get(registration.id) ?? 0} pemain · {new Date(registration.created_at).toLocaleDateString("id-ID")}
                      </p>
                    </div>
                    <Pill tone={registration.status === "approved" ? "success" : registration.status === "rejected" ? "danger" : "warning"}>
                      {registration.status === "approved" ? "Disetujui" : registration.status === "rejected" ? "Ditolak" : "Menunggu"}
                    </Pill>
                    {registration.status === "pending" && (
                      <div className="flex gap-2">
                        <Btn
                          size="sm"
                          disabled={updateStatus.isPending}
                          onClick={() => updateStatus.mutate({ registrationId: registration.id, status: "approved" })}
                        >
                          <CheckCircle2 className="h-4 w-4" /> Setujui
                        </Btn>
                        <Btn
                          size="sm"
                          variant="outline"
                          disabled={updateStatus.isPending}
                          onClick={() => updateStatus.mutate({ registrationId: registration.id, status: "rejected" })}
                        >
                          <XCircle className="h-4 w-4" /> Tolak
                        </Btn>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
      {activeTab === "rules" && <TournamentRulesForm tournamentId={tournament.id} />}
      {activeTab === "fines" && <TournamentFinesManager tournamentId={tournament.id} />}
    </div>
  );
}

type MatchScheduleItem = {
  id: string;
  tournament_name: string;
  category: string;
  home_team: string;
  away_team: string;
  kickoff_at: string;
  status: string;
  referee_id: string | null;
  referee_confirmed_at: string | null;
  referee_notes: string | null;
  incident_report: string | null;
};

const noRefereeOption = "__no_referee__";

function licenseLevelLabel(level: string) {
  if (level === "C1_NATIONAL") return "C1 Nasional";
  if (level === "C2_PROVINCIAL") return "C2 Provinsi";
  if (level === "C3_DISTRICT") return "C3 Kabupaten/Kota";
  if (level === "GRASSROOTS") return "Grassroots";
  return level;
}

function formatMatchDate(value: string) {
  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getAssignmentErrorMessage(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String(error.message)
        : "";
  if (message.includes("Wasit belum terakreditasi")) {
    return "Lisensi wasit tidak terverifikasi atau sudah kedaluwarsa.";
  }
  if (message.includes("Wasit sedang dalam masa sanksi Komdis")) {
    return "Wasit sedang menjalani sanksi Komdis dan tidak dapat ditugaskan.";
  }
  return message || "Penugasan wasit gagal disimpan.";
}

function TournamentSchedule({ tournament }: { tournament: TournamentSummary }) {
  const queryClient = useQueryClient();
  const [assigningMatch, setAssigningMatch] = useState<MatchScheduleItem | null>(null);
  const [selectedRefereeId, setSelectedRefereeId] = useState("");
  const [reviewingReport, setReviewingReport] = useState<MatchScheduleItem | null>(null);
  const [associationAssignmentInfoOpen, setAssociationAssignmentInfoOpen] = useState(false);
  const isAdminQ = useQuery({
    queryKey: ["organizer-referee-assignment-admin", tournament.id],
    queryFn: async () => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) return false;
      const { data, error } = await supabase.rpc("has_role", {
        _user_id: userData.user.id,
        _role: "admin",
      });
      if (error) throw error;
      return data;
    },
  });

  const matchesQ = useQuery({
    queryKey: ["organizer-match-schedule", tournament.name],
    queryFn: async () => {
      const matchClient = supabase as unknown as {
        from: (table: "matches") => {
          select: (columns: string) => {
            eq: (column: string, value: string) => {
              order: (
                column: string,
                options: { ascending: boolean },
              ) => Promise<{
                data: MatchScheduleItem[] | null;
                error: { message: string } | null;
              }>;
            };
          };
        };
      };
      const { data, error } = await matchClient
        .from("matches")
        .select(
          "id, tournament_name, category, home_team, away_team, kickoff_at, status, referee_id, referee_confirmed_at",
        )
        .eq("tournament_name", tournament.name)
        .order("kickoff_at", { ascending: true });
      if (error) throw error;
      const rows = data ?? [];
      if (!rows.length) return rows;
      const { data: reports } = await (supabase as any).rpc("get_match_referee_reports", {
        p_match_ids: rows.map((row) => row.id),
      });
      const byId = new Map<string, { referee_notes: string | null; incident_report: string | null }>(
        (reports ?? []).map((r: any) => [r.id, r]),
      );
      return rows.map((row) => ({
        ...row,
        referee_notes: byId.get(row.id)?.referee_notes ?? null,
        incident_report: byId.get(row.id)?.incident_report ?? null,
      }));
    },
  });
  const refereesQ = useQuery({
    queryKey: ["accredited-referees"],
    queryFn: fetchAccreditedReferees,
    staleTime: 60_000,
  });
  const assignReferee = useMutation({
    mutationFn: ({ matchId, refereeId }: { matchId: string; refereeId: string | null }) =>
      assignMatchReferee(matchId, refereeId),
    onSuccess: (_, variables) => {
      toast.success(variables.refereeId ? "Wasit berhasil ditugaskan." : "Penugasan wasit dibatalkan.");
      setAssigningMatch(null);
      void queryClient.invalidateQueries({ queryKey: ["organizer-match-schedule", tournament.name] });
    },
    onError: (error) => toast.error(getAssignmentErrorMessage(error)),
  });

  const referees = refereesQ.data ?? [];
  const refereesById = new Map(referees.map((referee) => [referee.userId, referee]));
  const selectedReferee = refereesById.get(selectedRefereeId);
  const matches = matchesQ.data ?? [];

  function openAssignment(match: MatchScheduleItem) {
    setAssigningMatch(match);
    setSelectedRefereeId(match.referee_id ?? "");
  }

  function requestAssignment(match: MatchScheduleItem) {
    if (tournament.referee_assignment_authority !== "delegated_organizer" && isAdminQ.data !== true) {
      setAssociationAssignmentInfoOpen(true);
      return;
    }
    openAssignment(match);
  }

  function saveAssignment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assigningMatch) return;
    const refereeId = selectedRefereeId === noRefereeOption ? null : selectedRefereeId;
    if (!refereeId && !assigningMatch.referee_id) return;
    assignReferee.mutate({ matchId: assigningMatch.id, refereeId });
  }

  return (
    <>
      <Panel className="p-0 sm:p-0">
        <div className="p-4 pb-3 sm:p-5">
          <SectionTitle
            eyebrow="Jadwal pertandingan"
            title="Penugasan wasit"
            action={tournament.referee_assignment_authority === "delegated_organizer"
              ? <Pill tone="success"><ShieldCheck className="h-3 w-3" /> Penugasan Wasit Didelegasikan ke Panitia</Pill>
              : <Pill tone="neutral"><ShieldAlert className="h-3 w-3" /> Wewenang Eksklusif Asosiasi (PSSI)</Pill>}
          />
        </div>
        {matchesQ.isLoading && <p className="border-t px-5 py-5 text-sm text-muted-foreground">Memuat jadwal laga…</p>}
        {matchesQ.isError && <p role="alert" className="border-t px-5 py-5 text-sm text-destructive">Jadwal laga gagal dimuat.</p>}
        {!matchesQ.isLoading && !matchesQ.isError && !matches.length && (
          <p className="border-t px-5 py-5 text-sm text-muted-foreground">Belum ada jadwal pertandingan untuk turnamen ini.</p>
        )}
        {!!matches.length && (
          <ul className="divide-y border-t">
            {matches.map((match) => {
              const referee = match.referee_id ? refereesById.get(match.referee_id) : undefined;
              const hasReport = Boolean(match.referee_notes?.trim() || match.incident_report?.trim());
              return (
                <li key={match.id} className="space-y-3 px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Pill tone="pitch">{match.category}</Pill>
                        <Pill tone={match.status === "completed" ? "success" : "neutral"}>
                          {match.status === "completed" ? "Selesai" : match.status === "in_progress" ? "Berlangsung" : "Terjadwal"}
                        </Pill>
                      </div>
                      <p className="mt-2 text-sm font-semibold">{match.home_team} <span className="text-muted-foreground">vs</span> {match.away_team}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CalendarDays className="h-3.5 w-3.5" /> {formatMatchDate(match.kickoff_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {hasReport && match.status === "completed" && (
                        <Btn size="sm" variant="outline" onClick={() => setReviewingReport(match)}>
                          <FileText className="h-3.5 w-3.5" /> Laporan Wasit Tersedia
                        </Btn>
                      )}
                      <Btn size="sm" variant={match.referee_id ? "outline" : "signal"} onClick={() => requestAssignment(match)}>
                        <UserRoundPlus className="h-3.5 w-3.5" /> {match.referee_id ? "Ganti Wasit" : "Tugaskan Wasit"}
                      </Btn>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
                    {referee ? (
                      <>
                        <span className="font-semibold">{referee.name}</span>
                        <Pill tone="signal">{licenseLevelLabel(referee.licenseLevel)}</Pill>
                        <Pill tone={match.referee_confirmed_at ? "success" : "warning"}>
                          {match.referee_confirmed_at ? "Terkonfirmasi" : "Menunggu Konfirmasi"}
                        </Pill>
                      </>
                    ) : (
                      <Pill tone="neutral">{match.referee_id ? "Wasit ditugaskan" : "Belum Ditugaskan"}</Pill>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Dialog open={associationAssignmentInfoOpen} onOpenChange={setAssociationAssignmentInfoOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Penugasan wasit oleh Asosiasi</DialogTitle>
            <DialogDescription>
              Turnamen ini belum mendelegasikan kewenangan penugasan. Wasit akan ditunjuk langsung oleh Komite Wasit Asosiasi (PSSI).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Btn type="button" onClick={() => setAssociationAssignmentInfoOpen(false)}>Mengerti</Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!assigningMatch} onOpenChange={(open) => { if (!open) setAssigningMatch(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{assigningMatch?.referee_id ? "Ganti wasit pertandingan" : "Tugaskan wasit"}</DialogTitle>
            <DialogDescription>
              {assigningMatch ? `${assigningMatch.home_team} vs ${assigningMatch.away_team} · ${formatMatchDate(assigningMatch.kickoff_at)}` : "Pilih wasit berlisensi aktif."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveAssignment}>
            <label htmlFor="referee-assignment" className="block text-sm font-medium">Wasit terakreditasi</label>
            <select
              id="referee-assignment"
              value={selectedRefereeId}
              onChange={(event) => setSelectedRefereeId(event.target.value)}
              disabled={refereesQ.isLoading || refereesQ.isError || assignReferee.isPending}
              className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm"
            >
              <option value="" disabled>Pilih wasit</option>
              {assigningMatch?.referee_id && <option value={noRefereeOption}>Batalkan penugasan wasit</option>}
              {referees.map((referee) => (
                <option key={referee.userId} value={referee.userId}>
                  {referee.name} · {licenseLevelLabel(referee.licenseLevel)}
                </option>
              ))}
            </select>
            {refereesQ.isLoading && <p className="mt-2 text-xs text-muted-foreground">Memuat lisensi terverifikasi…</p>}
            {refereesQ.isError && <p role="alert" className="mt-2 text-xs text-destructive">Daftar wasit gagal dimuat.</p>}
            {!refereesQ.isLoading && !refereesQ.isError && !referees.length && (
              <p className="mt-2 text-xs text-muted-foreground">Belum ada wasit dengan lisensi aktif.</p>
            )}
            {selectedReferee && (
              <div className="mt-4 rounded-md border bg-muted/40 p-3">
                <p className="text-sm font-semibold">{selectedReferee.name}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Pill tone="signal">{licenseLevelLabel(selectedReferee.licenseLevel)}</Pill>
                  <Pill tone="neutral">No. {selectedReferee.registrationCode}</Pill>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Masa berlaku: {selectedReferee.expiryDate ? new Date(`${selectedReferee.expiryDate}T00:00:00`).toLocaleDateString("id-ID") : "Tanpa kedaluwarsa"}
                </p>
              </div>
            )}
            <DialogFooter className="mt-5">
              <Btn
                type="submit"
                disabled={
                  assignReferee.isPending ||
                  !selectedRefereeId ||
                  (selectedRefereeId === noRefereeOption && !assigningMatch?.referee_id) ||
                  (selectedRefereeId === assigningMatch?.referee_id)
                }
              >
                <ClipboardCheck className="h-4 w-4" />
                {assignReferee.isPending ? "Menyimpan…" : "Simpan Penugasan"}
              </Btn>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reviewingReport} onOpenChange={(open) => { if (!open) setReviewingReport(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Laporan wasit</DialogTitle>
            <DialogDescription>
              {reviewingReport ? `${reviewingReport.home_team} vs ${reviewingReport.away_team} · ${formatMatchDate(reviewingReport.kickoff_at)}` : "Ringkasan laporan pertandingan."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Catatan wasit</p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{reviewingReport?.referee_notes?.trim() || "Tidak ada catatan."}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Laporan insiden</p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{reviewingReport?.incident_report?.trim() || "Tidak ada laporan insiden."}</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
