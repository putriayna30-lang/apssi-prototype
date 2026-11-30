import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Btn, PageHeader, Panel, Pill, SectionTitle } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/coach_/report")({
  head: () => ({
    meta: [
      { title: "Laporan Pertandingan · BolaID" },
      { name: "description", content: "Evaluasi pertandingan & perkembangan." },
      { property: "og:title", content: "Laporan Pertandingan · BolaID" },
      { property: "og:description", content: "Evaluasi pertandingan & perkembangan." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PCoachreport,
});

type EvaluationDraft = {
  match_id: string;
  player_id: string;
  technique_rating: number;
  tactics_rating: number;
  physical_rating: number;
  mental_rating: number;
  coach_notes: string;
  strengths: string[];
  improvements: string[];
};

function PCoachreport() {
  const qc = useQueryClient();
  const [matchId, setMatchId] = useState("");
  const [drafts, setDrafts] = useState<Record<string, EvaluationDraft>>({});
  const [message, setMessage] = useState("");

  const matchesQ = useQuery({
    queryKey: ["coach-evaluation-matches"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select("id, tournament_name, category, home_team, away_team, kickoff_at, venue, status, home_score, away_score")
        .in("status", ["in_progress", "completed"])
        .order("kickoff_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const selectedMatchId = matchId || matchesQ.data?.[0]?.id || "";

  const lineupQ = useQuery({
    queryKey: ["coach-evaluation-lineup", selectedMatchId],
    enabled: !!selectedMatchId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("match_lineups")
        .select("player_id, lineup_type, jersey_number, checked_in_at, player:players(id, full_name, football_id, position)")
        .eq("match_id", selectedMatchId)
        .order("lineup_type")
        .order("jersey_number");
      if (error) throw error;
      return data ?? [];
    },
  });

  const evaluationQ = useQuery({
    queryKey: ["coach-match-evaluations", selectedMatchId],
    enabled: !!selectedMatchId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("match_evaluations")
        .select("player_id, technique_rating, tactics_rating, physical_rating, mental_rating, coach_notes, strengths, improvements")
        .eq("match_id", selectedMatchId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const players = useMemo(() => (lineupQ.data ?? []) as any[], [lineupQ.data]);

  useEffect(() => {
    const existing = new Map<string, any>((evaluationQ.data ?? []).map((row: any) => [row.player_id, row]));
    setDrafts(Object.fromEntries(players.map((row: any) => {
      const saved = existing.get(row.player_id);
      return [row.player_id, {
        match_id: selectedMatchId,
        player_id: row.player_id,
        technique_rating: saved?.technique_rating ?? 70,
        tactics_rating: saved?.tactics_rating ?? 70,
        physical_rating: saved?.physical_rating ?? 70,
        mental_rating: saved?.mental_rating ?? 70,
        coach_notes: saved?.coach_notes ?? "",
        strengths: saved?.strengths ?? [],
        improvements: saved?.improvements ?? [],
      }];
    })));
  }, [players, evaluationQ.data, selectedMatchId]);

  const save = useMutation({
    mutationFn: async () => {
      const payload = Object.values(drafts).filter((draft) => draft.match_id);
      if (!payload.length) throw new Error("Tidak ada pemain pada DSP laga ini");
      const { data, error } = await (supabase as any).rpc("upsert_match_evaluations", { p_evaluations: payload });
      if (error) throw error;
      return data as number;
    },
    onSuccess: (count) => {
      setMessage(`${count} evaluasi pemain berhasil disimpan`);
      qc.invalidateQueries({ queryKey: ["coach-match-evaluations", selectedMatchId] });
    },
    onError: (error: Error) => setMessage(error.message),
  });

  function updateDraft(playerId: string, patch: Partial<EvaluationDraft>) {
    setDrafts((current) => ({ ...current, [playerId]: { ...current[playerId], ...patch } as EvaluationDraft }));
  }

  const selectedMatch = matchesQ.data?.find((match) => match.id === selectedMatchId);
  return (
    <div>
      <PageHeader eyebrow="Pelatih" title="Evaluasi Pasca-Laga" />
      <div className="no-scrollbar -mx-1 mb-4 flex gap-2 overflow-x-auto px-1">
        {matchesQ.data?.map((match) => (
          <button key={match.id} onClick={() => setMatchId(match.id)} className={`shrink-0 rounded-xl border px-4 py-2 text-left ${match.id === selectedMatchId ? "bg-secondary" : "bg-card"}`}>
            <p className="text-sm font-bold">{match.home_team} {match.home_score}–{match.away_score} {match.away_team}</p>
            <p className="text-xs text-muted-foreground">{match.category} · {match.status}</p>
          </button>
        ))}
      </div>

      {selectedMatch && (
        <div className="mb-4 flex flex-wrap gap-2"><Pill>{selectedMatch.tournament_name}</Pill><Pill tone={selectedMatch.status === "completed" ? "success" : "warning"}>{selectedMatch.status}</Pill></div>
      )}

      {lineupQ.isLoading ? <p className="text-sm text-muted-foreground">Memuat lineup…</p> : (
        <div className="space-y-3">
          {players.map((row: any) => {
            const draft = drafts[row.player_id];
            if (!draft) return null;
            const ratings = [
              ["Teknik", "technique_rating"], ["Taktik", "tactics_rating"], ["Fisik", "physical_rating"], ["Mental", "mental_rating"],
            ] as const;
            return (
              <Panel key={row.player_id}>
                <div className="flex items-start justify-between gap-3"><div><p className="font-bold">{row.player.full_name}</p><p className="text-xs text-muted-foreground">#{row.jersey_number} · {row.lineup_type}{row.checked_in_at ? " · Check-in" : " · Belum hadir"}</p></div><Pill tone={row.checked_in_at ? "success" : "neutral"}>{row.checked_in_at ? "Siap dinilai" : "Tidak hadir"}</Pill></div>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {ratings.map(([label, field]) => (
                    <label key={field} className="text-xs font-semibold"><span className="flex justify-between"><span>{label}</span><span className="font-mono">{draft[field]}</span></span><input type="range" min="1" max="100" value={draft[field]} onChange={(event) => updateDraft(row.player_id, { [field]: Number(event.target.value) })} className="mt-2 w-full" /></label>
                  ))}
                </div>
                <textarea value={draft.coach_notes} onChange={(event) => updateDraft(row.player_id, { coach_notes: event.target.value })} placeholder="Catatan pelatih" className="mt-3 min-h-20 w-full rounded-lg border bg-background p-3 text-sm" />
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <input value={draft.strengths.join(", ")} onChange={(event) => updateDraft(row.player_id, { strengths: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) })} placeholder="Kekuatan, dipisah koma" className="h-10 rounded-lg border bg-background px-3 text-sm" />
                  <input value={draft.improvements.join(", ")} onChange={(event) => updateDraft(row.player_id, { improvements: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) })} placeholder="Area berkembang, dipisah koma" className="h-10 rounded-lg border bg-background px-3 text-sm" />
                </div>
              </Panel>
            );
          })}
          {!players.length && <Panel><p className="text-sm text-muted-foreground">Belum ada pemain DSP pada laga ini.</p></Panel>}
        </div>
      )}

      {message && <Pill tone="warning" className="mt-4">{message}</Pill>}
      <Btn className="mt-4 w-full" disabled={!players.length || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Menyimpan…" : "Simpan Evaluasi Laga"}</Btn>
    </div>
  );
}
