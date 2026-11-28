import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Stat } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { validateEventInput } from "@/lib/match-events";

export const Route = createFileRoute("/referee_/match/$matchId")({
  head: () => ({ meta: [{ title: "Kontrol Pertandingan · BolaID" }] }),
  component: RefereeMatchPage,
});

type EventKind = "goal" | "own_goal" | "penalty_goal" | "yellow_card" | "red_card" | "substitution";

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

  const matchQ = useQuery({
    queryKey: ["referee-match", matchId],
    queryFn: async () => {
      const { data, error } = await supabase.from("matches").select("*").eq("id", matchId).single();
      if (error) throw error;
      return data;
    },
  });

  const accessQ = useQuery({
    queryKey: ["referee-access", matchId],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;
      const [roles, match] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("matches").select("referee_id").eq("id", matchId).single(),
      ]);
      return match.data?.referee_id === user.id || roles.data?.some((row) => row.role === "organizer" || row.role === "admin") || false;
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

  if (accessQ.isLoading || matchQ.isLoading) return <p>Memuat kontrol pertandingan…</p>;
  if (!accessQ.data) return <Panel><SectionTitle eyebrow="Akses wasit" title="Anda tidak ditugaskan pada laga ini" /></Panel>;

  const match = matchQ.data!;
  const events = (eventsQ.data ?? []) as any[];

  return <div>
    <PageHeader eyebrow="Kontrol pertandingan" title={`${match.home_team} ${match.home_score}–${match.away_score} ${match.away_team}`}>
      <Pill tone={match.status === "in_progress" ? "success" : match.status === "completed" ? "neutral" : "warning"}>{match.status}</Pill>
    </PageHeader>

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
  </div>;
}
