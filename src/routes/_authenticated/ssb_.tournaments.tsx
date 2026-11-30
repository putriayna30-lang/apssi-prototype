import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BadgeCheck, CalendarRange, ShieldAlert, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Segmented, Stat } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { calculateTournamentScreeningStatus } from "@/lib/tournament";
import { checkEntityBan } from "@/lib/discipline";

export const Route = createFileRoute("/_authenticated/ssb_/tournaments")({
  head: () => ({
    meta: [
      { title: "Pendaftaran Turnamen · BolaID" },
      { name: "description", content: "Daftarkan klub dan pemain ke turnamen terbuka." },
    ],
  }),
  component: SsbTournamentsPage,
});

function SsbTournamentsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [selectedClubId, setSelectedClubId] = useState("");
  const [selectedTournamentId, setSelectedTournamentId] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);

  const membershipsQ = useQuery({
    queryKey: ["club-memberships", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("club_members")
        .select("club_id, role, clubs(id, name, verified)")
        .eq("user_id", user.id)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const tournamentsQ = useQuery({
    queryKey: ["tournaments", "open-registration"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournaments")
        .select("id, name, start_date, end_date, tournament_categories(id, code, min_birth_year, max_birth_year, max_squad_size)")
        .eq("status", "open_registration")
        .order("start_date");
      if (error) throw error;
      return data;
    },
  });
  const memberships = membershipsQ.data ?? [];
  const membership = memberships.find((item) => item.club_id === selectedClubId) ?? memberships[0];
  const clubId = membership?.club_id ?? "";
  const clubSanctionsQ = useQuery({
    queryKey: ["club-disciplinary-sanction", clubId],
    enabled: !!clubId,
    queryFn: () => checkEntityBan("club", clubId),
  });
  const tournaments = tournamentsQ.data ?? [];
  const activeMembership = membership;
  const clubName = activeMembership?.clubs?.name ?? "SSB";
  const canRegister = activeMembership?.role === "admin" || activeMembership?.role === "coach";
  const tournament = tournaments.find((item) => item.id === selectedTournamentId) ?? tournaments[0];
  const category = tournament?.tournament_categories.find((item) => item.id === selectedCategoryId)
    ?? tournament?.tournament_categories[0];

  const playersQ = useQuery({
    queryKey: ["tournament-roster", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("players")
        .select("id, full_name, football_id, birth_year, clubs(verified)")
        .eq("club_id", clubId)
        .order("full_name");
      if (error) throw error;
      return data;
    },
  });

  const register = useMutation({
    mutationFn: async () => {
      if (clubSanctionsQ.isError || clubSanctionsQ.isLoading) {
        throw new Error("Status sanksi klub belum dapat diverifikasi. Pendaftaran ditahan.");
      }
      if (clubSanctionsQ.data?.is_banned) {
        throw new Error(`Klub diblokir oleh SK ${clubSanctionsQ.data.sk_decision_number ?? "tanpa nomor"}.`);
      }
      if (!tournament || !category || !selectedPlayerIds.length) throw new Error("Pilih kategori dan pemain.");
      const { data, error } = await supabase.rpc("register_tournament_squad", {
        _tournament_id: tournament.id,
        _category_id: category.id,
        _club_id: clubId,
        _player_ids: selectedPlayerIds,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (result) => {
      const status =
        typeof result === "object" && result !== null && !Array.isArray(result)
          ? result["status"]
          : undefined;
      if (status === "ok") {
        toast.success("Pendaftaran tim dikirim", { description: `${clubName} · ${category?.code}` });
        setSelectedPlayerIds([]);
        void queryClient.invalidateQueries({ queryKey: ["tournament-registrations"] });
        return;
      }
      const messages: Record<string, string> = {
        forbidden: "Akun ini tidak punya izin mendaftarkan klub.",
        registration_closed: "Pendaftaran turnamen sudah ditutup.",
        invalid_category: "Kategori tidak tersedia untuk turnamen ini.",
        invalid_squad_size: `Jumlah pemain harus 1–${category?.max_squad_size ?? 0}.`,
        duplicate_player: "Daftar skuad berisi pemain ganda.",
        invalid_roster: "Pastikan semua pemain berasal dari roster klub ini.",
        already_registered: "Klub sudah mendaftar pada kategori ini.",
      };
      toast.error(typeof status === "string" ? messages[status] ?? "Pendaftaran belum berhasil." : "Pendaftaran belum berhasil.");
    },
    onError: () => toast.error("Pendaftaran gagal disimpan. Coba lagi."),
  });

  if (membershipsQ.isLoading || tournamentsQ.isLoading) {
    return <p className="text-sm text-muted-foreground">Memuat akses dan turnamen…</p>;
  }
  if (membershipsQ.isError || tournamentsQ.isError) {
    return <p className="text-sm text-destructive">Data pendaftaran gagal dimuat.</p>;
  }
  if (!memberships.length) {
    return (
      <Panel className="mx-auto max-w-lg">
        <div className="flex gap-3 text-sm">
          <ShieldAlert className="h-6 w-6 shrink-0 text-warning" />
          <p>Akun ini belum terhubung ke klub. Hubungi admin SSB untuk mengaktifkan keanggotaan.</p>
        </div>
      </Panel>
    );
  }
  if (!tournaments.length) {
    return (
      <div>
        <PageHeader eyebrow="Kompetisi" title="Belum ada pendaftaran terbuka" />
        <Panel>
          <p className="text-sm text-muted-foreground">
            Turnamen yang membuka pendaftaran akan tampil di sini.
          </p>
        </Panel>
      </div>
    );
  }

  const players = playersQ.data ?? [];
  const date = (value: string) =>
    new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  function togglePlayer(playerId: string) {
    setSelectedPlayerIds((current) =>
      current.includes(playerId)
        ? current.filter((id) => id !== playerId)
        : [...current, playerId],
    );
  }

  return (
    <div>
      <PageHeader eyebrow={`${clubName} · Pendaftaran turnamen`} title="Daftarkan skuad" />
      {memberships.length > 1 && (
        <Segmented
          className="mb-4 max-w-md"
          value={clubId}
          onChange={(value) => {
            setSelectedClubId(value);
            setSelectedPlayerIds([]);
          }}
          options={memberships.map((item) => ({
            value: item.club_id,
            label: item.clubs?.name ?? "SSB",
          }))}
        />
      )}
      {!canRegister && (
        <Panel className="mb-4">
          <p className="text-sm text-muted-foreground">Role anggota ini hanya dapat melihat roster, bukan mengirim pendaftaran.</p>
        </Panel>
      )}
      {clubSanctionsQ.isLoading && (
        <Panel className="mb-4"><p className="text-sm text-muted-foreground">Memeriksa status sanksi klub…</p></Panel>
      )}
      {clubSanctionsQ.isError && (
        <Panel className="mb-4 border-danger/40 bg-danger/5">
          <div className="flex gap-3 text-sm text-danger"><ShieldAlert className="h-5 w-5 shrink-0" /><p>Status sanksi klub tidak dapat diverifikasi. Pendaftaran dinonaktifkan sampai pemeriksaan berhasil.</p></div>
        </Panel>
      )}
      {clubSanctionsQ.data?.is_banned && (
        <Panel className="mb-4 border-danger/40 bg-danger/5">
          <div className="flex gap-3 text-sm text-danger">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Pendaftaran turnamen diblokir oleh sanksi aktif.</p>
              <p className="mt-1">Nomor SK: <span className="font-mono font-bold">{clubSanctionsQ.data.sk_decision_number ?? "Tidak tersedia"}</span></p>
              {clubSanctionsQ.data.end_date && <p className="mt-1">Berlaku sampai {new Date(`${clubSanctionsQ.data.end_date}T00:00:00`).toLocaleDateString("id-ID")}</p>}
            </div>
          </div>
        </Panel>
      )}
      <Panel className="mb-4">
        <SectionTitle eyebrow="Turnamen" title={tournament.name} />
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarRange className="h-4 w-4" /> {date(tournament.start_date)} – {date(tournament.end_date)}
        </p>
        <label className="mt-4 block text-sm font-semibold">
          Turnamen
          <select
            value={tournament.id}
            onChange={(event) => {
              setSelectedTournamentId(event.target.value);
              setSelectedCategoryId("");
              setSelectedPlayerIds([]);
            }}
            className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
          >
            {tournaments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="mt-3 block text-sm font-semibold">
          Kategori
          <select
            value={category?.id ?? ""}
            onChange={(event) => {
              setSelectedCategoryId(event.target.value);
              setSelectedPlayerIds([]);
            }}
            disabled={!tournament.tournament_categories.length}
            className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
          >
            {!tournament.tournament_categories.length && <option value="">Kategori belum tersedia</option>}
            {tournament.tournament_categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} · lahir {item.min_birth_year}–{item.max_birth_year} · maks. {item.max_squad_size}
              </option>
            ))}
          </select>
        </label>
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Pemain dipilih" value={selectedPlayerIds.length} />
        <Stat label="Batas skuad" value={category?.max_squad_size ?? "—"} />
        <Stat label="Klub" value={activeMembership.clubs?.verified ? "Terverifikasi" : "Perlu verifikasi"} />
      </div>

      <Panel className="mt-4">
        <SectionTitle eyebrow="Screening otomatis" title="Pilih pemain dari roster klub" />
        {playersQ.isLoading && <p className="text-sm text-muted-foreground">Memuat roster…</p>}
        {playersQ.isError && <p className="text-sm text-destructive">Roster gagal dimuat.</p>}
        {!playersQ.isLoading && !playersQ.isError && !players.length && (
          <p className="text-sm text-muted-foreground">Belum ada pemain terdaftar di klub ini.</p>
        )}
        <ul className="divide-y">
          {players.map((player) => {
            const screening = category
              ? calculateTournamentScreeningStatus({
                  birthYear: player.birth_year,
                  clubVerified: player.clubs?.verified ?? false,
                  minBirthYear: category.min_birth_year,
                  maxBirthYear: category.max_birth_year,
                })
              : "unverified";
            const checked = selectedPlayerIds.includes(player.id);
            const screeningLabel =
              screening === "eligible" ? "Memenuhi syarat" : screening === "overage" ? "Lewat umur" : "Perlu verifikasi";
            return (
              <li key={player.id} className="flex items-center gap-3 py-3">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!canRegister || !category || (!checked && selectedPlayerIds.length >= category.max_squad_size)}
                  onChange={() => togglePlayer(player.id)}
                  aria-label={`Pilih ${player.full_name}`}
                  className="h-4 w-4 accent-primary"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{player.full_name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {player.football_id} · Lahir {player.birth_year ?? "belum dicatat"}
                  </p>
                </div>
                <Pill tone={screening === "eligible" ? "success" : screening === "overage" ? "danger" : "warning"}>
                  {screening === "eligible" && <BadgeCheck className="h-3.5 w-3.5" />}
                  {screeningLabel}
                </Pill>
              </li>
            );
          })}
        </ul>
        <Btn
          className="mt-4 w-full"
          disabled={!canRegister || !category || !selectedPlayerIds.length || selectedPlayerIds.length > (category?.max_squad_size ?? 0) || register.isPending || playersQ.isError || clubSanctionsQ.isLoading || clubSanctionsQ.isError || clubSanctionsQ.data?.is_banned === true}
          onClick={() => register.mutate()}
        >
          <Trophy className="h-4 w-4" />
          {register.isPending ? "Mengirim pendaftaran…" : `Daftarkan ${selectedPlayerIds.length} pemain`}
        </Btn>
      </Panel>
    </div>
  );
}