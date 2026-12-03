import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarCheck, ClipboardCheck, Info, Shield, Sparkles, Trophy } from "lucide-react";
import { FootballIdCard } from "@/components/football-id-card";
import { RadarChart } from "@/components/radar-chart";
import { Meter, Panel, Pill, SectionTitle } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { assessmentTemplate, groupAverages, type DevelopmentPlan, type Scores } from "@/lib/assessment";
import { buildJourney, initials, type JourneyEvent } from "@/lib/player-record";
import { cn } from "@/lib/utils";

/** Signed-in user id in the browser; undefined while loading, null when signed out. */
export function useSessionUserId() {
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    try {
      supabase.auth.getSession()
        .then(({ data, error }) => {
          if (active) setUid(error ? null : data.session?.user.id ?? null);
        })
        .catch(() => {
          if (active) setUid(null);
        });
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (active) setUid(session?.user.id ?? null);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      setUid(null);
    }
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);
  return uid;
}

export function useLinkedPlayers(userId: string | null | undefined, relation: "parent" | "self") {
  return useQuery({
    queryKey: ["player-links", userId, relation],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("player_links")
        .select("player_id, players(id, full_name, category, team)")
        .eq("user_id", userId!)
        .eq("relation", relation);
      if (error) throw error;
      return data.flatMap((l) => (l.players ? [l.players] : []));
    },
  });
}

const fmt = (d: string) =>
  new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export function usePlayerRecord(playerId: string) {
  return useQuery({
    queryKey: ["player-record", playerId],
    queryFn: async () => {
      const { data: p, error } = await supabase
        .from("players")
        .select("id, full_name, football_id, passport_token, team, category, position, birth_year, created_at, club_id, clubs(name, city, verified, legal_status)")
        .eq("id", playerId)
        .single();
      if (error) throw error;
      const [assess, plans, att, sessions, checkins, career, matchEvaluations, certificates] = await Promise.all([
        supabase.from("player_assessments").select("id, period, scores, average, note, created_at").eq("player_id", playerId).order("created_at", { ascending: false }),
        supabase.from("development_plans").select("plan, created_at").eq("player_id", playerId).order("created_at", { ascending: false }).limit(1),
        supabase.from("training_attendance").select("session_id, recorded_at, training_sessions(title, venue)").eq("player_id", playerId),
        p.club_id
          ? supabase.from("training_sessions").select("id, title, starts_at, venue").eq("club_id", p.club_id).order("starts_at")
          : Promise.resolve({ data: [], error: null }),
        supabase.from("match_checkins").select("checked_in_at, matches(tournament_name, home_team, away_team, venue, status, home_score, away_score)").eq("player_id", playerId),
        (supabase as any).rpc("get_player_career_stats", { p_player_id: playerId }),
        supabase
          .from("match_evaluations")
          .select("match_id, technique_rating, tactics_rating, physical_rating, mental_rating, coach_notes, strengths, improvements, created_at, matches(tournament_name, home_team, away_team, home_score, away_score, status, kickoff_at)")
          .eq("player_id", playerId)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("player_certificates")
          .select("id, certificate_no, award_title, issue_date, metadata, tournaments(name, slug)")
          .eq("player_id", playerId)
          .order("issue_date", { ascending: false }),
      ]);
      for (const r of [assess, plans, att, sessions, checkins, career, matchEvaluations, certificates]) if (r.error) throw r.error;
      return {
        player: p,
        assessments: assess.data ?? [],
        plan: (plans.data?.[0]?.plan ?? null) as DevelopmentPlan | null,
        attendance: att.data ?? [],
        sessions: sessions.data ?? [],
        checkins: checkins.data ?? [],
        matchEvaluations: matchEvaluations.data ?? [],
        certificates: certificates.data ?? [],
        career: (career.data?.[0] ?? { caps: 0, minutes_played: 0, goals: 0, assists: 0, yellow_cards: 0, red_cards: 0 }) as {
          caps: number;
          minutes_played: number;
          goals: number;
          assists: number;
          yellow_cards: number;
          red_cards: number;
        },
      };
    },
  });
}

