import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  Search,
  ShieldAlert,
  UserPlus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Segmented, Stat } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { dispatchNotification } from "@/lib/notifications.service";

const db = supabase;
const EMPTY_PLAYERS: never[] = [];

export const Route = createFileRoute("/_authenticated/ssb_/roster")({
  head: () => ({
    meta: [
      { title: "Roster Pemain SSB · BolaID" },
      {
        name: "description",
        content:
          "Roster pemain SSB tersimpan: tim, kategori usia, Football ID, dan status penilaian.",
      },
      { property: "og:title", content: "Roster Pemain SSB · BolaID" },
      {
        property: "og:description",
        content: "Kelola roster pemain SSB dan pendaftaran Football ID.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RosterPage,
});

const CATEGORIES = ["U6", "U8", "U10", "U12", "U13", "U14", "U15", "U16", "U17"];

function RosterPage() {
  const { user } = Route.useRouteContext();
  const membershipsQ = useQuery({
    queryKey: ["club-memberships", user.id],
    queryFn: async () => {
      const { data, error } = await db
        .from("club_members")
        .select("club_id, role, clubs(id, name, verified, legal_status)")
        .eq("user_id", user.id)
        .order("created_at");
      if (error) throw error;
      return data as {
        club_id: string;
        role: "admin" | "coach" | "staff";
        clubs: { id: string; name: string; verified: boolean; legal_status: string } | null;
      }[];
    },
  });
  if (membershipsQ.isLoading)
    return <p className="text-sm text-muted-foreground">Memuat akses SSB…</p>;
  if (membershipsQ.isError)
    return <p className="text-sm text-destructive">Akses SSB gagal dimuat.</p>;
  const memberships = membershipsQ.data ?? [];
  if (!memberships.length) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader eyebrow="SSB · Roster" title="Belum Terhubung ke SSB" />
        <Panel>
          <div className="flex gap-3 text-sm">
            <ShieldAlert className="h-6 w-6 shrink-0 text-warning" />
            <p>
              Akun ini belum memiliki keanggotaan SSB. Hubungi admin SSB atau admin asosiasi APSSI
              untuk menghubungkan akun Anda ke klub yang tepat.
            </p>
          </div>
        </Panel>
      </div>
    );
  }
  return <Roster memberships={memberships} />;
}

type ClubMembership = {
  club_id: string;
  role: "admin" | "coach" | "staff";
  clubs: { id: string; name: string; verified: boolean; legal_status: string } | null;
};

function Roster({ memberships }: { memberships: ClubMembership[] }) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [team, setTeam] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selectedClubId, setSelectedClubId] = useState(memberships[0]?.club_id ?? "");
  const membership = memberships.find((item) => item.club_id === selectedClubId) ?? memberships[0];
  const clubId = membership?.club_id ?? "";
  const clubName = membership?.clubs?.name ?? "SSB";
  const isCoach = membership?.role === "coach";
  const canManagePlayers = membership?.role === "admin" || membership?.role === "coach";

  const playersQ = useQuery({
    queryKey: ["roster-players", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await db
        .from("players")
        .select("id, football_id, full_name, team, category, position, birth_year, club_id")
        .eq("club_id", clubId)
        .order("team")
        .order("full_name");
      if (error) throw error;
      await Promise.allSettled(
        data.map((player) =>
          db.rpc("log_consent_audit", {
            p_player_id: player.id,
            p_action: "player.profile_viewed",
            p_details: { source: "ssb_roster", club_id: clubId },
          }),
        ),
      );
      return data;
    },
  });

  const assessQ = useQuery({
    queryKey: ["roster-assessments", clubId],
    enabled: isCoach && !!playersQ.data?.length,
    queryFn: async () => {
      const playerIds = (playersQ.data ?? []).map((player) => player.id);
      if (!playerIds.length) return new Map<string, { average: number; created_at: string }>();
      const { data, error } = await db
        .from("player_assessments")
        .select("player_id, average, created_at")
        .in("player_id", playerIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const latest = new Map<string, { average: number; created_at: string }>();
      for (const a of data) if (!latest.has(a.player_id)) latest.set(a.player_id, a);
      return latest;
    },
  });

  const players = playersQ.data ?? EMPTY_PLAYERS;
  const teams = useMemo(() => [...new Set(players.map((p) => p.team))], [players]);
  const filtered = players.filter(
    (p) =>
      (!team || p.team === team) &&
      (!q.trim() ||
        p.full_name.toLowerCase().includes(q.trim().toLowerCase()) ||
        p.football_id.toLowerCase().includes(q.trim().toLowerCase())),
  );
  const latest = assessQ.data ?? new Map();
  const assessed = players.filter((p) => latest.has(p.id)).length;

  return (
    <div>
      <PageHeader eyebrow="SSB · Roster tersimpan" title="Roster pemain">
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-sm text-muted-foreground">
            Data {clubName} hanya tersedia bagi anggota klub yang ditetapkan.
          </p>
          {membership?.clubs?.verified === true && membership.clubs.legal_status === "verified" ? (
            <Pill tone="success">
              <BadgeCheck className="mr-1 h-3.5 w-3.5" /> SSB Terverifikasi Asosiasi
            </Pill>
          ) : (
            <Pill tone="warning">Verifikasi asosiasi belum selesai</Pill>
          )}
        </div>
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

      {membership?.role === "admin" && <ParentLinkClaimsPanel />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pemain" value={players.length} />
        <Stat label="Tim" value={teams.length} />
        <Stat label="Sudah dinilai" value={isCoach ? `${assessed}/${players.length}` : "-"} />
        <Stat label="Kategori" value={new Set(players.map((p) => p.category)).size} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama atau Football ID"
            aria-label="Cari pemain"
            className="h-10 w-full rounded-full border bg-background pl-9 pr-4 text-sm"
          />
        </div>
        {canManagePlayers && (
          <Btn variant="outline" onClick={() => setShowForm((s) => !s)}>
            <UserPlus className="h-4 w-4" /> Tambah pemain
          </Btn>
        )}
      </div>

      {showForm && canManagePlayers && (
        <AddPlayerForm
          clubId={clubId}
          clubName={clubName}
          onDone={() => {
            setShowForm(false);
            void qc.invalidateQueries({ queryKey: ["roster-players", clubId] });
          }}
        />
      )}

      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
        {[null, ...teams].map((t) => (
          <button
            key={t ?? "all"}
            onClick={() => setTeam(t)}
            className={cn(
              "shrink-0 rounded-full border px-4 py-1.5 text-sm",
              team === t ? "border-primary bg-primary text-primary-foreground" : "bg-card",
            )}
          >
            {t ?? "Semua tim"}
          </button>
        ))}
      </div>

      <Panel className="mt-3 p-0 sm:p-0">
        <ul className="divide-y">
          {filtered.map((p) => {
            const a = latest.get(p.id);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.full_name}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {p.football_id} · {p.team}
                  </p>
                </div>
                <Pill>{p.category}</Pill>
                {p.position && <Pill tone="pitch">{p.position}</Pill>}
                {isCoach && (
                  <>
                    {a ? (
                      <Pill tone="success">Nilai {Number(a.average).toFixed(1)}</Pill>
                    ) : (
                      <Pill tone="warning">Belum dinilai</Pill>
                    )}
                    <Link
                      to="/coach/assessment"
                      search={{ player: p.id }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline-offset-2 hover:underline"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" /> Nilai
                    </Link>
                  </>
                )}
              </li>
            );
          })}
          {playersQ.isLoading && (
            <li className="p-5 text-sm text-muted-foreground">Memuat pemain…</li>
          )}
          {playersQ.isError && (
            <li className="p-5 text-sm text-destructive">Roster gagal dimuat.</li>
          )}
          {!playersQ.isLoading && !playersQ.isError && !players.length && (
            <li className="p-5 text-sm text-muted-foreground">
              Belum ada pemain terdaftar di klub ini.
            </li>
          )}
          {!playersQ.isLoading && !playersQ.isError && players.length > 0 && !filtered.length && (
            <li className="p-5 text-sm text-muted-foreground">
              Tidak ada pemain yang cocok dengan filter ini.
            </li>
          )}
        </ul>
      </Panel>
    </div>
  );
}

function ParentLinkClaimsPanel() {
  const queryClient = useQueryClient();
  const claimsQ = useQuery({
    queryKey: ["ssb-parent-link-claims"],
    retry: false,
    queryFn: async () => {
      const { data, error } = await db.rpc("get_pending_parent_link_claims");
      if (error) throw error;
      return data ?? [];
    },
  });
  const reviewClaim = useMutation({
    mutationFn: async ({
      claimId,
      decision,
      claimantUserId,
      playerId,
      playerName,
    }: {
      claimId: string;
      decision: "approved" | "rejected";
      claimantUserId: string;
      playerId: string;
      playerName: string;
    }) => {
      const { error } = await db.rpc("review_parent_link_claim", {
        p_claim_id: claimId,
        p_decision: decision,
        ...(decision === "rejected"
          ? { p_note: "Identitas wali tidak dapat diverifikasi oleh admin SSB." }
          : {}),
      });
      if (error) throw error;
      return { claimId, decision, claimantUserId, playerId, playerName };
    },
    onSuccess: async ({ claimId, decision, claimantUserId, playerId, playerName }) => {
      toast.success(decision === "approved" ? "Akun wali tertaut" : "Permintaan tautan ditolak");
      if (decision === "approved") {
        void dispatchNotification({
          recipientUserId: claimantUserId,
          type: "NOTIF_PARENT_CLAIM_APPROVED",
          title: "Klaim pemain disetujui",
          message: `Akun Anda kini tertaut dengan ${playerName}.`,
          actionUrl: "/parent",
          metadata: { source_id: claimId, player_id: playerId },
        }).catch(() => toast.error("Klaim tersimpan, tetapi notifikasi belum berhasil dicatat."));
      }
      await queryClient.invalidateQueries({ queryKey: ["ssb-parent-link-claims"] });
    },
    onError: (error: Error) => toast.error(error.message || "Permintaan gagal ditinjau."),
  });

  return (
    <Panel className="mt-4">
      <SectionTitle eyebrow="Verifikasi manual" title="Permintaan tautan wali" />
      {claimsQ.isLoading && <p className="text-sm text-muted-foreground">Memuat permintaan…</p>}
      {claimsQ.isError && (
        <p role="alert" className="text-sm text-destructive">
          Antrean permintaan gagal dimuat.
        </p>
      )}
      {claimsQ.data && claimsQ.data.length === 0 && (
        <p className="text-sm text-muted-foreground">Tidak ada permintaan tautan yang menunggu.</p>
      )}
      {!!claimsQ.data?.length && (
        <ul className="divide-y">
          {claimsQ.data.map((claim) => (
            <li
              key={claim.claim_id}
              className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {claim.player_name} · {claim.football_id}
                </p>
                <p className="text-xs text-muted-foreground">
                  {claim.club_name} · {claim.claimant_email} ·{" "}
                  {new Date(claim.created_at).toLocaleDateString("id-ID")}
                </p>
              </div>
              <Btn
                size="sm"
                disabled={reviewClaim.isPending}
                onClick={() =>
                  reviewClaim.mutate({
                    claimId: claim.claim_id,
                    decision: "approved",
                    claimantUserId: claim.claimant_user_id,
                    playerId: claim.player_id,
                    playerName: claim.player_name,
                  })
                }
              >
                <CheckCircle2 className="h-4 w-4" /> Setujui
              </Btn>
              <Btn
                size="sm"
                variant="outline"
                disabled={reviewClaim.isPending}
                onClick={() =>
                  reviewClaim.mutate({
                    claimId: claim.claim_id,
                    decision: "rejected",
                    claimantUserId: claim.claimant_user_id,
                    playerId: claim.player_id,
                    playerName: claim.player_name,
                  })
                }
              >
                <XCircle className="h-4 w-4" /> Tolak
              </Btn>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function AddPlayerForm({
  clubId,
  clubName,
  onDone,
}: {
  clubId: string;
  clubName: string;
  onDone: () => void;
}) {
  const [form, setForm] = useState({ name: "", category: "U10", birthYear: "2016", position: "" });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const add = useMutation({
    mutationFn: async () => {
      const { data, error } = await db.rpc("register_player", {
        _club_id: clubId,
        _full_name: form.name,
        _category: form.category,
        _birth_year: Number(form.birthYear),
        _position: form.position,
      });
      if (error) throw error;
      return data as { status: string; football_id?: string };
    },
    onSuccess: (r) => {
      if (r.status === "ok") {
        toast.success(`${form.name} terdaftar`, { description: `Football ID ${r.football_id}` });
        onDone();
      } else if (r.status === "forbidden")
        toast.error("Akun ini tidak punya akses menambah pemain.");
      else toast.error("Data belum valid. Periksa nama, tim, kategori, dan tahun lahir.");
    },
    onError: () => toast.error("Pemain gagal disimpan."),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    add.mutate();
  }

  const input = "h-10 w-full rounded-xl border bg-background px-3 text-sm";
  return (
    <Panel className="mt-3">
      <SectionTitle eyebrow="Pendaftaran" title="Pemain baru" />
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs font-semibold lg:col-span-2">
          Nama lengkap
          <input
            required
            minLength={2}
            maxLength={80}
            value={form.name}
            onChange={set("name")}
            className={cn(input, "mt-1")}
          />
        </label>
        <label className="text-xs font-semibold">
          SSB aktif
          <input readOnly value={clubName} className={cn(input, "mt-1")} />
        </label>
        <label className="text-xs font-semibold">
          Kategori
          <select value={form.category} onChange={set("category")} className={cn(input, "mt-1")}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Tahun lahir
          <input
            required
            type="number"
            min={2005}
            max={2024}
            value={form.birthYear}
            onChange={set("birthYear")}
            className={cn(input, "mt-1")}
          />
        </label>
        <label className="text-xs font-semibold">
          Posisi (opsional)
          <input
            maxLength={10}
            placeholder="CM, GK…"
            value={form.position}
            onChange={set("position")}
            className={cn(input, "mt-1")}
          />
        </label>
        <div className="flex items-end sm:col-span-2 lg:col-span-4">
          <Btn type="submit" disabled={add.isPending}>
            {add.isPending ? "Menyimpan…" : "Simpan pemain"}
          </Btn>
        </div>
      </form>
    </Panel>
  );
}
