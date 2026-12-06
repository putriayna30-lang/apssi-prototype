import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ArrowDownUp,
  SearchX,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, Btn, PageHeader, Panel, Pill } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSessionUserId } from "@/components/player-record";
import {
  getScoutingTalentPool,
  requestScoutContact,
  toPublicScoutTalent,
  toggleScoutWatchlist,
  type ScoutTalent,
} from "@/lib/scout";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/scout")({
  head: () => ({
    meta: [
      { title: "Pencarian Pemain · BolaID Scout" },
      {
        name: "description",
        content:
          "Cari pemain muda berdasarkan umur, wilayah, posisi, dan pengalaman — hanya yang telah diizinkan wali.",
      },
      { property: "og:title", content: "Scouting Engine · BolaID" },
      {
        property: "og:description",
        content: "Talent discovery dengan privasi & persetujuan orang tua sebagai fondasi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ScoutPage,
});

const ages = ["Semua", "U10", "U12", "U14", "U16"] as const;
const positions = ["Semua", "GK", "CB", "FB", "WB", "DM", "CM", "AM", "WF", "ST"] as const;
const feet = [
  { label: "Semua", value: "" },
  { label: "Kanan", value: "right" },
  { label: "Kiri", value: "left" },
  { label: "Keduanya", value: "both" },
] as const;
const contactPurposes = [
  "Undangan Trial",
  "Beasiswa Akademi",
  "Pemantauan Jangka Panjang",
] as const;

type ContactPurpose = (typeof contactPurposes)[number];

function Chip({ on, children, onClick }: { on: boolean; children: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-bold transition-colors",
        on ? "border-pitch bg-pitch text-pitch-foreground" : "bg-card hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

function ScoutPage() {
  const queryClient = useQueryClient();
  const userId = useSessionUserId();
  const [age, setAge] = useState<string>("Semua");
  const [position, setPosition] = useState<string>("Semua");
  const [foot, setFoot] = useState<string>("");
  const [minMatches, setMinMatches] = useState(0);
  const [watchlistOverrides, setWatchlistOverrides] = useState<Record<string, boolean>>({});
  const [requestedPlayers, setRequestedPlayers] = useState<Set<string>>(new Set());
  const [requestTarget, setRequestTarget] = useState<ScoutTalent | null>(null);
  const [purpose, setPurpose] = useState<ContactPurpose>(contactPurposes[0]);
  const [message, setMessage] = useState("");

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
  const poolQ = useQuery({
    queryKey: ["scouting-talent-pool", age, position, foot, minMatches],
    enabled: verified,
    retry: false,
    queryFn: () =>
      getScoutingTalentPool({
        ageGroup: age === "Semua" ? null : age,
        position: position === "Semua" ? null : position,
        dominantFoot: foot || null,
        minMatches,
      }),
  });
  const talents = (poolQ.data ?? []).map(toPublicScoutTalent);

  const watchlistMutation = useMutation({
    mutationFn: (player: ScoutTalent) => toggleScoutWatchlist(player.player_id, "medium", ""),
    onSuccess: (isAdded, player) => {
      setWatchlistOverrides((current) => ({ ...current, [player.player_id]: isAdded }));
      toast.success(isAdded ? "Ditambahkan ke watchlist" : "Dihapus dari watchlist");
      void queryClient.invalidateQueries({ queryKey: ["scouting-talent-pool"] });
      void queryClient.invalidateQueries({ queryKey: ["scout-watchlist"] });
    },
    onError: () => toast.error("Watchlist gagal diperbarui. Coba lagi."),
  });
  const contactMutation = useMutation({
    mutationFn: ({
      player,
      contactPurpose,
      contactMessage,
    }: {
      player: ScoutTalent;
      contactPurpose: ContactPurpose;
      contactMessage: string;
    }) => requestScoutContact(player.player_id, contactPurpose, contactMessage),
    onSuccess: (_requestId, variables) => {
      setRequestedPlayers((current) => new Set(current).add(variables.player.player_id));
      setRequestTarget(null);
      setMessage("");
      toast.success("Permohonan dikirim kepada wali");
      void queryClient.invalidateQueries({ queryKey: ["scouting-talent-pool"] });
      void queryClient.invalidateQueries({ queryKey: ["scout-contact-requests"] });
    },
    onError: () => toast.error("Permohonan kontak gagal dikirim. Coba lagi."),
  });

  const statusLabel = (player: ScoutTalent) => {
    if (requestedPlayers.has(player.player_id)) return "Permohonan terkirim · menunggu wali";
    if (player.contact_request_status === "pending") return "Permohonan terkirim · menunggu wali";
    if (player.contact_request_status === "approved") return "Disetujui wali";
    if (player.contact_request_status === "rejected") return "Permohonan ditolak";
    return null;
  };

  if (userId === undefined || scoutProfileQ.isLoading) {
    return (
      <Panel aria-busy="true">
        <p className="animate-pulse text-sm text-muted-foreground">Memeriksa akses scouting…</p>
      </Panel>
    );
  }
  if (userId === null) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <PageHeader eyebrow="Scouting Engine" title="Akses Scouting Berlisensi" />
        <Panel className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Berdasarkan regulasi perlindungan anak dan persetujuan wali, basis data pemain muda
            hanya dapat diakses oleh pemantau bakat resmi yang telah terverifikasi oleh asosiasi.
          </p>
          <Link
            to="/auth"
            search={{ redirect: "/scout" }}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
          >
            Masuk atau daftar akun scout
          </Link>
        </Panel>
      </div>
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
    const profileStatus = scoutProfileQ.data?.verification_status;
    const statusTitle =
      profileStatus === "pending"
        ? "Verifikasi asosiasi sedang berjalan"
        : profileStatus === "rejected"
          ? "Profil scout perlu diperbaiki"
          : "Profil scout belum terdaftar";
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <PageHeader eyebrow="Scouting Engine" title={statusTitle} />
        <Panel className="flex items-start gap-3 border-warning/40 bg-warning/10">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <p className="text-sm leading-relaxed">
            Talent pool hanya tersedia setelah profil dan lisensi disetujui asosiasi. Status role
            tidak memberikan akses operasional dengan sendirinya.
          </p>
        </Panel>
        <Link to="/account" className="inline-flex text-sm font-semibold text-primary underline">
          Buka pusat akun dan pengajuan
        </Link>
      </div>
    );
  }
  if (poolQ.isLoading) {
    return (
      <Panel aria-busy="true">
        <p className="animate-pulse text-sm text-muted-foreground">Memuat talent pool berizin…</p>
      </Panel>
    );
  }
  if (poolQ.isError) {
    return (
      <Panel className="space-y-3">
        <p role="alert" className="text-sm text-destructive">
          Talent pool gagal dimuat.
        </p>
        <Btn variant="outline" onClick={() => void poolQ.refetch()}>
          Coba lagi
        </Btn>
      </Panel>
    );
  }

  return (
    <div>
      <PageHeader eyebrow="Akses scout terverifikasi" title="Cari pemain">
        <Link
          to="/scout/watchlist"
          className="mt-3 inline-flex items-center gap-2 text-sm font-semibold underline"
        >
          Watchlist <ArrowDownUp className="h-4 w-4" />
        </Link>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr] lg:items-start">
        <Panel className="space-y-4 lg:sticky lg:top-10">
          <p className="flex items-center gap-2 text-sm font-bold">
            <SlidersHorizontal className="h-4 w-4" /> Filter talent pool
          </p>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Kelompok umur</p>
            <div className="flex flex-wrap gap-2">
              {ages.map((value) => (
                <Chip key={value} on={age === value} onClick={() => setAge(value)}>
                  {value}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Posisi</p>
            <div className="flex flex-wrap gap-2">
              {positions.map((value) => (
                <Chip key={value} on={position === value} onClick={() => setPosition(value)}>
                  {value}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Kaki dominan</p>
            <div className="flex flex-wrap gap-2">
              {feet.map((option) => (
                <Chip
                  key={option.label}
                  on={foot === option.value}
                  onClick={() => setFoot(option.value)}
                >
                  {option.label}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex justify-between text-xs">
              <label htmlFor="scout-min-matches" className="font-semibold text-muted-foreground">
                Minimal laga resmi
              </label>
              <span className="font-mono font-bold">≥ {minMatches}</span>
            </div>
            <input
              id="scout-min-matches"
              type="range"
              min={0}
              max={40}
              step={5}
              value={minMatches}
              onChange={(event) => setMinMatches(Number(event.target.value))}
              className="w-full accent-primary"
            />
          </div>
        </Panel>

        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {talents.length} pemain dengan izin scouting aktif
          </p>
          {talents.length === 0 ? (
            <Panel className="flex flex-col items-center gap-2 py-12 text-center">
              <SearchX className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm font-semibold">
                Tidak ada pemain yang sesuai kriteria filter saat ini atau belum ada persetujuan
                wali yang aktif.
              </p>
              <p className="text-xs text-muted-foreground">
                Coba longgarkan filter posisi atau jumlah laga.
              </p>
            </Panel>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {talents.map((player) => {
                const starred = watchlistOverrides[player.player_id] ?? player.is_in_watchlist;
                const contactStatus = statusLabel(player);
                const trendValue = Number(player.trend);
                return (
                  <li key={player.player_id}>
                    <Panel className="animate-rise">
                      <div className="flex items-start gap-3">
                        <Avatar initials={player.initials} />
                        <div className="min-w-0 flex-1">
                          <p className="break-all font-mono text-sm font-bold">
                            {player.masked_football_id}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {player.club_name} · {player.region}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={watchlistMutation.isPending}
                          onClick={() => watchlistMutation.mutate(player)}
                          aria-label={starred ? "Hapus dari watchlist" : "Tambahkan ke watchlist"}
                          aria-pressed={starred}
                          title="Watchlist"
                          className={cn(
                            "rounded-full p-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                            starred
                              ? "bg-signal text-signal-foreground"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          <Star className={cn("h-4 w-4", starred && "fill-current")} />
                        </button>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <Pill tone="pitch">{player.category}</Pill>
                        <Pill tone="neutral">{player.position || "Posisi —"}</Pill>
                        <Pill tone="neutral">
                          Kaki{" "}
                          {player.dominant_foot === "right"
                            ? "kanan"
                            : player.dominant_foot === "left"
                              ? "kiri"
                              : player.dominant_foot === "both"
                                ? "keduanya"
                                : "—"}
                        </Pill>
                        <Pill tone="success">Wali mengizinkan scouting</Pill>
                      </div>
                      <div className="mt-3 grid grid-cols-4 gap-2 border-t pt-3 text-center">
                        <Metric label="Laga" value={player.official_matches_count} />
                        <Metric label="Gol" value={player.goals_count} />
                        <Metric label="Kuning" value={player.yellow_cards_count} />
                        <Metric label="Merah" value={player.red_cards_count} />
                      </div>
                      <div className="mt-3 flex items-end justify-between border-t pt-3">
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground">
                            Skor Filanesia
                          </p>
                          <p className="font-display text-xl font-extrabold tabular">
                            {player.development_score?.toFixed(1) ?? "—"}
                          </p>
                        </div>
                        <p
                          className={cn(
                            "flex items-center gap-1 text-sm font-bold tabular",
                            trendValue >= 0 ? "text-success" : "text-destructive",
                          )}
                        >
                          <TrendingUp className="h-4 w-4" /> {player.trend}
                        </p>
                      </div>
                      {contactStatus && (
                        <Pill
                          className="mt-3"
                          tone={
                            player.contact_request_status === "approved"
                              ? "success"
                              : player.contact_request_status === "rejected"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {contactStatus}
                        </Pill>
                      )}
                      <Btn
                        className="mt-3 w-full"
                        variant="outline"
                        disabled={!!contactStatus || contactMutation.isPending}
                        onClick={() => setRequestTarget(player)}
                      >
                        Ajukan kontak melalui wali
                      </Btn>
                    </Panel>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <Dialog open={!!requestTarget} onOpenChange={(open) => !open && setRequestTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajukan kontak melalui wali</DialogTitle>
            <DialogDescription>
              Permohonan dikirim kepada wali. Kontak pribadi tidak dibuka sebelum ada persetujuan.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!requestTarget || !message.trim()) return;
              contactMutation.mutate({
                player: requestTarget,
                contactPurpose: purpose,
                contactMessage: message.trim(),
              });
            }}
          >
            <label className="block text-sm font-semibold" htmlFor="scout-contact-purpose">
              Tujuan
            </label>
            <select
              id="scout-contact-purpose"
              value={purpose}
              onChange={(event) => setPurpose(event.target.value as ContactPurpose)}
              className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {contactPurposes.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
            <label className="mt-4 block text-sm font-semibold" htmlFor="scout-contact-message">
              Pesan untuk wali
            </label>
            <textarea
              id="scout-contact-message"
              required
              maxLength={1000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Tuliskan pengantar singkat dan jelas untuk wali pemain."
              className="mt-1 min-h-28 w-full rounded-md border border-input bg-background p-3 text-sm"
            />
            <DialogFooter className="mt-4">
              <Btn type="submit" disabled={!message.trim() || contactMutation.isPending}>
                {contactMutation.isPending ? "Mengirim…" : "Kirim permohonan"}
              </Btn>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="font-display text-lg font-extrabold tabular">{value}</p>
      <p className="text-[10px] uppercase text-muted-foreground">{label}</p>
    </div>
  );
}