export type PlayerRecord = NonNullable<ReturnType<typeof usePlayerRecord>["data"]>;

export function DemoNotice({ signedIn, who }: { signedIn: boolean; who: "anak" | "pemain" }) {
  return (
    <div className="mb-4 flex gap-2 rounded-2xl border border-warning/40 bg-warning/10 p-3 text-xs">
      <Info className="h-4 w-4 shrink-0 text-warning" />
      <p>
        Mode contoh — data di bawah adalah ilustrasi.{" "}
        {signedIn ? (
          <>Akun Anda belum ditautkan ke data {who}. Minta pengelola SSB menautkan akun ini.</>
        ) : (
          <>
            <Link to="/auth" search={{ redirect: who === "anak" ? "/parent" : "/player" }} className="font-semibold underline">Masuk</Link> untuk melihat data {who} yang asli.
          </>
        )}
      </p>
    </div>
  );
}

export function PassportFromRecord({ rec }: { rec: PlayerRecord }) {
  const p = rec.player;
  return (
    <FootballIdCard
      className="animate-rise"
      data={{
        name: p.full_name,
        initials: initials(p.full_name),
        organization: p.clubs?.name ?? p.team,
        footballId: p.football_id,
        passportToken: p.passport_token,
        verified: !!p.clubs?.verified,
        legalStatus: p.clubs?.legal_status ?? "unverified",
        birthYear: p.birth_year ?? "—",
        position: p.position || "—",
        foot: "—",
        category: p.category,
      }}
    />
  );
}

export function RecordStats({ rec }: { rec: PlayerRecord }) {
  const items: [string, string | number][] = [
    ["Caps", rec.career.caps],
    ["Gol", rec.career.goals],
    ["Assist", rec.career.assists],
    ["Kartu", rec.career.yellow_cards + rec.career.red_cards],
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-2xl border bg-card p-2.5 text-center shadow-card">
          <p className="font-display text-xl font-extrabold tabular">{v}</p>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{k}</p>
        </div>
      ))}
    </div>
  );
}

