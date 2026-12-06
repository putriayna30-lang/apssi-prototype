import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { CalendarX2, ChevronLeft, ChevronRight, MapPin, RotateCcw, Search } from "lucide-react";
import { PageHeader, Panel, Pill, Segmented, buttonVariants } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/schedule")({
  head: () => ({
    meta: [
      { title: "Jadwal Minggu Ini · BolaID" },
      {
        name: "description",
        content:
          "Agenda latihan, pertandingan, penugasan wasit, dan jatuh tempo — menyesuaikan peran Anda.",
      },
      { property: "og:title", content: "Jadwal · BolaID" },
      {
        property: "og:description",
        content: "Satu kalender untuk pemain, orang tua, SSB, pelatih, dan wasit.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SchedulePage,
});

type StatusFilter = "all" | "scheduled" | "in_progress" | "completed";

const STANDARD_CATEGORIES = ["U-10", "U-12", "U-13", "U-15", "U-17", "Senior"];

function SchedulePage() {
  const queryClient = useQueryClient();
  const [weekOffset, setWeekOffset] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [tournamentFilter, setTournamentFilter] = useState("all");
  const [selectedDayKey, setSelectedDayKey] = useState<string | "all">("all");
  const days = useMemo(() => getWeek(weekOffset), [weekOffset]);
  const firstDay = days[0]?.date ?? new Date();
  const lastDay = days[days.length - 1]?.date ?? firstDay;
  const weekStart = firstDay;
  const weekEnd = new Date(lastDay);
  weekEnd.setHours(23, 59, 59, 999);
  const matchesQ = useQuery({
    queryKey: ["public-schedule-matches", localDateKey(weekStart)],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select(
          "id, tournament_name, category, home_team, away_team, kickoff_at, venue, status, home_score, away_score",
        )
        .in("status", ["scheduled", "in_progress", "completed"])
        .gte("kickoff_at", weekStart.toISOString())
        .lte("kickoff_at", weekEnd.toISOString())
        .order("kickoff_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    setSelectedDayKey("all");
  }, [weekOffset]);

  useEffect(() => {
    const channel = supabase
      .channel("public:matches")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "matches" },
        () => void queryClient.invalidateQueries({ queryKey: ["public-schedule-matches"] }),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "matches" },
        () => void queryClient.invalidateQueries({ queryKey: ["public-schedule-matches"] }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const availableCategories = useMemo(() => {
    const categories = new Set(STANDARD_CATEGORIES);
    (matchesQ.data ?? []).forEach((match) => {
      if (match.category) categories.add(match.category);
    });
    return [...categories].sort((a, b) => a.localeCompare(b, "id-ID", { numeric: true }));
  }, [matchesQ.data]);

  const availableTournaments = useMemo(
    () =>
      [...new Set((matchesQ.data ?? []).map((match) => match.tournament_name))].sort((a, b) =>
        a.localeCompare(b, "id-ID"),
      ),
    [matchesQ.data],
  );

  const filteredMatches = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("id-ID");
    return (matchesQ.data ?? []).filter((match) => {
      const matchDateKey = localDateKey(new Date(match.kickoff_at));
      const matchStatus = statusFilter === "all" || match.status === statusFilter;
      const matchDay = selectedDayKey === "all" || matchDateKey === selectedDayKey;
      const matchCategory = categoryFilter === "all" || match.category === categoryFilter;
      const matchTournament =
        tournamentFilter === "all" || match.tournament_name === tournamentFilter;
      const matchSearch =
        !query ||
        match.home_team.toLocaleLowerCase("id-ID").includes(query) ||
        match.away_team.toLocaleLowerCase("id-ID").includes(query) ||
        match.tournament_name.toLocaleLowerCase("id-ID").includes(query) ||
        (match.venue ?? "").toLocaleLowerCase("id-ID").includes(query);
      return matchStatus && matchDay && matchCategory && matchTournament && matchSearch;
    });
  }, [matchesQ.data, statusFilter, selectedDayKey, categoryFilter, tournamentFilter, searchQuery]);

  const shownDays = days.filter((weekDay) =>
    filteredMatches.some(
      (match) => localDateKey(new Date(match.kickoff_at)) === localDateKey(weekDay.date),
    ),
  );
  const todayKey = localDateKey(new Date());
  const weekLabel = `${formatWeekDate(weekStart)} – ${formatWeekDate(lastDay)} ${lastDay.getFullYear()}`;

  const resetFilters = () => {
    setWeekOffset(0);
    setSearchQuery("");
    setStatusFilter("all");
    setCategoryFilter("all");
    setTournamentFilter("all");
    setSelectedDayKey("all");
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader eyebrow={`${weekLabel} · Kalender kompetisi`} title="Jadwal pertandingan" />
      {matchesQ.isError && (
        <Panel className="mb-4">
          <p className="text-sm text-destructive">
            Data jadwal gagal dimuat. Coba muat ulang halaman.
          </p>
          <button
            type="button"
            onClick={() => void matchesQ.refetch()}
            className={buttonVariants({ variant: "outline", size: "sm", className: "mt-3" })}
          >
            Muat ulang
          </button>
        </Panel>
      )}

      <div className="mb-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-xl border bg-card p-2 sm:px-4">
        <button
          type="button"
          onClick={() => setWeekOffset((offset) => offset - 1)}
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "min-h-11 px-2 sm:px-3",
          })}
          aria-label="Minggu lalu"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden md:inline">Minggu Lalu</span>
        </button>
        <p className="min-w-0 text-center text-xs font-bold sm:text-sm" aria-live="polite">
          {weekLabel}
        </p>
        <button
          type="button"
          onClick={() => setWeekOffset((offset) => offset + 1)}
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "min-h-11 px-2 sm:px-3",
          })}
          aria-label="Minggu depan"
        >
          <span className="hidden md:inline">Minggu Depan</span>
          <ChevronRight className="h-4 w-4" />
        </button>
        {weekOffset !== 0 && (
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "col-span-3 min-h-11 justify-self-center px-4",
            })}
          >
            Hari Ini
          </button>
        )}
      </div>

      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_13rem_11rem]">
        <label className="relative block">
          <span className="sr-only">Cari tim, turnamen, atau venue</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari tim, turnamen, venue..."
            className="h-11 w-full rounded-md border bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground sm:h-10"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          <span className="sr-only">Turnamen</span>
          <select
            value={tournamentFilter}
            onChange={(event) => setTournamentFilter(event.target.value)}
            className="h-11 rounded-md border bg-card px-3 text-sm text-foreground sm:h-10"
            aria-label="Turnamen"
          >
            <option value="all">Semua Turnamen</option>
            {availableTournaments.map((tournament) => (
              <option key={tournament} value={tournament}>
                {tournament}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          <span className="sr-only">Kategori umur</span>
          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className="h-11 rounded-md border bg-card px-3 text-sm text-foreground sm:h-10"
            aria-label="Kategori umur"
          >
            <option value="all">Semua kategori</option>
            {availableCategories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mb-4 overflow-x-auto">
        <Segmented
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "all", label: "Semua" },
            { value: "scheduled", label: "Akan Datang" },
            { value: "in_progress", label: "Live" },
            { value: "completed", label: "Selesai" },
          ]}
        />
      </div>
      <div className="-mt-2 mb-4 flex items-center justify-end gap-3 text-[10px] font-semibold text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-success" /> Live
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-destructive" /> Selesai
        </span>
      </div>

      <div className="no-scrollbar -mx-4 mb-5 flex scroll-smooth gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <button
          type="button"
          onClick={() => setSelectedDayKey("all")}
          className={cn(
            "flex h-16 shrink-0 flex-col items-center justify-center rounded-xl border px-4 text-xs font-bold",
            selectedDayKey === "all" ? "border-pitch bg-pitch text-pitch-foreground" : "bg-card",
          )}
        >
          Semua Hari
          <span className="font-mono text-[10px] opacity-70">{matchesQ.data?.length ?? 0}</span>
        </button>
        {days.map((weekDay) => {
          const dateKey = localDateKey(weekDay.date);
          const count = (matchesQ.data ?? []).filter(
            (match) => localDateKey(new Date(match.kickoff_at)) === dateKey,
          ).length;
          const on = selectedDayKey === dateKey;
          const today = dateKey === todayKey;
          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => setSelectedDayKey(dateKey)}
              aria-pressed={on}
              aria-label={`${weekDay.date.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}${today ? ", hari ini" : ""}, ${count} pertandingan`}
              title={today ? "Hari Ini" : undefined}
              className={cn(
                "relative flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl border transition-colors sm:w-16",
                on ? "border-pitch bg-pitch text-pitch-foreground" : "bg-card",
                today && !on && "border-primary ring-1 ring-primary/20",
              )}
            >
              <span
                className={cn(
                  "text-[10px] font-semibold uppercase",
                  on ? "text-pitch-foreground/70" : "text-muted-foreground",
                )}
              >
                {weekDay.date.toLocaleDateString("id-ID", { weekday: "short" })}
              </span>
              <span className="font-display text-lg font-extrabold leading-tight">
                {weekDay.date.getDate()}
              </span>
              {today && <span className="text-[8px] font-bold text-primary">Hari Ini</span>}
              <span className="absolute bottom-1 flex items-center gap-1">
                {count > 0 && (
                  <span className={cn("h-1 w-1 rounded-full", on ? "bg-signal" : "bg-primary")} />
                )}
                <span
                  className={cn(
                    "font-mono text-[9px]",
                    on ? "text-pitch-foreground/80" : "text-muted-foreground",
                  )}
                >
                  {count}
                </span>
              </span>
              {today && <span className="sr-only">Hari ini</span>}
            </button>
          );
        })}
      </div>

      {matchesQ.isPending ? (
        <div className="space-y-3" aria-label="Memuat jadwal pertandingan" aria-busy="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="animate-pulse rounded-xl border bg-card p-4">
              <div className="mb-3 h-3 w-36 rounded bg-muted" />
              <div className="mb-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                <div className="h-5 rounded bg-muted" />
                <div className="h-7 w-14 rounded bg-muted" />
                <div className="h-5 rounded bg-muted" />
              </div>
              <div className="h-3 w-28 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : filteredMatches.length === 0 ? (
        <Panel className="flex flex-col items-center gap-2 py-12 text-center">
          <CalendarX2 className="h-9 w-9 text-muted-foreground" />
          <p className="text-sm font-semibold">Tidak ada pertandingan yang cocok</p>
          <p className="text-xs text-muted-foreground">
            Coba ubah pencarian, status, turnamen, kategori, tanggal, atau minggu.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <RotateCcw className="h-4 w-4" />
            Reset Filter
          </button>
        </Panel>
      ) : (
        <div className="space-y-5">
          {shownDays.map((weekDay) => {
            const dateKey = localDateKey(weekDay.date);
            const isToday = dateKey === localDateKey(new Date());
            return (
              <section key={dateKey}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
                  {weekDay.date.toLocaleDateString("id-ID", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                  {isToday && <Pill tone="signal">Hari ini</Pill>}
                </h2>
                <ul className="space-y-2">
                  {filteredMatches
                    .filter((match) => localDateKey(new Date(match.kickoff_at)) === dateKey)
                    .map((match) => {
                      const kickoff = new Date(match.kickoff_at);
                      const hasScore =
                        match.status === "in_progress" || match.status === "completed";
                      const statusLabel =
                        match.status === "in_progress"
                          ? "Live"
                          : match.status === "completed"
                            ? "Selesai"
                            : "Akan datang";
                      return (
                        <li
                          key={match.id}
                          className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-2 rounded-xl border bg-card p-3 shadow-card animate-rise sm:grid-cols-[3.25rem_minmax(0,1fr)_auto] sm:gap-3 sm:p-4"
                        >
                          <div className="w-12 shrink-0 text-center sm:w-[3.25rem]">
                            <p className="font-mono text-sm font-bold">
                              {kickoff.toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                            {match.status === "in_progress" && (
                              <span className="mt-1 inline-flex items-center gap-1 text-[9px] font-bold uppercase text-emerald-700">
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                                Live
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 border-l border-border pl-3 sm:pl-4">
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <p className="min-w-0 truncate text-xs font-semibold text-muted-foreground">
                                {match.tournament_name} · {match.category}
                              </p>
                            </div>
                            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                              <p className="truncate text-right text-sm font-bold">
                                {match.home_team}
                              </p>
                              <p
                                className={cn(
                                  "min-w-[2.25rem] text-center font-display text-lg font-black tabular-nums",
                                  hasScore ? "text-foreground" : "text-muted-foreground",
                                )}
                              >
                                {hasScore
                                  ? `${match.home_score ?? 0}–${match.away_score ?? 0}`
                                  : "vs"}
                              </p>
                              <p className="truncate text-left text-sm font-bold">
                                {match.away_team}
                              </p>
                            </div>
                            <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
                              <p className="flex min-w-0 items-center gap-1 truncate text-xs text-muted-foreground">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {match.venue || "Venue belum ditentukan"}
                                </span>
                              </p>
                              <div className="flex shrink-0 items-center gap-2 sm:hidden">
                                <Pill
                                  tone={
                                    match.status === "in_progress"
                                      ? "success"
                                      : match.status === "completed"
                                        ? "neutral"
                                        : "warning"
                                  }
                                  className="sm:hidden"
                                >
                                  {statusLabel}
                                </Pill>
                                <Link
                                  to="/match/$matchId"
                                  params={{ matchId: match.id }}
                                  className={buttonVariants({
                                    variant: "outline",
                                    size: "sm",
                                    className: "min-h-11 px-2 sm:min-h-0 sm:px-3",
                                  })}
                                >
                                  Match Sheet
                                </Link>
                              </div>
                            </div>
                          </div>
                          <div className="hidden shrink-0 items-center gap-2 sm:flex">
                            <Pill
                              tone={
                                match.status === "in_progress"
                                  ? "success"
                                  : match.status === "completed"
                                    ? "neutral"
                                    : "warning"
                              }
                            >
                              {match.status === "in_progress" && (
                                <span className="mr-1 h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                              )}
                              {statusLabel}
                            </Pill>
                            <Link
                              to="/match/$matchId"
                              params={{ matchId: match.id }}
                              className={buttonVariants({ variant: "outline", size: "sm" })}
                            >
                              Match Sheet
                            </Link>
                          </div>
                        </li>
                      );
                    })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function getWeek(weekOffset: number, reference = new Date()) {
  const shifted = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  shifted.setDate(shifted.getDate() + weekOffset * 7);
  const monday = shifted;
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return { date };
  });
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatWeekDate(date: Date): string {
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "short" }).replace(".", "");
}
