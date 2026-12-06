import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { CalendarDays, MapPin, Plus, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Segmented, Stat } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const db = supabase;

export const Route = createFileRoute("/ssb_/training")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    return { user: data.user };
  },
  head: () => ({
    meta: [
      { title: "Latihan & Absensi · BolaID" },
      { name: "description", content: "Jadwal sesi latihan dan absensi pemain per kelompok usia." },
      { property: "og:title", content: "Latihan & Absensi · BolaID" },
      {
        property: "og:description",
        content: "Jadwal sesi latihan dan absensi pemain per kelompok usia.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TrainingPage,
});

type Membership = {
  club_id: string;
  role: string;
  clubs: { id: string; name: string } | null;
};

type TrainingSession = {
  id: string;
  club_id: string;
  team: string;
  title: string;
  starts_at: string;
  venue: string;
  session_plan_id: string | null;
  session_plan: { id: string; title: string; training_objective: string; total_duration_minutes: number; phases: Array<{ type: string; title: string; duration_minutes: number }> } | null;
};

type Player = { id: string; full_name: string; football_id: string; category: string };
type Attendance = { player_id: string; recorded_at: string; method: string };

function TrainingPage() {
  const { user } = Route.useRouteContext();
  const membershipsQ = useQuery({
    queryKey: ["club-memberships", user.id],
    queryFn: async () => {
      const { data, error } = await db
        .from("club_members")
        .select("club_id, role, clubs(id, name)")
        .eq("user_id", user.id)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });

  if (membershipsQ.isLoading) return <p className="text-sm text-muted-foreground">Memuat akses SSB…</p>;
  if (membershipsQ.isError) return <p className="text-sm text-destructive">Akses SSB gagal dimuat.</p>;
  const memberships = membershipsQ.data ?? [];
  if (!memberships.length) {
    return (
      <Panel className="mx-auto max-w-lg">
        <div className="flex gap-3 text-sm">
          <ShieldAlert className="h-6 w-6 shrink-0 text-warning" />
          <p>Akun ini belum memiliki keanggotaan SSB. Hubungi admin klub untuk mendapatkan akses.</p>
        </div>
      </Panel>
    );
  }
  return <ClubTraining memberships={memberships} />;
}

function ClubTraining({ memberships }: { memberships: Membership[] }) {
  const [selectedClubId, setSelectedClubId] = useState(memberships[0]!.club_id);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const membership = memberships.find((item) => item.club_id === selectedClubId) ?? memberships[0]!;
  const clubId = membership.club_id;
  const clubName = membership.clubs?.name ?? "SSB";
  const canManage = membership.role === "admin" || membership.role === "coach";

  const sessionsQ = useQuery({
    queryKey: ["training-sessions", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await db
        .from("training_sessions")
        .select("id, club_id, team, title, starts_at, venue, session_plan_id, session_plan:coaching_session_plans(id, title, training_objective, total_duration_minutes, phases)")
        .eq("club_id", clubId)
        .order("starts_at");
      if (error) throw error;
      return data;
    },
  });
  const playersQ = useQuery({
    queryKey: ["club-training-players", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await db
        .from("players")
        .select("id, full_name, football_id, category")
        .eq("club_id", clubId)
        .order("full_name");
      if (error) throw error;
      return data;
    },
  });

  const sessions = sessionsQ.data ?? [];
  const session = sessions.find((item) => item.id === selectedSessionId) ?? sessions[0];
  const attendanceQ = useQuery({
    queryKey: ["training-attendance", session?.id],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await db
        .from("training_attendance")
        .select("player_id, recorded_at, method")
        .eq("session_id", session!.id);
      if (error) throw error;
      return data;
    },
  });
  const attendance = new Map((attendanceQ.data ?? []).map((item) => [item.player_id, item]));
  const players = playersQ.data ?? [];
  const present = players.filter((player) => attendance.has(player.id)).length;
  const upcoming = sessions.filter((item) => Date.parse(item.starts_at) >= Date.now()).length;

  return (
    <div>
      <PageHeader eyebrow={`${clubName} · ${membership.role}`} title="Latihan & Absensi">
        {canManage && (
          <Btn variant="outline" onClick={() => setShowForm((value) => !value)}>
            <Plus className="h-4 w-4" /> Tambah sesi
          </Btn>
        )}
      </PageHeader>

      {memberships.length > 1 && (
        <Segmented
          className="mb-4 max-w-md"
          value={clubId}
          onChange={setSelectedClubId}
          options={memberships.map((item) => ({
            value: item.club_id,
            label: item.clubs?.name ?? "SSB",
          }))}
        />
      )}

      {showForm && canManage && (
        <TrainingSessionForm
          clubId={clubId}
          clubName={clubName}
          onDone={() => setShowForm(false)}
        />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sesi mendatang" value={upcoming} />
        <Stat label="Pemain klub" value={players.length} />
        <Stat label="Hadir di sesi" value={session ? `${present}/${players.length}` : "—"} />
        <Stat label="Sesi terpilih" value={session ? new Date(session.starts_at).toLocaleDateString("id-ID") : "—"} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel>
          <SectionTitle eyebrow="Absensi sesi" title={session?.title ?? "Pilih sesi latihan"} />
          {session && (
            <p className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="h-3.5 w-3.5" /> {session.venue || "Lokasi belum ditentukan"} · {new Date(session.starts_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
            </p>
          )}
          {session?.session_plan && (
            <div className="mb-3 rounded-md border p-3">
              <p className="text-sm font-semibold">{session.session_plan.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{session.session_plan.training_objective} · {session.session_plan.total_duration_minutes} menit</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(session.session_plan.phases as Array<{ type: string; title: string; duration_minutes: number }> | null | undefined)?.slice(0, 4).map((phase) => (
                  <Pill key={phase.type} tone="pitch">{phase.duration_minutes}' · {phase.title}</Pill>
                ))}
              </div>
            </div>
          )}
          {!session && <p className="text-sm text-muted-foreground">Belum ada sesi latihan untuk klub ini.</p>}
          {session && playersQ.isError && <p className="text-sm text-destructive">Roster gagal dimuat.</p>}
          {session && attendanceQ.isError && <p className="text-sm text-destructive">Absensi gagal dimuat.</p>}
          {session && (
            <ul className="divide-y">
              {players.map((player) => {
                const record = attendance.get(player.id);
                return (
                  <li key={player.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{player.full_name}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {player.football_id} · {player.category}
                      </p>
                    </div>
                    {record ? (
                      <Pill tone="success">Hadir · {record.method === "qr" ? "QR" : "Manual"}</Pill>
                    ) : <Pill>Belum hadir</Pill>}
                  </li>
                );
              })}
              {playersQ.isLoading && <li className="py-4 text-sm text-muted-foreground">Memuat roster…</li>}
              {!playersQ.isLoading && !players.length && <li className="py-4 text-sm text-muted-foreground">Belum ada pemain di klub ini.</li>}
            </ul>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel>
            <SectionTitle eyebrow={clubName} title="Jadwal sesi" />
            {sessionsQ.isError && <p className="text-sm text-destructive">Jadwal gagal dimuat.</p>}
            {sessionsQ.isLoading && <p className="text-sm text-muted-foreground">Memuat sesi…</p>}
            {!sessionsQ.isLoading && !sessionsQ.isError && !sessions.length && (
              <p className="text-sm text-muted-foreground">Belum ada sesi latihan.</p>
            )}
            <ul className="divide-y">
              {sessions.map((item) => (
                <li key={item.id}>
                  <button
                    onClick={() => setSelectedSessionId(item.id)}
                    className={cn("flex w-full items-center gap-3 py-2.5 text-left", item.id === session?.id && "text-primary")}
                  >
                    <CalendarDays className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{item.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {new Date(item.starts_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })} · {item.venue || "Lokasi belum ditentukan"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function TrainingSessionForm({
  clubId,
  clubName,
  onDone,
}: {
  clubId: string;
  clubName: string;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [venue, setVenue] = useState("");
  const [sessionPlanId, setSessionPlanId] = useState("");
  const plansQ = useQuery({
    queryKey: ["coaching-session-plans", clubId],
    queryFn: async () => {
      const { data, error } = await (db as any)
        .from("coaching_session_plans")
        .select("id, title, age_group, total_duration_minutes")
        .or(`visibility.eq.public,club_id.eq.${clubId}`)
        .eq("publication_status", "published")
        .order("title");
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; title: string; age_group: string; total_duration_minutes: number }>;
    },
  });
  const addSession = useMutation({
    mutationFn: async () => {
      const { data, error } = await db
        .from("training_sessions")
        .insert({
          club_id: clubId,
          team: clubName,
          title: title.trim(),
          starts_at: new Date(startsAt).toISOString(),
          venue: venue.trim(),
          session_plan_id: sessionPlanId || null,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Sesi latihan ditambahkan");
      void queryClient.invalidateQueries({ queryKey: ["training-sessions", clubId] });
      onDone();
    },
    onError: () => toast.error("Sesi gagal disimpan. Periksa akses klub dan data sesi."),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    addSession.mutate();
  }

  return (
    <Panel className="mb-4">
      <SectionTitle eyebrow="Jadwal klub" title="Sesi latihan baru" />
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold">
          Nama sesi
          <input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
        </label>
        <label className="text-xs font-semibold">
          Waktu mulai
          <input required type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
        </label>
        <label className="text-xs font-semibold sm:col-span-2">
          Tautkan Rencana Latihan Filanesia (Session Plan)
          <select value={sessionPlanId} onChange={(event) => setSessionPlanId(event.target.value)} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm">
            <option value="">Tanpa session plan</option>
            {(plansQ.data ?? []).map((plan) => (
              <option key={plan.id} value={plan.id}>{plan.title} · {plan.age_group} · {plan.total_duration_minutes} menit</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold sm:col-span-2">
          Lokasi
          <input maxLength={120} value={venue} onChange={(event) => setVenue(event.target.value)} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
        </label>
        <div className="flex gap-2 sm:col-span-2">
          <Btn type="submit" disabled={addSession.isPending}>{addSession.isPending ? "Menyimpan…" : "Simpan sesi"}</Btn>
          <Btn type="button" variant="outline" onClick={onDone}>Batal</Btn>
        </div>
      </form>
    </Panel>
  );
}