export function RaportPanel({ rec }: { rec: PlayerRecord }) {
  const latest = rec.assessments[0];
  const prev = rec.assessments[1];
  if (!latest) {
    return (
      <Panel>
        <SectionTitle eyebrow="Raport Filanesia" title="Belum ada penilaian" />
        <p className="text-sm text-muted-foreground">Raport akan tampil setelah pelatih menyimpan penilaian pertama.</p>
      </Panel>
    );
  }
  const scores = latest.scores as Scores;
  const groups = groupAverages(scores);
  const delta = prev ? Number(latest.average) - Number(prev.average) : null;
  return (
    <div className="space-y-4">
      <Panel>
        <SectionTitle
          eyebrow={`Raport Filanesia · ${latest.period}`}
          title={`Rata-rata ${Number(latest.average).toFixed(1)}`}
          action={
            delta !== null ? (
              <Pill tone={delta >= 0 ? "success" : "warning"}>
                {delta >= 0 ? "+" : ""}
                {delta.toFixed(1)}
              </Pill>
            ) : undefined
          }
        />
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <RadarChart data={groups.map((g) => ({ key: g.group, score: g.average }))} />
          <ul className="w-full space-y-2">
            {groups.map((g) => (
              <li key={g.group}>
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">{g.group}</span>
                  <span className="font-mono font-bold">{g.average.toFixed(1)}</span>
                </div>
                <Meter value={g.average} max={10} className="mt-1 h-1.5" tone={g.average < 7 ? "warning" : "primary"} />
              </li>
            ))}
          </ul>
        </div>
      </Panel>
      {latest.note && (
        <Panel className="border-primary/30 bg-secondary">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-secondary-foreground/70">Catatan pelatih</p>
          <p className="mt-1.5 font-display text-base font-semibold leading-snug text-secondary-foreground">“{latest.note}”</p>
          <p className="mt-2 text-xs text-secondary-foreground/70">{fmt(latest.created_at)}</p>
        </Panel>
      )}
      {rec.plan && (
        <Panel>
          <SectionTitle eyebrow="Rencana pengembangan" title="Saran untuk di rumah" action={<Sparkles className="h-4 w-4 text-signal" />} />
          <p className="text-sm">{rec.plan.parent_note}</p>
          <ul className="mt-3 space-y-2">
            {rec.plan.focus_areas.map((f) => (
              <li key={f.area} className="rounded-xl bg-muted p-3 text-xs">
                <p className="font-bold">{f.area}</p>
                <p className="text-muted-foreground">{f.drills.join(" · ")}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {assessmentTemplate.map((g) => (
          <Panel key={g.group} className="p-4">
            <h3 className="text-sm font-bold">{g.group}</h3>
            <ul className="mt-2 space-y-2">
              {g.items.map((name) => {
                const v = scores[name] ?? 0;
                return (
                  <li key={name}>
                    <div className="flex justify-between text-xs">
                      <span>{name}</span>
                      <span className="font-mono font-bold">{v.toFixed(1)}</span>
                    </div>
                    <Meter value={v} max={10} className="mt-1 h-1.5" tone={v < 7 ? "warning" : "primary"} />
                  </li>
                );
              })}
            </ul>
          </Panel>
        ))}
      </div>
    </div>
  );
}

const journeyIcon = { join: Shield, training: CalendarCheck, match: Trophy, assessment: ClipboardCheck, plan: Sparkles };

export function journeyFromRecord(rec: PlayerRecord): JourneyEvent[] {
  const p = rec.player;
  return buildJourney([
    { at: p.created_at, kind: "join", title: p.clubs?.name ?? p.team, detail: `Terdaftar · Football ID ${p.football_id}` },
    ...rec.attendance.map((a) => ({
      at: a.recorded_at,
      kind: "training" as const,
      title: a.training_sessions?.title ?? "Latihan",
      detail: `Hadir latihan${a.training_sessions?.venue ? ` · ${a.training_sessions.venue}` : ""}`,
    })),
    ...rec.checkins.map((c) => ({
      at: c.checked_in_at,
      kind: "match" as const,
      title: c.matches ? `${c.matches.home_team} vs ${c.matches.away_team}` : "Pertandingan",
      detail: c.matches
        ? `Check-in laga · ${c.matches.tournament_name}${c.matches.status === "completed" ? ` · ${c.matches.home_score}-${c.matches.away_score}` : ""}`
        : "Check-in laga",
    })),
    ...rec.assessments.map((a) => ({
      at: a.created_at,
      kind: "assessment" as const,
      title: `Raport ${a.period}`,
      detail: `Rata-rata ${Number(a.average).toFixed(1)}`,
    })),
  ]);
}

export function MatchEvaluationPanel({ rec }: { rec: PlayerRecord }) {
  const evaluations = rec.matchEvaluations ?? [];
  if (!evaluations.length) {
    return (
      <Panel>
        <SectionTitle eyebrow="Evaluasi Pelatih" title="Belum ada evaluasi laga" />
        <p className="text-sm text-muted-foreground">Evaluasi akan tampil setelah pelatih menyimpan laporan pertandingan.</p>
      </Panel>
    );
  }

  const latest = evaluations[0]!;
  const scores = [
    ["Teknik", latest.technique_rating],
    ["Taktik", latest.tactics_rating],
    ["Fisik", latest.physical_rating],
    ["Mental", latest.mental_rating],
  ] as const;
  const matchLabel = latest.matches
    ? `${latest.matches.home_team} ${latest.matches.home_score}-${latest.matches.away_score} ${latest.matches.away_team}`
    : "Pertandingan terakhir";

  return (
    <Panel>
      <SectionTitle eyebrow="Evaluasi Pelatih Terbaru" title={matchLabel} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {scores.map(([label, value]) => (
          <div key={label} className="rounded-xl border p-3 text-center">
            <p className="font-display text-xl font-extrabold">{value ?? "—"}</p>
            <p className="text-[10px] uppercase text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      {latest.coach_notes && <p className="mt-3 rounded-xl bg-muted p-3 text-sm">{latest.coach_notes}</p>}
      {(latest.strengths?.length || latest.improvements?.length) && (
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          {!!latest.strengths?.length && <p><b>Kekuatan:</b> {latest.strengths.join(", ")}</p>}
          {!!latest.improvements?.length && <p><b>Area berkembang:</b> {latest.improvements.join(", ")}</p>}
        </div>
      )}
    </Panel>
  );
}

export function CertificatePanel({ rec }: { rec: PlayerRecord }) {
  const certificates = rec.certificates ?? [];
  const player = rec.player;
  return (
    <Panel>
      <SectionTitle eyebrow="Penghargaan Kompetisi" title="Sertifikat Digital" />
      {certificates.length ? (
        <div className="space-y-3">
          {certificates.map((certificate: any) => (
            <article key={certificate.id} className="rounded-xl border p-4">
              <Pill tone="success">{certificate.award_title}</Pill>
              <p className="mt-3 font-display text-base font-bold">{player.full_name}</p>
              <p className="text-xs text-muted-foreground">Football ID · {player.football_id}</p>
              <p className="mt-2 text-sm">{player.clubs?.name ?? player.team}</p>
              <p className="text-sm text-muted-foreground">{certificate.tournaments?.name}</p>
              <p className="mt-3 font-mono text-xs font-bold">{certificate.certificate_no}</p>
              <button type="button" onClick={() => window.print()} className="mt-3 rounded-lg border px-3 py-2 text-xs font-semibold">Cetak Sertifikat</button>
            </article>
          ))}
        </div>
      ) : <p className="text-sm text-muted-foreground">Belum ada sertifikat partisipasi/penghargaan.</p>}
    </Panel>
  );
}

export function JourneyPanel({ rec }: { rec: PlayerRecord }) {
  const events = journeyFromRecord(rec);
  return (
    <Panel className="animate-rise">
      <SectionTitle eyebrow="Player Journey" title={`Perjalanan ${rec.player.full_name.split(" ")[0]}`} />
      <ol className="relative ml-2 border-l-2 border-dashed border-border pl-6">
        {events.map((j, i) => {
          const Icon = journeyIcon[j.kind];
          return (
            <li key={i} className="relative pb-5 last:pb-0">
              <span
                className={cn(
                  "absolute -left-[37px] flex h-7 w-7 items-center justify-center rounded-full border-2 border-background",
                  i === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <p className="font-mono text-[11px] font-bold text-muted-foreground">{fmt(j.at)}</p>
              <p className="font-display text-base font-bold">{j.title}</p>
              <p className="text-sm text-muted-foreground">{j.detail}</p>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

export function UpcomingSessions({ rec }: { rec: PlayerRecord }) {
  const now = Date.now();
  const attended = new Set(rec.attendance.map((a) => a.session_id));
  const upcoming = rec.sessions.filter((s) => Date.parse(s.starts_at) > now).slice(0, 3);
  const past = rec.sessions.filter((s) => Date.parse(s.starts_at) <= now).slice(-5).reverse();
  return (
    <Panel>
      <SectionTitle eyebrow="Jadwal & absensi" title="Latihan SSB" />
      {rec.sessions.length === 0 && <p className="text-sm text-muted-foreground">Belum ada sesi latihan.</p>}
      <ul className="space-y-2">
        {upcoming.map((s) => (
          <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-muted p-3 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{s.title}</span>
              <span className="block truncate text-xs text-muted-foreground">{fmt(s.starts_at)} · {s.venue}</span>
            </span>
            <Pill tone="signal">Akan datang</Pill>
          </li>
        ))}
        {past.map((s) => (
          <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border p-3 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{s.title}</span>
              <span className="block truncate text-xs text-muted-foreground">{fmt(s.starts_at)}</span>
            </span>
            {attended.has(s.id) ? <Pill tone="success">Hadir</Pill> : <Pill tone="warning">Tidak hadir</Pill>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
