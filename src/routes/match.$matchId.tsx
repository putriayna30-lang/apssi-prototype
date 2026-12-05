import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle } from "lucide-react";
import { PageHeader, Panel, Pill, SectionTitle } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/match/$matchId")({
  head: ({ params }) => ({ meta: [{ title: `DSP Pertandingan · ${params.matchId}` }] }),
  component: PublicMatchSheet,
});

function PublicMatchSheet() {
  const { matchId } = Route.useParams();
  const [realtimeStatus, setRealtimeStatus] = useState<"connecting" | "live" | "fallback">("connecting");

  const matchQ = useQuery({
    queryKey: ["public-match", matchId],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase.from("matches").select("id, tournament_name, category, home_team, away_team, kickoff_at, venue, status, home_score, away_score").eq("id", matchId).single();
      if (error) throw error;
      return data;
    },
  });

  const lineupQ = useQuery({
    queryKey: ["public-match-lineup", matchId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("match_lineups")
        .select("player_id, lineup_type, jersey_number, position, is_captain, checked_in_at, registration:tournament_registrations(club:clubs(name)), player:players(full_name, football_id)")
        .eq("match_id", matchId)
        .order("lineup_type")
        .order("jersey_number");
      if (error) throw error;
      return data ?? [];
    },
  });

  const eventsQ = useQuery({
    queryKey: ["public-match-events", matchId],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("match_events")
        .select("id, minute, event_type, notes, team_id, club:clubs(name), player:players(full_name), assisted:players!match_events_assisted_by_player_id_fkey(full_name), sub_in:players!match_events_sub_in_player_id_fkey(full_name)")
        .eq("match_id", matchId)
        .order("minute")
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    let active = true;
    const refetchMatchData = () => {
      void matchQ.refetch();
      void eventsQ.refetch();
    };
    const channel = supabase
      .channel(`public-match-${matchId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "matches", filter: `id=eq.${matchId}` },
        refetchMatchData,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "match_events", filter: `match_id=eq.${matchId}` },
        refetchMatchData,
      )
      .subscribe((status) => {
        if (active) setRealtimeStatus(status === "SUBSCRIBED" ? "live" : "fallback");
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [matchId, matchQ.refetch, eventsQ.refetch]);

  if (matchQ.isLoading) return <p>Memuat match sheet…</p>;
  if (matchQ.isError) return <Panel>Pertandingan tidak ditemukan.</Panel>;

  const match = matchQ.data!;
  const lineups = lineupQ.data ?? [];
  const events = (eventsQ.data ?? []) as any[];
  const teams = [match.home_team, match.away_team];

  return <div>
    <PageHeader eyebrow={match.tournament_name} title={`${match.home_team} ${match.home_score ?? 0}–${match.away_score ?? 0} ${match.away_team}`}>
      <Pill tone={match.status === "in_progress" ? "success" : match.status === "completed" ? "neutral" : "warning"}>{match.status}</Pill>
      <Pill tone={realtimeStatus === "live" ? "success" : "warning"}>
        <span className={realtimeStatus === "live" ? "text-red-500" : "text-muted-foreground"} aria-hidden="true">●</span>
        Live Match Center · {realtimeStatus === "live" ? "Live" : "Menggunakan sinkronisasi berkala"}
      </Pill>
    </PageHeader>
    <div className="mb-4 flex flex-wrap gap-2 text-xs"><Pill>{match.category}</Pill><Pill>{match.venue}</Pill><Pill>{new Date(match.kickoff_at).toLocaleString("id-ID")}</Pill></div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {teams.map((team) => {
        const rows = lineups.filter((row: any) => row.registration?.club?.name === team);
        const starters = rows.filter((row: any) => row.lineup_type === "starter");
        const substitutes = rows.filter((row: any) => row.lineup_type === "substitute");
        return <Panel key={team} className="p-0">
          <div className="border-b px-5 py-4"><SectionTitle eyebrow={`${starters.filter((row: any) => row.checked_in_at).length}/${starters.length} starter hadir`} title={team} /></div>
          {[{ title: "Starter", rows: starters }, { title: "Cadangan", rows: substitutes }].map((group) => <div key={group.title}>
            <p className="px-5 pt-4 text-xs font-bold uppercase text-muted-foreground">{group.title}</p>
            <ul className="divide-y">
              {group.rows.map((row: any) => <li key={row.player_id} className="flex items-center gap-3 px-5 py-3">
                {row.checked_in_at ? <CheckCircle2 className="h-5 w-5 text-success" /> : <Circle className="h-5 w-5 text-muted-foreground" />}
                <span className="w-7 font-mono text-sm font-bold">{row.jersey_number}</span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{row.player?.full_name}</p><p className="text-xs text-muted-foreground">{row.position}</p></div>
                {row.is_captain && <Pill tone="signal">Kapten</Pill>}
              </li>)}
            </ul>
          </div>)}
        </Panel>;
      })}
    </div>
    <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1fr]">
      <Panel>
        <SectionTitle eyebrow="Match Center" title="Timeline Live" />
        <div className="space-y-2">
          {events.map((event) => <div key={event.id} className="flex items-center gap-3 rounded-xl border p-3">
            <Pill>{event.minute}'</Pill>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{event.event_type.replaceAll("_", " ")} · {event.club?.name}</p>
              <p className="text-xs text-muted-foreground">{event.player?.full_name ?? "Own goal"}{event.assisted?.full_name ? ` · Assist ${event.assisted.full_name}` : ""}{event.sub_in?.full_name ? ` · Masuk ${event.sub_in.full_name}` : ""}</p>
            </div>
          </div>)}
          {!events.length && <p className="text-sm text-muted-foreground">Belum ada kejadian pertandingan.</p>}
        </div>
      </Panel>
      <Panel>
        <SectionTitle eyebrow="Ringkasan" title="Kartu & Pergantian" />
        <div className="space-y-2">
          {events.filter((event) => ["yellow_card", "red_card", "substitution"].includes(event.event_type)).map((event) => <div key={event.id} className="rounded-xl border p-3"><Pill>{event.minute}'</Pill><p className="mt-2 text-sm font-semibold">{event.event_type.replaceAll("_", " ")}</p><p className="text-xs text-muted-foreground">{event.player?.full_name ?? "Pemain"}{event.sub_in?.full_name ? ` → ${event.sub_in.full_name}` : ""}</p></div>)}
          {!events.some((event) => ["yellow_card", "red_card", "substitution"].includes(event.event_type)) && <p className="text-sm text-muted-foreground">Belum ada kartu atau pergantian.</p>}
        </div>
      </Panel>
    </div>
  </div>;
}
