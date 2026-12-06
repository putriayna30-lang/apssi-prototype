import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CalendarDays, ClipboardCheck, FileText, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Stat, buttonVariants } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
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

type RefereeDashboardMatch = {
  id: string;
  tournament_name: string;
  category: string;
  home_team: string;
  away_team: string;
  kickoff_at: string;
  venue: string | null;
  status: string;
  referee_confirmed_at: string | null;
  match_report_submitted_at: string | null;
};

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
    enabled: Boolean(userQ.data && licensesQ.data?.length),
    queryFn: async (): Promise<RefereeDashboardMatch[]> => {
      const { data, error } = await supabase
        .from("matches")
        .select(
          "id, tournament_name, category, home_team, away_team, kickoff_at, venue, status, referee_confirmed_at, match_report_submitted_at",
        )
        .eq("referee_id", userQ.data!.id)
        .order("kickoff_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as RefereeDashboardMatch[];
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
      <Panel className="space-y-3">
        <p role="alert" className="text-sm text-destructive">
          Sesi wasit belum dapat diverifikasi.
        </p>
        <Btn variant="outline" onClick={() => void userQ.refetch()}>
          Coba lagi
        </Btn>
      </Panel>
    );
  if (!userQ.data)
    return (
      <div>
        <PageHeader eyebrow="Portal wasit" title="Penugasan resmi" />
        <Panel className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Masuk untuk memeriksa lisensi yang telah diverifikasi asosiasi dan melihat penugasan
            pertandingan resmi.
          </p>
          <Link
            to="/auth"
            search={{ redirect: "/referee" }}
            className={buttonVariants({ variant: "signal" })}
          >
            Masuk sebagai wasit
          </Link>
        </Panel>
      </div>
    );
  if (licensesQ.isLoading)
    return <p className="text-sm text-muted-foreground">Memeriksa lisensi wasit…</p>;
  if (licensesQ.isError)
    return (
      <Panel className="space-y-3">
        <p role="alert" className="text-sm text-destructive">
          Lisensi wasit gagal dimuat. Penugasan ditahan sampai akses dapat diverifikasi.
        </p>
        <Btn variant="outline" onClick={() => void licensesQ.refetch()}>
          Coba lagi
        </Btn>
      </Panel>
    );

  const license = licensesQ.data?.[0];
  if (!license)
    return (
      <div>
        <PageHeader eyebrow="Akses wasit" title="Lisensi resmi diperlukan" />
        <Panel className="space-y-4">
          <Pill tone="warning">Belum ada lisensi aktif terverifikasi</Pill>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Penugasan resmi hanya tersedia setelah asosiasi memverifikasi lisensi wasit Anda. Ajukan
            dan pantau verifikasi melalui pusat akun, lalu periksa status lisensi di halaman profil
            wasit.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/account" className={buttonVariants({ variant: "signal" })}>
              Pusat pengajuan akun
            </Link>
            <Link to="/referee/profile" className={buttonVariants({ variant: "outline" })}>
              Profil & lisensi
            </Link>
          </div>
        </Panel>
      </div>
    );

  const matches = matchesQ.data ?? [];
  const upcoming = matches.filter((match) => match.status !== "completed");
  const unconfirmed = upcoming.filter((match) => !match.referee_confirmed_at).length;
  const pendingReports = matches.filter(
    (match) => match.status === "completed" && !match.match_report_submitted_at,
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
            {matches.map((match) => (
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
