import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { BadgeCheck, ClipboardCheck, FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Stat, buttonVariants } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { validateEventInput } from "@/lib/match-events";
import { confirmMatchAssignment, submitMatchRefereeReport } from "@/lib/referee";

export const Route = createFileRoute("/referee_/match/$matchId")({
  head: () => ({ meta: [{ title: "Kontrol Pertandingan · BolaID" }] }),
  component: RefereeMatchPage,
});

type EventKind = "goal" | "own_goal" | "penalty_goal" | "yellow_card" | "red_card" | "substitution";

type RefereeMatchRecord = {
  id: string;
  tournament_name: string;
  category: string;
  home_team: string;
  away_team: string;
  home_score: number;
  away_score: number;
  kickoff_at: string;
  venue: string;
  status: string;
  referee_id: string | null;
  referee_confirmed_at: string | null;
  referee_notes: string | null;
  incident_report: string | null;
  match_report_submitted_at: string | null;
};

function RefereeMatchPage() {
  const { matchId } = Route.useParams();
  const qc = useQueryClient();
  const [teamId, setTeamId] = useState("");
  const [eventType, setEventType] = useState<EventKind>("goal");
  const [playerId, setPlayerId] = useState("");
  const [assistId, setAssistId] = useState("");
  const [subInId, setSubInId] = useState("");
  const [minute, setMinute] = useState("");
  const [message, setMessage] = useState("");
  const [refereeNotes, setRefereeNotes] = useState("");
  const [incidentReport, setIncidentReport] = useState("");

  const currentUserQ = useQuery({
    queryKey: ["referee-match-user", matchId],
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return data.user;
    },
  });

  const matchQ = useQuery({
    queryKey: ["referee-match", matchId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("matches")
        .select("id, tournament_name, category, home_team, away_team, home_score, away_score, kickoff_at, venue, status, referee_id, referee_confirmed_at, match_report_submitted_at")
        .eq("id", matchId)
        .single();
      if (error) throw error;
      const { data: reports } = await (supabase as any).rpc("get_match_referee_reports", { p_match_ids: [matchId] });
      const report = (reports ?? [])[0];
      return { ...data, referee_notes: report?.referee_notes ?? null, incident_report: report?.incident_report ?? null } as RefereeMatchRecord;
    },
  });

  const rolesQ = useQuery({
    queryKey: ["referee-match-roles", currentUserQ.data?.id],
    enabled: !!currentUserQ.data,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", currentUserQ.data!.id);
      if (error) throw error;
      return data.map((item) => item.role);
    },
  });

  const lineupQ = useQuery({
    queryKey: ["referee-lineups", matchId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("match_lineups").select("player_id, lineup_type, checked_in_at, registration:tournament_registrations(club:clubs(id, name)), player:players(id, full_name, football_id)").eq("match_id", matchId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const eventsQ = useQuery({
    queryKey: ["referee-events", matchId],
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("match_events").select("*, club:clubs(name), player:players(full_name), assisted:players!match_events_assisted_by_player_id_fkey(full_name), sub_in:players!match_events_sub_in_player_id_fkey(full_name)").eq("match_id", matchId).order("minute").order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const teams = useMemo(() => {
    const rows = (lineupQ.data ?? []) as any[];
    return Array.from(new Map(rows.map((row) => [row.registration?.club?.id, row.registration?.club])).values()).filter(Boolean) as any[];
  }, [lineupQ.data]);

  const activeTeamLineup = useMemo(() => {
    const rows = (lineupQ.data ?? []) as any[];
    return rows.filter((row) => row.registration?.club?.id === teamId);
  }, [lineupQ.data, teamId]);

  const setStatus = useMutation({
    mutationFn: async (status: "in_progress" | "completed") => {
      const { error } = await supabase.from("matches").update({ status }).eq("id", matchId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["referee-match", matchId] });
      setMessage("Status pertandingan diperbarui");
    },
    onError: (error: Error) => setMessage(error.message),
  });

  const confirmAssignment = useMutation({
    mutationFn: () => confirmMatchAssignment(matchId),
    onSuccess: () => {
      toast.success("Jadwal penugasan dikonfirmasi.");
      void qc.invalidateQueries({ queryKey: ["referee-match", matchId] });
      void qc.invalidateQueries({ queryKey: ["referee-dashboard-matches"] });
    },
    onError: (error: Error) => toast.error(error.message || "Konfirmasi jadwal gagal disimpan."),
  });

  const submitOfficialReport = useMutation({
    mutationFn: () =>
      submitMatchRefereeReport(matchId, refereeNotes, incidentReport, matchQ.data?.status),
    onSuccess: () => {
      toast.success("Laporan resmi pertandingan berhasil dikirim.");
      void qc.invalidateQueries({ queryKey: ["referee-match", matchId] });
      void qc.invalidateQueries({ queryKey: ["referee-dashboard-matches"] });
    },
    onError: (error: Error) => toast.error(error.message || "Laporan resmi gagal dikirim."),
  });

  const addEvent = useMutation({
    mutationFn: async (event: Record<string, unknown>) => {
      const { error } = await (supabase as any).from("match_events").insert(event);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["referee-events", matchId] });
      qc.invalidateQueries({ queryKey: ["referee-match", matchId] });
      setMessage("Event pertandingan dicatat");
      setPlayerId(""); setAssistId(""); setSubInId(""); setMinute("");
    },
    onError: (error: Error) => setMessage(error.message),
  });

  const deleteEvent = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from("match_events").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["referee-events", matchId] });
      qc.invalidateQueries({ queryKey: ["referee-match", matchId] });
    },
  });

  function submitEvent(event: FormEvent) {
    event.preventDefault();
    const parsedMinute = Number(minute);
    const validation = validateEventInput({
      eventType,
      teamId,
      playerId: eventType === "own_goal" ? null : playerId || null,
      assistedByPlayerId: assistId || null,
      subInPlayerId: eventType === "substitution" ? subInId || null : null,
      minute: parsedMinute,
    }, activeTeamLineup.map((row: any) => ({ playerId: row.player_id, lineupType: row.lineup_type, checkedIn: !!row.checked_in_at })));
    if (!validation.valid) { setMessage(validation.errors.join(". ")); return; }

    addEvent.mutate({
      match_id: matchId,
      team_id: teamId,
      player_id: eventType === "own_goal" ? null : playerId,
      assisted_by_player_id: assistId || null,
      sub_in_player_id: eventType === "substitution" ? subInId : null,
      event_type: eventType,
      minute: parsedMinute,
    });
  }

  if (
    currentUserQ.isLoading ||
    matchQ.isLoading ||
    (!!currentUserQ.data && rolesQ.isLoading)
  ) {
    return <p className="text-sm text-muted-foreground">Memuat kontrol pertandingan…</p>;
  }
  if (!currentUserQ.data) {
    return (
      <Panel>
        <SectionTitle eyebrow="Autentikasi Diperlukan" title="Masuk untuk membuka kontrol laga" />
        <p className="text-sm text-muted-foreground">
          Kontrol pertandingan hanya tersedia bagi wasit resmi berlisensi yang ditugaskan atau
          panitia terverifikasi. Masuk untuk memeriksa akses Anda ke laga ini.
        </p>
        <Link
          to="/auth"
          search={{ redirect: `/referee/match/${matchId}` }}
          className={buttonVariants({ variant: "signal", className: "mt-4" })}
        >
          Masuk ke Akun Wasit
        </Link>
      </Panel>
    );
  }
  if (matchQ.isError || !matchQ.data) {
    return <Panel><SectionTitle eyebrow="Kontrol laga" title="Data pertandingan gagal dimuat" /></Panel>;
  }
  if (rolesQ.isError) {
    return <Panel><SectionTitle eyebrow="Akses wasit" title="Status akses gagal diverifikasi" /></Panel>;
  }

  const match = matchQ.data;
  const assignedReferee = match.referee_id === currentUserQ.data.id;
  const organizerAccess = rolesQ.data?.some((role) => role === "organizer" || role === "admin") ?? false;
  if (!assignedReferee && !organizerAccess) {
    return <Panel><SectionTitle eyebrow="Akses wasit" title="Anda tidak ditugaskan pada laga ini" /></Panel>;
  }

  const events = (eventsQ.data ?? []) as any[];

  return <div>
    <PageHeader eyebrow="Kontrol pertandingan" title={`${match.home_team} ${match.home_score}–${match.away_score} ${match.away_team}`}>
      <Pill tone={match.status === "in_progress" ? "success" : match.status === "completed" ? "neutral" : "warning"}>{match.status}</Pill>
    </PageHeader>

    <Panel className="mb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionTitle eyebrow="Penugasan wasit" title="Konfirmasi jadwal" />
          <p className="text-sm text-muted-foreground">
            {match.referee_confirmed_at
              ? `Dikonfirmasi ${new Date(match.referee_confirmed_at).toLocaleString("id-ID")}`
              : "Jadwal pertandingan menunggu konfirmasi wasit."}
          </p>
        </div>
        <Pill tone={match.referee_confirmed_at ? "success" : "warning"}>
          {match.referee_confirmed_at ? "Terkonfirmasi" : "Menunggu Konfirmasi"}
        </Pill>
      </div>
      {!match.referee_confirmed_at && match.status !== "completed" && assignedReferee && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-sm text-muted-foreground">Konfirmasi bahwa Anda menerima tugas memimpin laga ini.</p>
          <Btn disabled={confirmAssignment.isPending} onClick={() => confirmAssignment.mutate()}>
            <ClipboardCheck className="h-4 w-4" />
            {confirmAssignment.isPending ? "Menyimpan…" : "Konfirmasi Jadwal"}
          </Btn>
        </div>
      )}
    </Panel>

    <div className="mb-4 flex flex-wrap gap-2">
      {match.status === "scheduled" && <Btn onClick={() => setStatus.mutate("in_progress")}>Mulai Kickoff</Btn>}
      {match.status === "in_progress" && <><Btn variant="chalkOutline" onClick={() => setMessage("Babak 1 ditandai selesai. Pertandingan masih berlangsung.")}>Selesai Babak 1</Btn><Btn onClick={() => setStatus.mutate("completed")}>Selesai Pertandingan</Btn></>}
    </div>

    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
      <Panel>
        <SectionTitle eyebrow="Quick action" title="Catat kejadian" />
        <form onSubmit={submitEvent} className="space-y-3">
          <select aria-label="Jenis event" value={eventType} onChange={(e) => setEventType(e.target.value as EventKind)} className="h-10 w-full rounded-lg border bg-background px-3"><option value="goal">Gol</option><option value="penalty_goal">Gol Penalti</option><option value="own_goal">Own Goal</option><option value="yellow_card">Kartu Kuning</option><option value="red_card">Kartu Merah</option><option value="substitution">Pergantian</option></select>
          <select aria-label="Tim event" value={teamId} onChange={(e) => { setTeamId(e.target.value); setPlayerId(""); setAssistId(""); setSubInId(""); }} className="h-10 w-full rounded-lg border bg-background px-3"><option value="">Pilih tim</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select>
          {eventType !== "own_goal" && <select aria-label="Pemain event" value={playerId} onChange={(e) => setPlayerId(e.target.value)} className="h-10 w-full rounded-lg border bg-background px-3"><option value="">Pilih pemain</option>{activeTeamLineup.filter((row: any) => eventType !== "substitution" || row.lineup_type === "starter").map((row: any) => <option key={row.player_id} value={row.player_id}>{row.player.full_name}{row.checked_in_at ? "" : " — belum check-in"}</option>)}</select>}
          {(eventType === "goal" || eventType === "penalty_goal") && <select aria-label="Assist" value={assistId} onChange={(e) => setAssistId(e.target.value)} className="h-10 w-full rounded-lg border bg-background px-3"><option value="">Assist (opsional)</option>{activeTeamLineup.map((row: any) => <option key={row.player_id} value={row.player_id}>{row.player.full_name}</option>)}</select>}
          {eventType === "substitution" && <select aria-label="Pemain masuk" value={subInId} onChange={(e) => setSubInId(e.target.value)} className="h-10 w-full rounded-lg border bg-background px-3"><option value="">Pemain masuk dari cadangan</option>{activeTeamLineup.filter((row: any) => row.lineup_type === "substitute").map((row: any) => <option key={row.player_id} value={row.player_id}>{row.player.full_name}</option>)}</select>}
          <input aria-label="Menit" type="number" min="0" max="180" value={minute} onChange={(e) => setMinute(e.target.value)} placeholder="Menit" className="h-10 w-full rounded-lg border bg-background px-3" />
          {message && <Pill tone="warning">{message}</Pill>}
          <Btn type="submit" disabled={match.status === "completed" || addEvent.isPending} className="w-full">Catat Event</Btn>
        </form>
      </Panel>

      <Panel>
        <SectionTitle eyebrow="Timeline live" title={`${events.length} kejadian`} />
        <div className="space-y-2">{events.map((event) => <div key={event.id} className="flex items-center gap-3 rounded-xl border p-3"><Pill>{event.minute}'</Pill><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{event.event_type.replace("_", " ")} · {event.club?.name}</p><p className="text-xs text-muted-foreground">{event.player?.full_name ?? "Tim lawan"}{event.assisted?.full_name ? ` · Assist ${event.assisted.full_name}` : ""}{event.sub_in?.full_name ? ` · Masuk ${event.sub_in.full_name}` : ""}</p></div>{match.status !== "completed" && <button aria-label="Hapus event" onClick={() => deleteEvent.mutate(event.id)} className="rounded-lg p-2 hover:bg-muted"><Trash2 className="h-4 w-4" /></button>}</div>)}</div>
        {!events.length && <p className="text-sm text-muted-foreground">Belum ada kejadian pertandingan.</p>}
      </Panel>
    </div>

    {match.status === "completed" && (
      <Panel className="mt-4">
        <SectionTitle eyebrow="Digital Match Sheet" title="Laporan resmi wasit" />
        {match.match_report_submitted_at ? (
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Pill tone="success"><BadgeCheck className="h-3.5 w-3.5" /> Laporan Resmi Terkirim</Pill>
              <span className="text-xs text-muted-foreground">
                {new Date(match.match_report_submitted_at).toLocaleString("id-ID")}
              </span>
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Catatan Wasit</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{match.referee_notes || "Tidak ada catatan."}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Laporan Insiden</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{match.incident_report || "Tidak ada laporan insiden."}</p>
              </div>
            </div>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              submitOfficialReport.mutate();
            }}
          >
            <div>
              <label htmlFor="referee-notes" className="block text-sm font-medium">Catatan Wasit</label>
              <textarea
                id="referee-notes"
                value={refereeNotes}
                onChange={(event) => setRefereeNotes(event.target.value)}
                rows={4}
                maxLength={5000}
                placeholder="Ringkasan jalannya pertandingan…"
                className="mt-2 w-full resize-y rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="incident-report" className="block text-sm font-medium">Laporan Insiden</label>
              <textarea
                id="incident-report"
                value={incidentReport}
                onChange={(event) => setIncidentReport(event.target.value)}
                rows={4}
                maxLength={5000}
                placeholder="Catat keributan, kartu merah, atau pelanggaran fair play…"
                className="mt-2 w-full resize-y rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <p className="text-xs text-muted-foreground">Isi minimal salah satu bagian sebelum mengirim laporan.</p>
            <Btn type="submit" disabled={submitOfficialReport.isPending}>
              <FileText className="h-4 w-4" />
              {submitOfficialReport.isPending ? "Mengirim…" : "Kirim Laporan Resmi"}
            </Btn>
          </form>
        )}
      </Panel>
    )}
  </div>;
}
