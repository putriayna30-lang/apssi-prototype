import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarClock, MapPin } from "lucide-react";
import { Panel, Pill, SectionTitle, Segmented, buttonVariants } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import {
  groupMatchesByGroup,
  groupMatchesByRound,
  groupMatchesByStage,
  tournamentStageLabels,
  tournamentStageOrder,
  type TournamentBracketMatch,
} from "@/lib/tournament-bracket";
import { cn } from "@/lib/utils";

export interface TournamentBracketViewerProps {
  tournamentId: string;
  categoryId: string;
  format?: string;
}

type BracketMatch = TournamentBracketMatch & {
  id: string;
  home_team: string;
  away_team: string;
  home_score: number;
  away_score: number;
  kickoff_at: string;
  status: string;
  venue: string;
};

type DrawRecord = { format: string; status: string } | null;

const EMPTY_DRAW_MESSAGE =
  "Bagan dan jadwal pertandingan resmi untuk kategori ini belum diundi oleh panitia pelaksana.";

export function TournamentBracketViewer({
  tournamentId,
  categoryId,
  format: formatProp,
}: TournamentBracketViewerProps) {
  const [view, setView] = useState<"groups" | "knockout">("groups");
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const drawQ = useQuery({
    queryKey: ["public-tournament-draw", tournamentId, categoryId],
    refetchInterval: 10_000,
    queryFn: async () => {
      const [drawResult, matchResult] = await Promise.all([
        supabase
          .from("tournament_draws")
          .select("format, status")
          .eq("tournament_id", tournamentId)
          .eq("category_id", categoryId)
          .maybeSingle(),
        supabase
          .from("matches")
          .select("id, home_team, away_team, home_score, away_score, stage, group_name, round_number, match_order, kickoff_at, status, venue")
          .eq("tournament_id", tournamentId)
          .eq("category_id", categoryId)
          .order("round_number")
          .order("match_order"),
      ]);
      if (drawResult.error) throw drawResult.error;
      if (matchResult.error) throw matchResult.error;
      return {
        draw: drawResult.data as DrawRecord,
        matches: (matchResult.data ?? []) as BracketMatch[],
      };
    },
  });

  if (drawQ.isLoading) {
    return <p className="text-sm text-muted-foreground">Memuat bagan dan jadwal…</p>;
  }
  if (drawQ.isError) {
    return <Panel><p className="text-sm text-destructive">Bagan dan jadwal pertandingan gagal dimuat.</p></Panel>;
  }

  const draw = drawQ.data?.draw;
  const matches = drawQ.data?.matches ?? [];
  if (!draw || !matches.length) {
    return <Panel><p className="text-sm text-muted-foreground">{EMPTY_DRAW_MESSAGE}</p></Panel>;
  }

  const format = formatProp ?? draw.format;
  if (format === "group_knockout") {
    const groups = groupMatchesByGroup(matches.filter((match) => match.stage === "group"));
    const groupNames = [...groups.keys()];
    const activeGroup = selectedGroup && groups.has(selectedGroup) ? selectedGroup : groupNames[0];
    const knockoutMatches = matches.filter((match) => match.stage !== "group");

    return (
      <div className="space-y-4">
        <Segmented
          options={[
            { value: "groups", label: "Fase Grup" },
            { value: "knockout", label: "Babak Gugur" },
          ] as const}
          value={view}
          onChange={setView}
          className="max-w-sm"
        />
        {view === "groups" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {groupNames.map((groupName) => (
                <button
                  key={groupName}
                  type="button"
                  onClick={() => setSelectedGroup(groupName)}
                  aria-pressed={activeGroup === groupName}
                  className={cn(
                    "rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    activeGroup === groupName && "ring-2 ring-ring ring-offset-2 ring-offset-background",
                  )}
                >
                  <Pill tone={activeGroup === groupName ? "pitch" : "neutral"}>
                    {displayGroupName(groupName)}
                  </Pill>
                </button>
              ))}
            </div>
            {activeGroup ? (
              <MatchList matches={groups.get(activeGroup) ?? []} title={displayGroupName(activeGroup)} />
            ) : (
              <Panel><p className="text-sm text-muted-foreground">Belum ada pertandingan fase grup.</p></Panel>
            )}
          </div>
        ) : (
          <EliminationBracket matches={knockoutMatches} />
        )}
      </div>
    );
  }

  if (format === "single_elimination") {
    return <EliminationBracket matches={matches} />;
  }

  if (["half_round_robin", "full_round_robin", "swiss_system"].includes(format)) {
    return (
      <div className="space-y-4">
        {[...groupMatchesByRound(matches).entries()].map(([round, roundMatches]) => (
          <MatchList
            key={round}
            matches={roundMatches}
            title={format === "swiss_system" ? `Babak ${round}` : `Matchday ${round}`}
          />
        ))}
      </div>
    );
  }

  return <Panel><p className="text-sm text-muted-foreground">Format drawing belum dikenali.</p></Panel>;
}

