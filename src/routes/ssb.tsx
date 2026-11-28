import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CalendarDays, MapPin, Search, ShieldAlert } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PageHeader, Panel, Pill, SectionTitle, Segmented, Stat } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const db = supabase as unknown as SupabaseClient;
const EMPTY_PLAYERS: never[] = [];

export const Route = createFileRoute("/ssb")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    return { user: data.user };
  },
  head: () => ({
    meta: [
      { title: "Football OS — Dashboard SSB · BolaID" },
      {
        name: "description",
        content:
          "Kelola pemain, tim, absensi latihan, dan iuran SSB — terhubung langsung dengan Football ID pemain.",
      },
      { property: "og:title", content: "Football OS untuk SSB · BolaID" },
      {
        property: "og:description",
        content: "Roster, absensi, dan keuangan SSB dalam satu dashboard mobile.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SsbPage,
});

function SsbPage() {
  const { user } = Route.useRouteContext();
  const membershipsQ = useQuery({
    queryKey: ["club-memberships", user.id],
    queryFn: async () => {
      const { data, error } = await db
        .from("club_members")
        .select("club_id, role, created_at, clubs(id, name, city)")
        .eq("user_id", user.id)
        .order("created_at");
      if (error) throw error;
      return data as ClubMembership[];
    },
  });

  if (membershipsQ.isLoading)
    return <p className="text-sm text-muted-foreground">Memuat dashboard SSB…</p>;
  if (membershipsQ.isError)
    return <p className="text-sm text-destructive">Keanggotaan SSB gagal dimuat.</p>;
  const memberships = membershipsQ.data ?? [];
  if (!memberships.length) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader eyebrow="Dashboard SSB" title="Belum Terhubung ke SSB" />
        <Panel>
          <div className="flex gap-3 text-sm">
            <ShieldAlert className="h-6 w-6 shrink-0 text-warning" />
            <p>
              Akun ini belum terdaftar pada klub mana pun. Hubungi admin SSB atau admin asosiasi
              APSSI untuk mengaktifkan keanggotaan.
            </p>
          </div>
        </Panel>
      </div>
    );
  }
  return <ClubDashboard memberships={memberships} />;
}

type ClubMembership = {
  club_id: string;
  role: "admin" | "coach" | "staff";
  created_at: string;
  clubs: { id: string; name: string; city: string } | null;
};

function ClubDashboard({ memberships }: { memberships: ClubMembership[] }) {
  const [selectedClubId, setSelectedClubId] = useState(memberships[0]?.club_id ?? "");
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const membership = memberships.find((item) => item.club_id === selectedClubId) ?? memberships[0];
  const clubId = membership?.club_id ?? "";
  const club = membership?.clubs;

  const playersQ = useQuery({
    queryKey: ["ssb-dashboard-players", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await db
        .from("players")
        .select("id, football_id, full_name, team, category, position")
        .eq("club_id", clubId)
        .order("category")
        .order("full_name");
      if (error) throw error;
      return data as {
        id: string;
        football_id: string;
        full_name: string;
        team: string;
        category: string;
        position: string | null;
      }[];
    },
  });
  const sessionsQ = useQuery({
    queryKey: ["ssb-dashboard-sessions", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await db
        .from("training_sessions")
        .select("id, title, starts_at, venue, team")
        .eq("club_id", clubId)
        .gte("starts_at", new Date().toISOString())
        .order("starts_at")
        .limit(6);
      if (error) throw error;
      return data as {
        id: string;
        title: string;
        starts_at: string;
        venue: string;
        team: string;
      }[];
    },
  });

  const players = playersQ.data ?? EMPTY_PLAYERS;
  const categories = useMemo(
    () => [...new Set(players.map((player) => player.category))],
    [players],
  );
  const filtered = players.filter(
    (player) =>
      (!category || player.category === category) &&
      (!search.trim() ||
        player.full_name.toLowerCase().includes(search.trim().toLowerCase()) ||
        player.football_id.toLowerCase().includes(search.trim().toLowerCase())),
  );

  return (
    <div>
      <PageHeader
        eyebrow={`${club?.city ?? "SSB"} · ${membership?.role}`}
        title={club?.name ?? "Dashboard SSB"}
      >
        <p className="mt-2 text-sm text-muted-foreground">
          Roster dan sesi hanya menampilkan data klub yang menghubungkan akun Anda.
        </p>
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Pemain" value={players.length} />
        <Stat label="Kategori" value={categories.length} />
        <Stat label="Sesi mendatang" value={sessionsQ.data?.length ?? 0} />
        <Stat label="Akses Anda" value={membership?.role ?? "—"} />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Panel>
          <SectionTitle eyebrow="Jadwal klub" title="Sesi latihan mendatang" />
          {sessionsQ.isLoading && <p className="text-sm text-muted-foreground">Memuat sesi…</p>}
          {sessionsQ.isError && <p className="text-sm text-destructive">Jadwal gagal dimuat.</p>}
          {!sessionsQ.isLoading && !sessionsQ.isError && !sessionsQ.data?.length && (
            <p className="text-sm text-muted-foreground">Belum ada sesi latihan mendatang.</p>
          )}
          <ul className="space-y-2.5">
            {(sessionsQ.data ?? []).map((session) => (
              <li key={session.id} className="rounded-xl border p-3">
                <div className="flex items-center justify-between gap-3">
                  <Pill tone="pitch">{session.team}</Pill>
                  <span className="flex items-center gap-1 text-right font-mono text-xs font-bold">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {new Date(session.starts_at).toLocaleString("id-ID", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
                <p className="mt-2 text-sm font-semibold">{session.title}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" /> {session.venue || "Lokasi belum ditentukan"}
                </p>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="p-0 sm:p-0">
          <div className="p-4 pb-3 sm:p-5 sm:pb-3">
            <SectionTitle eyebrow="Roster tersimpan" title="Pemain klub" />
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama atau Football ID"
                aria-label="Cari pemain klub"
                className="h-10 w-full rounded-full border bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3 sm:px-5">
            {[null, ...categories].map((item) => (
              <button
                key={item ?? "all"}
                onClick={() => setCategory(item)}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold",
                  category === item
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card",
                )}
              >
                {item ?? "Semua"}
              </button>
            ))}
          </div>
          {playersQ.isLoading && (
            <p className="border-t p-5 text-sm text-muted-foreground">Memuat roster…</p>
          )}
          {playersQ.isError && (
            <p className="border-t p-5 text-sm text-destructive">Roster gagal dimuat.</p>
          )}
          {!playersQ.isLoading && !playersQ.isError && !filtered.length && (
            <p className="border-t p-5 text-sm text-muted-foreground">
              Belum ada pemain yang cocok.
            </p>
          )}
          {!!filtered.length && (
            <ul className="divide-y border-t">
              {filtered.map((player) => (
                <li key={player.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{player.full_name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {player.football_id} · {player.team}
                    </p>
                  </div>
                  <Pill>{player.category}</Pill>
                  {player.position && <Pill tone="pitch">{player.position}</Pill>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
