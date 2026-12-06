import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Mail, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, Btn, PageHeader, Panel, Pill, Stat } from "@/components/kit";
import { useSessionUserId } from "@/components/player-record";
import {
  getScoutContactRequests,
  getScoutingTalentPool,
  getScoutWatchlist,
  toPublicScoutTalent,
  toggleScoutWatchlist,
  updateScoutWatchlist,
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
  const liveReady =
    verified && watchlistQ.isSuccess && requestsQ.isSuccess && talentPoolQ.isSuccess;
  const liveEntries = watchlistQ.data ?? [];
  const publicTalents = (talentPoolQ.data ?? []).map(toPublicScoutTalent);
  const talentById = new Map(publicTalents.map((talent) => [talent.player_id, talent]));
  const entries = liveEntries;
  const talentsForDisplay = talentById;
  const requests = requestsQ.data ?? [];

  const updateMutation = useMutation({
    mutationFn: ({ playerId, priority, notes }: WatchlistUpdate) =>
      updateScoutWatchlist(playerId, priority, notes),
    onMutate: async (change) => {
      const queryKey = ["scout-watchlist", userId];
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<ScoutWatchlistEntry[]>(queryKey);
      queryClient.setQueryData<ScoutWatchlistEntry[]>(queryKey, (current = []) =>
        current.map((entry) =>
          entry.player_id === change.playerId
            ? { ...entry, priority: change.priority, notes: change.notes }
            : entry,
        ),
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
  const checking =
    userId === undefined ||
    (!!userId && scoutProfileQ.isLoading) ||
    (verified && (watchlistQ.isLoading || requestsQ.isLoading || talentPoolQ.isLoading));
  const updateEntry = (entry: ScoutWatchlistEntry, patch: Partial<WatchlistUpdate>) => {
    updateMutation.mutate({
      playerId: entry.player_id,
      priority: patch.priority ?? entry.priority,
      notes: patch.notes ?? noteDrafts[entry.player_id] ?? entry.notes,
    });
  };

  if (userId === undefined || (!!userId && scoutProfileQ.isLoading)) {
    return (
      <Panel aria-busy="true">
        <p className="animate-pulse text-sm text-muted-foreground">
          Memeriksa akses dan memuat watchlist…
        </p>
      </Panel>
    );
  }
  if (userId === null) {
    return (
      <Panel className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Masuk dengan akun scout untuk melihat watchlist yang tersimpan.
        </p>
        <Link
          to="/auth"
          search={{ redirect: "/scout/watchlist" }}
          className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground"
        >
          Masuk sebagai scout
        </Link>
      </Panel>
    );
  }
  if (scoutProfileQ.isError) {
    return (
      <Panel className="space-y-3">
        <p role="alert" className="text-sm text-destructive">
          Status verifikasi scout gagal dimuat.
        </p>
        <Btn variant="outline" onClick={() => void scoutProfileQ.refetch()}>
          Coba lagi
        </Btn>
      </Panel>
    );
  }
  if (!verified) {
    return (
      <Panel className="space-y-3">
        <p className="text-sm font-semibold">Verifikasi asosiasi diperlukan</p>
        <p className="text-sm text-muted-foreground">
          Watchlist dan talent pool hanya tersedia untuk scout yang telah diverifikasi asosiasi.
          Pantau pengajuan melalui pusat akun.
        </p>
        <Link to="/account" className="inline-flex text-sm font-semibold underline">
          Buka pusat akun
        </Link>
      </Panel>
    );
  }
  if (watchlistQ.isError || requestsQ.isError || talentPoolQ.isError) {
    return (
      <Panel className="space-y-3">
        <p role="alert" className="text-sm text-destructive">
          Data watchlist gagal dimuat.
        </p>
        <Btn
          variant="outline"
          onClick={() => {
            void Promise.all([watchlistQ.refetch(), requestsQ.refetch(), talentPoolQ.refetch()]);
          }}
        >
          Coba lagi
        </Btn>
      </Panel>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow={liveReady ? "Akses scout terverifikasi" : "Ruang pencarian scout"}
        title="Watchlist"
      />

      {checking ? (
        <Panel>
          <p className="text-sm text-muted-foreground">Memeriksa akses dan memuat watchlist…</p>
        </Panel>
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
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                  Pantauan
                </p>
                <h2 className="text-lg font-semibold">Pemain dalam watchlist</h2>
              </div>
              <Link to="/scout" className="text-sm font-semibold underline">
                Cari pemain
              </Link>
            </div>
            <div className="space-y-3">
              {entries.map((entry) => {
                const player = talentsForDisplay.get(entry.player_id);
                return (
                  <Panel key={entry.player_id}>
                    <div className="flex flex-wrap items-start gap-3">
                      {player ? (
                        <Avatar initials={player.initials} />
                      ) : (
                        <Avatar initials="—" tone="muted" />
                      )}
                      <div className="min-w-0 flex-1">
                        {player ? (
                          <>
                            <p className="break-all font-mono text-sm font-bold">
                              {player.masked_football_id}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {player.category} · {player.position} · {player.club_name} ·{" "}
                              {player.region}
                            </p>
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
                            onChange={(event) =>
                              updateEntry(entry, {
                                priority: event.target.value as ScoutWatchlistEntry["priority"],
                              })
                            }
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
                            onChange={(event) =>
                              setNoteDrafts((current) => ({
                                ...current,
                                [entry.player_id]: event.target.value,
                              }))
                            }
                            onBlur={() => {
                              const notes = noteDrafts[entry.player_id];
                              if (liveReady && notes !== undefined && notes !== entry.notes)
                                updateEntry(entry, { notes });
                            }}
                            placeholder="Catatan observasi pribadi"
                            className="mt-1 min-h-10 w-full rounded-md border border-input bg-background p-2.5 text-sm font-normal"
                          />
                        </label>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground">
                        Data profil disembunyikan karena izin scouting tidak lagi tersedia.
                      </p>
                    )}
                  </Panel>
                );
              })}
              {!entries.length && (
                <Panel className="flex flex-col items-start gap-3">
                  <p className="text-sm text-muted-foreground">
                    Watchlist masih kosong. Cari pemain dari talent pool untuk mulai memantau.
                  </p>
                  <Link
                    to="/scout"
                    className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground"
                  >
                    Cari pemain
                  </Link>
                </Panel>
              )}
            </div>
          </section>

          <section>
            <div className="mb-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Persetujuan wali
              </p>
              <h2 className="text-lg font-semibold">Riwayat permohonan kontak</h2>
            </div>
            <div className="space-y-2">
              {requests.map((request) => {
                const player = talentById.get(request.player_id);
                const status =
                  request.status === "pending"
                    ? { label: "Menunggu Persetujuan Wali", tone: "warning" as const }
                    : request.status === "approved"
                      ? { label: "Disetujui Wali", tone: "success" as const }
                      : { label: "Ditolak", tone: "danger" as const };
                return (
                  <Panel key={request.id} className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm font-bold">
                        {player?.masked_football_id ?? "Profil tidak tersedia"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {request.purpose} ·{" "}
                        {new Date(request.created_at).toLocaleDateString("id-ID", {
                          dateStyle: "medium",
                        })}
                      </p>
                    </div>
                    <Pill tone={status.tone}>{status.label}</Pill>
                    {request.status === "approved" && (
                      <p className="basis-full text-xs text-muted-foreground">
                        Persetujuan tercatat. Kontak resmi wali hanya ditampilkan kepada scout
                        terverifikasi.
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
                <Panel>
                  <p className="text-sm text-muted-foreground">
                    Belum ada riwayat permohonan kontak.
                  </p>
                </Panel>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
