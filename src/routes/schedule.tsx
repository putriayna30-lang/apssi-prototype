import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarX2, Dumbbell, Flag, MapPin, Trophy, Wallet, ClipboardList } from "lucide-react";
import { PageHeader, Panel, Pill, buttonVariants } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { agenda, type AgendaKind } from "@/lib/mock-data";
import { useRole } from "@/lib/roles";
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

const kindMeta: Record<
  AgendaKind,
  {
    label: string;
    icon: typeof Dumbbell;
    tone: "success" | "signal" | "warning" | "pitch" | "neutral";
  }
> = {
  training: { label: "Latihan", icon: Dumbbell, tone: "success" },
  match: { label: "Pertandingan", icon: Trophy, tone: "signal" },
  assignment: { label: "Penugasan", icon: Flag, tone: "pitch" },
  payment: { label: "Pembayaran", icon: Wallet, tone: "warning" },
  admin: { label: "Agenda", icon: ClipboardList, tone: "neutral" },
};

function SchedulePage() {
  const { role } = useRole();
  const [day, setDay] = useState<string | "all">("all");
  const days = getCurrentWeek();
  const weekStart = days[0]?.date ?? new Date();
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const matchesQ = useQuery({
    queryKey: ["public-schedule-matches", localDateKey(weekStart)],
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select("id, tournament_name, category, home_team, away_team, kickoff_at, venue, status, home_score, away_score")
        .in("status", ["scheduled", "in_progress", "completed"])
        .gte("kickoff_at", weekStart.toISOString())
        .lt("kickoff_at", weekEnd.toISOString())
        .order("kickoff_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const weekKeys = new Set(days.map((weekDay) => localDateKey(weekDay.date)));
  const privateItems = agenda
    .filter((item) => item.roles.includes(role.id))
    .map((item) => {
      const date = new Date(2026, 10, item.d);
      return {
        id: `${item.title}-${item.d}`,
        dateKey: localDateKey(date),
        time: item.time,
        title: item.title,
        place: item.place,
        kind: item.kind,
        matchId: null as string | null,
        status: null as string | null,
        subtitle: null as string | null,
      };
    })
    .filter((item) => weekKeys.has(item.dateKey));
  const matchItems = (matchesQ.data ?? []).map((match) => {
    const kickoff = new Date(match.kickoff_at);
    return {
      id: match.id,
      dateKey: localDateKey(kickoff),
      time: kickoff.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      title: match.tournament_name,
      place: match.venue,
      kind: "match" as const,
      matchId: match.id,
      status: match.status,
      subtitle: `${match.category} · ${match.home_team} ${match.home_score ?? 0}–${match.away_score ?? 0} ${match.away_team}`,
    };
  });
  const items = [...privateItems, ...matchItems].sort((left, right) =>
    `${left.dateKey} ${left.time}`.localeCompare(`${right.dateKey} ${right.time}`),
  );
  const shown = items.filter((item) => day === "all" || item.dateKey === day);
  const shownDays = days.filter((weekDay) => shown.some((item) => item.dateKey === localDateKey(weekDay.date)));
  const weekLabel = `${formatWeekDate(weekStart)}–${formatWeekDate(new Date(weekEnd.getTime() - 86400000))}`;

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow={`${weekLabel} · ${role.label}`} title="Jadwal minggu ini" />
      {matchesQ.isError && (
        <Panel className="mb-4"><p className="text-sm text-destructive">Jadwal pertandingan resmi gagal dimuat.</p></Panel>
      )}

      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <button
          type="button"
          onClick={() => setDay("all")}
          className={cn(
            "flex h-16 shrink-0 flex-col items-center justify-center rounded-2xl border px-4 text-xs font-bold",
            day === "all" ? "border-pitch bg-pitch text-pitch-foreground" : "bg-card",
          )}
        >
          Semua
          <span className="font-mono text-[10px] opacity-70">{items.length}</span>
        </button>
        {days.map((weekDay) => {
          const dateKey = localDateKey(weekDay.date);
          const count = items.filter((item) => item.dateKey === dateKey).length;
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
              <span className={cn("text-[10px] font-semibold uppercase", on ? "text-pitch-foreground/70" : "text-muted-foreground")}>
                {weekDay.date.toLocaleDateString("id-ID", { weekday: "short" })}
              </span>
              <span className="font-display text-lg font-extrabold leading-tight">{weekDay.date.getDate()}</span>
              {count > 0 && <span className={cn("absolute bottom-1.5 h-1 w-1 rounded-full", on ? "bg-signal" : "bg-primary")} />}
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <Panel className="flex flex-col items-center gap-2 py-12 text-center">
          <CalendarX2 className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-semibold">Tidak ada agenda pada pilihan ini</p>
          <p className="text-xs text-muted-foreground">Pilih hari lain atau lihat semua agenda minggu ini.</p>
        </Panel>
      ) : (
        <div className="space-y-5">
          {shownDays.map((weekDay) => {
            const dateKey = localDateKey(weekDay.date);
            const isToday = dateKey === localDateKey(new Date());
            return (
              <section key={dateKey}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
                  {weekDay.date.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}
                  {isToday && <Pill tone="signal">Hari ini</Pill>}
                </h2>
                <ul className="space-y-2">
                  {shown.filter((item) => item.dateKey === dateKey).map((item) => {
                    const meta = kindMeta[item.kind];
                    const Icon = meta.icon;
                    return (
                      <li key={item.id} className="flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-card animate-rise">
                        <div className="w-12 shrink-0 text-center"><p className="font-mono text-sm font-bold">{item.time}</p></div>
                        <span className="h-10 w-px bg-border" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{item.title}</p>
                          {item.subtitle && <p className="truncate text-xs text-muted-foreground">{item.subtitle}</p>}
                          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                            <MapPin className="h-3 w-3 shrink-0" /> {item.place || "Venue belum ditentukan"}
                          </p>
                        </div>
                        {item.status && <Pill tone={item.status === "in_progress" ? "success" : item.status === "completed" ? "neutral" : "warning"} className="hidden sm:inline-flex">{item.status === "in_progress" ? "Live" : item.status === "completed" ? "Selesai" : "Dijadwalkan"}</Pill>}
                        {item.matchId ? (
                          <Link to="/match/$matchId" params={{ matchId: item.matchId }} className={buttonVariants({ variant: "outline", size: "sm" })}>
                            Match Sheet
                          </Link>
                        ) : (
                          <Pill tone={meta.tone} className="hidden sm:inline-flex"><Icon className="h-3 w-3" />{meta.label}</Pill>
                        )}
                        {!item.matchId && <Icon className="h-4 w-4 shrink-0 text-muted-foreground sm:hidden" aria-label={meta.label} />}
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
