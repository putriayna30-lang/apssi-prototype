import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Info, Mail, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, Btn, PageHeader, Panel, Pill, Stat } from "@/components/kit";
import { useSessionUserId } from "@/components/player-record";
import { scoutPool } from "@/lib/mock-data";
import {
  getScoutContactRequests,
  getScoutingTalentPool,
  getScoutWatchlist,
  toPublicScoutTalent,
  toggleScoutWatchlist,
  updateScoutWatchlist,
  type ScoutTalent,
  type ScoutWatchlistEntry,
} from "@/lib/scout";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/scout_/watchlist")({
  head: () => ({
    meta: [
      { title: "Watchlist · BolaID" },
      { name: "description", content: "Pemain yang Anda pantau." },
      { property: "og:title", content: "Watchlist · BolaID" },
      { property: "og:description", content: "Pemain yang Anda pantau." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PScoutwatchlist,
});

type WatchlistUpdate = {
  playerId: string;
  priority: ScoutWatchlistEntry["priority"];
  notes: string;
};

function demoTalentPool(): ScoutTalent[] {
  return scoutPool.filter((player) => player.consent).map((player) => {
    const [year = "", digits = ""] = player.id.split("-");
    return {
      player_id: player.id,
      masked_football_id: `IDN-FB-${year}-••••${digits.slice(-2)}`,
      initials: player.initials,
      birth_year: Number(year),
      age: new Date().getFullYear() - Number(year),
      category: player.age,
      position: player.pos,
      dominant_foot: player.foot === "Kanan" ? "right" : player.foot === "Kiri" ? "left" : null,
      region: player.region,
      club_name: "Klub contoh",
      official_matches_count: player.matches,
      goals_count: 0,
      yellow_cards_count: 0,
      red_cards_count: 0,
      development_score: player.score,
      trend: `+${player.trend.toFixed(1)}`,
      is_in_watchlist: false,
      contact_request_status: null,
    };
  });
}

function PScoutwatchlist() {
  const queryClient = useQueryClient();
  const userId = useSessionUserId();
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const scoutProfileQ = useQuery({
    queryKey: ["scout-profile", userId],
    enabled: !!userId,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("scout_profiles")
        .select("verification_status")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const verified = scoutProfileQ.data?.verification_status === "verified";
  const watchlistQ = useQuery({
    queryKey: ["scout-watchlist", userId],
    enabled: verified,
    retry: false,
    queryFn: getScoutWatchlist,
  });
  const requestsQ = useQuery({
    queryKey: ["scout-contact-requests", userId],
    enabled: verified,
    retry: false,
    queryFn: getScoutContactRequests,
  });
  const talentPoolQ = useQuery({
    queryKey: ["scout-watchlist-talent-pool"],
    enabled: verified,
    retry: false,
    queryFn: () => getScoutingTalentPool(),
  });
  const liveReady = verified && watchlistQ.isSuccess && requestsQ.isSuccess && talentPoolQ.isSuccess;
  const demoMode = userId === null || scoutProfileQ.isError ||
    (scoutProfileQ.isSuccess && !verified) ||
    (verified && (watchlistQ.isError || requestsQ.isError || talentPoolQ.isError));

  const liveEntries = watchlistQ.data ?? [];
  const publicTalents = (talentPoolQ.data ?? []).map(toPublicScoutTalent);
  const talentById = new Map(publicTalents.map((talent) => [talent.player_id, talent]));
  const demoEntries: ScoutWatchlistEntry[] = demoTalentPool().slice(0, 2).map((talent) => ({
    player_id: talent.player_id,
    priority: "medium",
    notes: "Contoh catatan internal scout.",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }));
  const entries = liveReady ? liveEntries : demoEntries;
  const talentsForDisplay = liveReady ? talentById : new Map(demoTalentPool().map((talent) => [talent.player_id, talent]));
  const requests = liveReady ? (requestsQ.data ?? []) : [];

  const updateMutation = useMutation({
    mutationFn: ({ playerId, priority, notes }: WatchlistUpdate) =>
      updateScoutWatchlist(playerId, priority, notes),
    onMutate: async (change) => {
      const queryKey = ["scout-watchlist", userId];
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<ScoutWatchlistEntry[]>(queryKey);
      queryClient.setQueryData<ScoutWatchlistEntry[]>(queryKey, (current = []) =>
        current.map((entry) => entry.player_id === change.playerId
          ? { ...entry, priority: change.priority, notes: change.notes }
          : entry),
      );
      return { previous, queryKey };
    },
    onError: (_error, _change, context) => {
      if (context?.previous) queryClient.setQueryData(context.queryKey, context.previous);
      toast.error("Perubahan watchlist gagal disimpan.");
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["scout-watchlist", userId] }),
  });
  const removeMutation = useMutation({
    mutationFn: async (playerId: string) => {
      const removed = await toggleScoutWatchlist(playerId);
      if (removed) throw new Error("Watchlist berubah sebelum penghapusan selesai.");
    },
    onSuccess: () => {
      toast.success("Pemain dihapus dari watchlist");
      void queryClient.invalidateQueries({ queryKey: ["scout-watchlist", userId] });
      void queryClient.invalidateQueries({ queryKey: ["scouting-talent-pool"] });
    },
    onError: () => toast.error("Pemain gagal dihapus dari watchlist."),
  });

  const pendingCount = requests.filter((request) => request.status === "pending").length;
  const approvedCount = requests.filter((request) => request.status === "approved").length;
  const checking = userId === undefined || (!!userId && scoutProfileQ.isLoading) ||
    (verified && (watchlistQ.isLoading || requestsQ.isLoading || talentPoolQ.isLoading));
  const updateEntry = (entry: ScoutWatchlistEntry, patch: Partial<WatchlistUpdate>) => {
    updateMutation.mutate({
      playerId: entry.player_id,
      priority: patch.priority ?? entry.priority,
      notes: patch.notes ?? noteDrafts[entry.player_id] ?? entry.notes,
    });
  };

  return (
    <div>
      <PageHeader eyebrow={liveReady ? "Akses scout terverifikasi" : "Ruang pencarian scout"} title="Watchlist" />

      {demoMode && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3.5">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <p className="text-sm">
            <span className="font-bold">Mode demo.</span> Daftar contoh hanya menggunakan inisial
            dan ID termasking; perubahan tidak disimpan. Akses live memerlukan scout terverifikasi.
            {userId === null && <> <Link to="/auth" search={{ redirect: "/scout/watchlist" }} className="font-semibold underline">Masuk</Link>.</>}
          </p>
        </div>
      )}

      {checking ? (
        <Panel><p className="text-sm text-muted-foreground">Memeriksa akses dan memuat watchlist…</p></Panel>
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-3">
            <Stat label="Pemain dipantau" value={entries.length} />
            <Stat label="Menunggu wali" value={pendingCount} />
            <Stat label="Disetujui wali" value={approvedCount} />
          </div>

          <section className="mb-7">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Pantauan</p>
                <h2 className="text-lg font-semibold">Pemain dalam watchlist</h2>
              </div>
              <Link to="/scout" className="text-sm font-semibold underline">Cari pemain</Link>
            </div>
            <div className="space-y-3">
              {entries.map((entry) => {
                const player = talentsForDisplay.get(entry.player_id);
                return (
                  <Panel key={entry.player_id}>
                    <div className="flex flex-wrap items-start gap-3">
                      {player ? <Avatar initials={player.initials} /> : <Avatar initials="—" tone="muted" />}
                      <div className="min-w-0 flex-1">
                        {player ? (
                          <>
                            <p className="break-all font-mono text-sm font-bold">{player.masked_football_id}</p>
                            <p className="text-xs text-muted-foreground">{player.category} · {player.position} · {player.club_name} · {player.region}</p>
                          </>
                        ) : (
                          <p className="text-sm font-semibold">Profil tidak tersedia</p>
                        )}
                      </div>
                      {liveReady && (
                        <button
                          type="button"
                          title="Hapus dari watchlist"
                          aria-label="Hapus dari watchlist"
                          disabled={removeMutation.isPending}
                          onClick={() => removeMutation.mutate(entry.player_id)}
                          className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {player ? (
                      <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr]">
                        <label className="text-xs font-semibold">
                          Prioritas
                          <select
                            value={entry.priority}
                            disabled={!liveReady || updateMutation.isPending}
                            onChange={(event) => updateEntry(entry, { priority: event.target.value as ScoutWatchlistEntry["priority"] })}
                            className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm font-normal"
                          >
                            <option value="low">Rendah</option>
                            <option value="medium">Sedang</option>
                            <option value="high">Tinggi</option>
                          </select>
                        </label>
                        <label className="text-xs font-semibold">
                          Catatan internal scout
                          <textarea
                            value={noteDrafts[entry.player_id] ?? entry.notes}
                            disabled={!liveReady}
                            maxLength={2000}
                            onChange={(event) => setNoteDrafts((current) => ({ ...current, [entry.player_id]: event.target.value }))}
                            onBlur={() => {
                              const notes = noteDrafts[entry.player_id];
                              if (liveReady && notes !== undefined && notes !== entry.notes) updateEntry(entry, { notes });
                            }}
                            placeholder="Catatan observasi pribadi"
                            className="mt-1 min-h-10 w-full rounded-md border border-input bg-background p-2.5 text-sm font-normal"
                          />
                        </label>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground">Data profil disembunyikan karena izin scouting tidak lagi tersedia.</p>
                    )}
                  </Panel>
                );
              })}
              {!entries.length && (
                <Panel><p className="text-sm text-muted-foreground">Watchlist masih kosong. Tambahkan pemain dari halaman pencarian talent pool.</p></Panel>
              )}
            </div>
          </section>

          <section>
            <div className="mb-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Persetujuan wali</p>
              <h2 className="text-lg font-semibold">Riwayat permohonan kontak</h2>
            </div>
            <div className="space-y-2">
              {requests.map((request) => {
                const player = talentById.get(request.player_id);
                const status = request.status === "pending"
                  ? { label: "Menunggu Persetujuan Wali", tone: "warning" as const }
                  : request.status === "approved"
                    ? { label: "Disetujui Wali", tone: "success" as const }
                    : { label: "Ditolak", tone: "danger" as const };
                return (
                  <Panel key={request.id} className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm font-bold">{player?.masked_football_id ?? "Profil tidak tersedia"}</p>
                      <p className="text-xs text-muted-foreground">
                        {request.purpose} · {new Date(request.created_at).toLocaleDateString("id-ID", { dateStyle: "medium" })}
                      </p>
                    </div>
                    <Pill tone={status.tone}>{status.label}</Pill>
                    {request.status === "approved" && (
                      <p className="basis-full text-xs text-muted-foreground">
                        Persetujuan tercatat. Kontak resmi wali hanya ditampilkan kepada scout terverifikasi.
                      </p>
                    )}
                    {request.status === "approved" && request.guardian_contact_email && (
                      <a
                        href={`mailto:${request.guardian_contact_email}`}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold underline"
                      >
                        <Mail className="h-4 w-4" /> {request.guardian_contact_email}
                      </a>
                    )}
                  </Panel>
                );
              })}
              {!requests.length && (
                <Panel><p className="text-sm text-muted-foreground">Belum ada riwayat permohonan kontak.</p></Panel>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