function EliminationBracket({ matches }: { matches: BracketMatch[] }) {
  const grouped = groupMatchesByStage(matches);
  const thirdPlaceMatches = grouped.get("third_place") ?? [];
  const stages = tournamentStageOrder
    .filter((stage) => stage !== "third_place" && grouped.has(stage))
    .map((stage) => [stage, grouped.get(stage)!] as const);

  return (
    <div className="space-y-4">
      {stages.length ? (
        <div className="no-scrollbar flex items-start gap-4 overflow-x-auto pb-2">
          {stages.map(([stage, stageMatches]) => (
            <section key={stage} className="w-72 shrink-0 space-y-3">
              <SectionTitle title={tournamentStageLabels[stage] ?? stage} />
              {stageMatches.map((match, index) => (
                <TournamentMatchCard key={match.id} match={match} index={index} />
              ))}
            </section>
          ))}
        </div>
      ) : (
        <Panel><p className="text-sm text-muted-foreground">Belum ada pertandingan babak gugur.</p></Panel>
      )}
      {thirdPlaceMatches.length > 0 && (
        <section className="border-t pt-4">
          <SectionTitle eyebrow="Laga khusus" title="Perebutan Juara 3" />
          <div className="grid gap-3 sm:grid-cols-2">
            {thirdPlaceMatches.map((match, index) => <TournamentMatchCard key={match.id} match={match} index={index} />)}
          </div>
        </section>
      )}
    </div>
  );
}

function MatchList({ matches, title }: { matches: BracketMatch[]; title: string }) {
  return (
    <section>
      <SectionTitle title={title} />
      {matches.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {matches.map((match, index) => <TournamentMatchCard key={match.id} match={match} index={index} />)}
        </div>
      ) : (
        <Panel><p className="text-sm text-muted-foreground">Belum ada pertandingan untuk babak ini.</p></Panel>
      )}
    </section>
  );
}

export function TournamentMatchCard({ match, index }: { match: BracketMatch; index: number }) {
  const completed = match.status === "completed";
  const homeWon = completed && match.home_score > match.away_score;
  const awayWon = completed && match.away_score > match.home_score;
  const status = match.status === "in_progress"
    ? { label: "Live", tone: "success" as const }
    : completed
      ? { label: "Selesai", tone: "neutral" as const }
      : { label: "Dijadwalkan", tone: "warning" as const };
  const kickoff = new Date(match.kickoff_at);

  return (
    <Panel className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">
          Laga {match.match_order ?? index + 1}
        </p>
        <Pill tone={status.tone}>{status.label}</Pill>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <p className={cn("min-w-0 flex-1 truncate text-sm", homeWon && "font-extrabold")}>{match.home_team}</p>
          {completed && <span className="font-mono text-sm font-bold tabular">{match.home_score}</span>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className={cn("min-w-0 flex-1 truncate text-sm", awayWon && "font-extrabold")}>{match.away_team}</p>
          {completed && <span className="font-mono text-sm font-bold tabular">{match.away_score}</span>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />{kickoff.toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
        {match.venue && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{match.venue}</span>}
      </div>
      <Link
        to="/match/$matchId"
        params={{ matchId: match.id }}
        className={buttonVariants({ variant: "outline", size: "sm", className: "w-full" })}
      >
        Lihat Match Sheet
      </Link>
    </Panel>
  );
}

function displayGroupName(name: string): string {
  return name.replace(/^Group\s+/i, "Grup ");
}