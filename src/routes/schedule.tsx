import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarX2, MapPin, Trophy } from "lucide-react";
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

type StatusFilter = "all" | "today" | "scheduled" | "in_progress" | "completed";

function SchedulePage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [day, setDay] = useState<string | "all">("all");
  const days = getCurrentWeek();
  const weekStart = days[0]?.date ?? new Date();
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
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
        .lt("kickoff_at", weekEnd.toISOString())
        .order("kickoff_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const categoriesQ = useQuery({
    queryKey: ["active-tournament-categories"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_categories")
        .select("code, tournament:tournaments!inner(status)")
        .in("tournament.status", ["open_registration", "ongoing"]);
      if (error) throw error;
      return [...new Set((data ?? []).map((item) => item.code))].sort();
    },
  });

  const todayKey = localDateKey(new Date());
  const filteredMatches = (matchesQ.data ?? []).filter((match) => {
    const dateKey = localDateKey(new Date(match.kickoff_at));
    const statusMatches =
      statusFilter === "all" ||
      (statusFilter === "today" ? dateKey === todayKey : match.status === statusFilter);
    const dayMatches = statusFilter === "today" || day === "all" || dateKey === day;
    const categoryMatches = categoryFilter === "all" || match.category === categoryFilter;
    return statusMatches && dayMatches && categoryMatches;
  });
  const shownDays = days.filter((weekDay) =>
    filteredMatches.some(
      (match) => localDateKey(new Date(match.kickoff_at)) === localDateKey(weekDay.date),
    ),
  );
  const categoryOptions = categoriesQ.data ?? [];
  const weekLabel = `${formatWeekDate(weekStart)}–${formatWeekDate(new Date(weekEnd.getTime() - 86400000))}`;

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow={`${weekLabel} · Kalender kompetisi`} title="Jadwal pertandingan" />
      {(matchesQ.isError || categoriesQ.isError) && (
        <Panel className="mb-4">
          <p className="text-sm text-destructive">
            Data jadwal atau kategori gagal dimuat. Coba muat ulang halaman.
          </p>
        </Panel>
      )}

      <div className="mb-4 overflow-x-auto">
        <Segmented
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value);
            if (value === "today") setDay("all");
          }}
          options={[
            { value: "all", label: "Semua" },
            { value: "today", label: "Hari ini" },
            { value: "scheduled", label: "Akan datang" },
            { value: "in_progress", label: "Live" },
            { value: "completed", label: "Selesai" },
          ]}
        />
      </div>

      <label className="mb-4 flex max-w-xs flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
        Kategori umur
        <select
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          className="h-10 rounded-md border bg-card px-3 text-sm text-foreground"
        >
          <option value="all">Semua kategori</option>
          {categoryOptions.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </label>

      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <button
          type="button"
          onClick={() => setDay("all")}
          className={cn(
            "flex h-16 shrink-0 flex-col items-center justify-center rounded-2xl border px-4 text-xs font-bold",
            day === "all" && statusFilter !== "today"
              ? "border-pitch bg-pitch text-pitch-foreground"
              : "bg-card",
          )}
        >
          Minggu ini
          <span className="font-mono text-[10px] opacity-70">{matchesQ.data?.length ?? 0}</span>
        </button>
        {days.map((weekDay) => {
          const dateKey = localDateKey(weekDay.date);
          const count = (matchesQ.data ?? []).filter(
            (match) => localDateKey(new Date(match.kickoff_at)) === dateKey,
          ).length;
          const on = day === dateKey;
          const today = dateKey === localDateKey(new Date());
          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => setDay(dateKey)}
              aria-pressed={on}
              className={cn(
                "relative flex h-16 w-12 shrink-0 flex-col items-center justify-center rounded-2xl border transition-colors",
                on ? "border-pitch bg-pitch text-pitch-foreground" : "bg-card",
                today && !on && "border-primary",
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
              {count > 0 && (
                <span
                  className={cn(
                    "absolute bottom-1.5 h-1 w-1 rounded-full",
                    on ? "bg-signal" : "bg-primary",
                  )}
                />
              )}
            </button>
          );
        })}
      </div>

      {matchesQ.isPending ? (
        <Panel>
          <p className="text-sm text-muted-foreground">Memuat jadwal pertandingan...</p>
        </Panel>
      ) : filteredMatches.length === 0 ? (
        <Panel className="flex flex-col items-center gap-2 py-12 text-center">
          <CalendarX2 className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-semibold">Belum ada pertandingan pada pilihan ini</p>
          <p className="text-xs text-muted-foreground">
            Ubah status, kategori, atau tanggal untuk melihat pertandingan lain.
          </p>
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
                      return (
                        <li
                          key={match.id}
                          className="flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-card animate-rise"
                        >
                          <div className="w-12 shrink-0 text-center">
                            <p className="font-mono text-sm font-bold">
                              {kickoff.toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                          </div>
                          <span className="h-10 w-px bg-border" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-muted-foreground">
                              {match.tournament_name} · {match.category}
                            </p>
                            <p className="truncate text-sm font-bold">
                              {match.home_team}{" "}
                              <span className="font-mono text-muted-foreground">
                                {match.status === "completed"
                                  ? `${match.home_score}–${match.away_score}`
                                  : "vs"}
                              </span>{" "}
                              {match.away_team}
                            </p>
                            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                              <MapPin className="h-3 w-3 shrink-0" />{" "}
                              {match.venue || "Venue belum ditentukan"}
                            </p>
                          </div>
                          <Pill
                            tone={
                              match.status === "in_progress"
                                ? "success"
                                : match.status === "completed"
                                  ? "neutral"
                                  : "warning"
                            }
                            className="hidden sm:inline-flex"
                          >
                            {match.status === "in_progress"
                              ? "Live"
                              : match.status === "completed"
                                ? "Selesai"
                                : "Dijadwalkan"}
                          </Pill>
                          <Link
                            to="/match/$matchId"
                            params={{ matchId: match.id }}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            Match Sheet
                          </Link>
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

function getCurrentWeek(reference = new Date()) {
  const monday = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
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
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}
