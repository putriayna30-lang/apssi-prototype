import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BadgeCheck, CalendarDays, ClipboardCheck, FileText, MapPin, Users } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Stat, buttonVariants } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { assignments, referee } from "@/lib/mock-data";
import { confirmMatchAssignment } from "@/lib/referee";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/referee")({
  head: () => ({
    meta: [
      { title: "Penugasan Wasit · BolaID" },
      {
        name: "description",
        content: "Profil, lisensi, dan penugasan pertandingan wasit sepak bola usia dini.",
      },
      { property: "og:title", content: "Penugasan Wasit · BolaID" },
      {
        property: "og:description",
        content: "Konfirmasi penugasan dan kirim laporan pertandingan dari HP.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RefereePage,
});

function RefereePage() {
  const queryClient = useQueryClient();
  const userQ = useQuery({
    queryKey: ["referee-dashboard-user"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return data.user;
    },
  });
  const licensesQ = useQuery({
    queryKey: ["referee-dashboard-licenses", userQ.data?.id],
    enabled: !!userQ.data,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("referee_licenses")
        .select("id, referee_name, referee_id_code, license_level, region, expiry_date, status")
        .eq("referee_user_id", userQ.data!.id)
        .eq("status", "verified")
        .or(`expiry_date.is.null,expiry_date.gte.${today}`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const matchesQ = useQuery({
    queryKey: ["referee-dashboard-matches", userQ.data?.id],
    enabled: !!userQ.data,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("matches")
        .select(
          "id, tournament_name, category, home_team, away_team, kickoff_at, venue, status, referee_confirmed_at, match_report_submitted_at",
        )
        .eq("referee_id", userQ.data!.id)
        .order("kickoff_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const confirmAssignment = useMutation({
    mutationFn: confirmMatchAssignment,
    onSuccess: () => {
      toast.success("Jadwal penugasan dikonfirmasi.");
      void queryClient.invalidateQueries({
        queryKey: ["referee-dashboard-matches", userQ.data?.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["referee-match"] });
    },
    onError: (error: Error) => toast.error(error.message || "Konfirmasi jadwal gagal disimpan."),
  });

  if (userQ.isLoading)
    return <p className="text-sm text-muted-foreground">Memeriksa sesi wasit…</p>;
  if (userQ.isError)
    return (
      <DemoRefereePage guestNotice="Sesi belum dapat diverifikasi. Berikut tampilan demo portal wasit." />
    );
  if (!userQ.data)
    return (
      <DemoRefereePage guestNotice="Anda sedang melihat portal demo. Masuk untuk melihat penugasan resmi." />
    );

  const license = licensesQ.data?.[0];
  const matches = matchesQ.data ?? [];
  const upcoming = matches.filter((match: any) => match.status !== "completed");
  const unconfirmed = upcoming.filter((match: any) => !match.referee_confirmed_at).length;
  const pendingReports = matches.filter(
    (match: any) => match.status === "completed" && !match.match_report_submitted_at,
  ).length;
  const displayName =
    license?.referee_name || userQ.data.user_metadata?.["full_name"] || userQ.data.email || "Wasit";

  return (
    <div>
      <PageHeader eyebrow={license?.referee_id_code ?? "Referee ID"} title={displayName}>
        {license ? (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Pill tone="success">
              <BadgeCheck className="h-3 w-3" /> {license.license_level.replaceAll("_", " ")}
            </Pill>
            {license.region}
            {license.expiry_date &&
              ` · berlaku s.d. ${new Date(`${license.expiry_date}T00:00:00`).toLocaleDateString("id-ID")}`}
          </p>
        ) : (
          <p className="mt-2 text-sm text-warning">
            Tidak ditemukan lisensi wasit terverifikasi yang masih berlaku.
          </p>
        )}
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total penugasan" value={matches.length} />
        <Stat label="Laga mendatang" value={upcoming.length} />
        <Stat label="Menunggu konfirmasi" value={unconfirmed} />
        <Stat label="Laporan tertunda" value={pendingReports} />
      </div>

      <Panel className="mt-4 p-0 sm:p-0">
        <div className="p-4 pb-3 sm:p-5">
          <SectionTitle eyebrow="Penugasan resmi" title="Jadwal pertandingan" />
        </div>
        {matchesQ.isLoading && (
          <p className="border-t px-5 py-5 text-sm text-muted-foreground">Memuat penugasan…</p>
        )}
        {matchesQ.isError && (
          <p role="alert" className="border-t px-5 py-5 text-sm text-destructive">
            Penugasan gagal dimuat.
          </p>
        )}
        {licensesQ.isError && (
          <p role="alert" className="border-t px-5 py-3 text-sm text-destructive">
            Informasi lisensi gagal dimuat.
          </p>
        )}
        {!matchesQ.isLoading && !matchesQ.isError && !matches.length && (
          <p className="border-t px-5 py-5 text-sm text-muted-foreground">
            Belum ada laga yang ditugaskan kepada Anda.
          </p>
        )}
        {!!matches.length && (
          <ul className="divide-y border-t">
            {matches.map((match: any) => (
              <li key={match.id} className="space-y-3 px-4 py-4 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone="pitch">{match.category}</Pill>
                      <Pill tone={match.status === "completed" ? "neutral" : "success"}>
                        {match.status}
                      </Pill>
                      <Pill tone={match.referee_confirmed_at ? "success" : "warning"}>
                        {match.referee_confirmed_at ? "Terkonfirmasi" : "Menunggu Konfirmasi"}
                      </Pill>
                    </div>
                    <p className="mt-2 text-sm font-semibold">
                      {match.home_team} <span className="text-muted-foreground">vs</span>{" "}
                      {match.away_team}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {new Date(match.kickoff_at).toLocaleString("id-ID", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                      {match.venue && (
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {match.venue}
                        </span>
                      )}
                      <span>{match.tournament_name}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!match.referee_confirmed_at && match.status !== "completed" && (
                      <Btn
                        size="sm"
                        disabled={confirmAssignment.isPending}
                        onClick={() => confirmAssignment.mutate(match.id)}
                      >
                        <ClipboardCheck className="h-4 w-4" /> Konfirmasi Jadwal
                      </Btn>
                    )}
                    <Link
                      to="/referee/match/$matchId"
                      params={{ matchId: match.id }}
                      className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
                    >
                      <FileText className="h-4 w-4" /> Kontrol Laga
                    </Link>
                  </div>
                </div>
                {match.status === "completed" && !match.match_report_submitted_at && (
                  <p className="text-xs text-warning">Laporan resmi belum dikirim.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function DemoRefereePage({ guestNotice }: { guestNotice?: string } = {}) {
  const [status, setStatus] = useState<Record<string, "pending" | "confirmed" | "declined">>(
    Object.fromEntries(assignments.map((a) => [a.id, a.status])),
  );
  const [first, ...rest] = assignments;

  return (
    <div>
      {guestNotice && (
        <Panel className="mb-4">
          <p className="text-sm text-muted-foreground">{guestNotice}</p>
        </Panel>
      )}
      <PageHeader eyebrow={referee.refId} title={referee.name}>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Pill tone="success">
            <BadgeCheck className="h-3 w-3" /> {referee.license}
          </Pill>
          {referee.level} · {referee.region}
        </p>
      </PageHeader>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Laga dipimpin" value={referee.matches} />
        <Stat label="Minggu ini" value={assignments.length} />
        <Stat label="Laporan tertunda" value={1} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        {first && (
          <div className="pitch-stripes rounded-3xl p-5 text-pitch-foreground shadow-lift">
            <div className="flex items-center justify-between">
              <Pill tone="signal">Penugasan berikutnya</Pill>
              <span className="text-xs text-pitch-foreground/70">{first.comp}</span>
            </div>
            <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
              <p className="font-display text-base font-bold leading-tight">{first.home}</p>
              <span className="rounded-lg bg-pitch-foreground/10 px-2 py-1 font-mono text-xs">
                vs
              </span>
              <p className="font-display text-base font-bold leading-tight">{first.away}</p>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-pitch-muted">Peran</dt>
                <dd className="font-semibold">{first.role}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-pitch-muted">Waktu</dt>
                <dd className="font-semibold">
                  {first.date} · {first.time}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-pitch-muted">Venue</dt>
                <dd className="font-semibold">{first.venue}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-pitch-muted">Tim wasit</dt>
                <dd className="font-semibold">{first.crew.replace("Asisten: ", "")}</dd>
              </div>
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-2">
              {status[first.id] === "pending" ? (
                <>
                  <Btn
                    variant="chalkOutline"
                    onClick={() => {
                      setStatus((s) => ({ ...s, [first.id]: "declined" }));
                      toast("Penugasan ditolak — panitia diberi tahu");
                    }}
                  >
                    Tolak
                  </Btn>
                  <Btn
                    variant="signal"
                    onClick={() => {
                      setStatus((s) => ({ ...s, [first.id]: "confirmed" }));
                      toast.success("Penugasan dikonfirmasi");
                    }}
                  >
                    Konfirmasi
                  </Btn>
                </>
              ) : (
                <>
                  <p className="flex items-center justify-center rounded-full bg-pitch-foreground/10 text-sm font-bold">
                    {status[first.id] === "confirmed" ? "Dikonfirmasi ✓" : "Ditolak"}
                  </p>
                  <Link
                    to="/auth"
                    search={{ redirect: "/referee" }}
                    className={cn(buttonVariants({ variant: "chalk" }))}
                  >
                    <FileText className="h-4 w-4" /> Masuk untuk match sheet
                  </Link>
                </>
              )}
            </div>
          </div>
        )}

        <Panel>
          <SectionTitle eyebrow="Jadwal" title="Penugasan lainnya" />
          <ul className="space-y-3">
            {rest.map((a) => {
              const st = status[a.id];
              return (
                <li key={a.id} className="rounded-xl border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Pill tone="neutral">{a.role}</Pill>
                    <Pill
                      tone={
                        st === "confirmed" ? "success" : st === "declined" ? "danger" : "warning"
                      }
                    >
                      {st === "confirmed"
                        ? "Dikonfirmasi"
                        : st === "declined"
                          ? "Ditolak"
                          : "Menunggu"}
                    </Pill>
                  </div>
                  <p className="mt-2 text-sm font-bold">
                    {a.home} vs {a.away}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-3 w-3" />
                      {a.date} · {a.time}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {a.venue}
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {a.crew}
                    </span>
                  </p>
                  {st === "pending" && (
                    <Btn
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => {
                        setStatus((s) => ({ ...s, [a.id]: "confirmed" }));
                        toast.success("Penugasan dikonfirmasi");
                      }}
                    >
                      Konfirmasi
                    </Btn>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
