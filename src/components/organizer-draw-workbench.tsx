import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dices, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Stat } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchTournamentDrawDetails,
  generateTournamentDraw,
  resetTournamentDraw,
  validateDrawSubmission,
  type CompetitionFormat,
  type DrawSettings,
} from "@/lib/tournament-draw";

const formats: Array<{ value: CompetitionFormat; label: string }> = [
  { value: "single_elimination", label: "Single elimination" },
  { value: "half_round_robin", label: "Half round robin" },
  { value: "full_round_robin", label: "Full round robin" },
  { value: "swiss_system", label: "Swiss system" },
  { value: "group_knockout", label: "Group knockout" },
];

const stageLabels: Record<string, string> = {
  group: "Grup",
  swiss_round: "Swiss",
  round_of_32: "32 Besar",
  round_of_16: "16 Besar",
  quarter_final: "Perempat Final",
  semi_final: "Semi Final",
  third_place: "Perebutan Tempat Ketiga",
  final: "Final",
  league: "Liga",
};

export function OrganizerDrawWorkbench({ initialTournamentId }: { initialTournamentId?: string }) {
  const queryClient = useQueryClient();
  const [selectedTournamentId, setSelectedTournamentId] = useState(initialTournamentId ?? "");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [format, setFormat] = useState<CompetitionFormat>("single_elimination");
  const [settings, setSettings] = useState<DrawSettings>({
    group_count: 4,
    advancing_per_group: 2,
    has_third_place_match: true,
    swiss_rounds: 4,
    group_match_reduction: "standard",
  });
  const [confirmGenerate, setConfirmGenerate] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const tournamentsQ = useQuery({
    queryKey: ["organizer-draw-tournaments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournaments")
        .select("id, name, status, sanction_status, start_date")
        .in("status", ["open_registration", "ongoing"])
        .order("start_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const tournaments = tournamentsQ.data ?? [];
  const tournament = tournaments.find((item) => item.id === selectedTournamentId)
    ?? tournaments.find((item) => item.id === initialTournamentId)
    ?? tournaments[0];
  const effectiveTournamentId = tournament?.id ?? "";

  const categoriesQ = useQuery({
    queryKey: ["organizer-draw-categories", effectiveTournamentId],
    enabled: !!effectiveTournamentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_categories")
        .select("id, code, min_birth_year, max_birth_year")
        .eq("tournament_id", effectiveTournamentId)
        .order("code");
      if (error) throw error;
      return data;
    },
  });
  const categories = categoriesQ.data ?? [];
  const category = categories.find((item) => item.id === selectedCategoryId) ?? categories[0];
  const effectiveCategoryId = category?.id ?? "";

  const approvedTeamsQ = useQuery({
    queryKey: ["organizer-draw-approved-teams", effectiveTournamentId, effectiveCategoryId],
    enabled: !!effectiveTournamentId && !!effectiveCategoryId,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("tournament_registrations")
        .select("id", { count: "exact", head: true })
        .eq("tournament_id", effectiveTournamentId)
        .eq("category_id", effectiveCategoryId)
        .eq("status", "approved");
      if (error) throw error;
      return count ?? 0;
    },
  });
  const detailsQ = useQuery({
    queryKey: ["organizer-draw-details", effectiveTournamentId, effectiveCategoryId],
    enabled: !!effectiveTournamentId && !!effectiveCategoryId,
    queryFn: () => fetchTournamentDrawDetails(effectiveTournamentId, effectiveCategoryId),
  });

  const generate = useMutation({
    mutationFn: async () => {
      if (!tournament || !category) throw new Error("Pilih turnamen dan kategori usia terlebih dahulu.");
      const teamCount = approvedTeamsQ.data ?? 0;
      validateDrawSubmission(tournament.sanction_status, teamCount, format, settings);
      return generateTournamentDraw(tournament.id, category.id, format, settings);
    },
    onSuccess: () => {
      toast.success("Drawing berhasil dibuat.");
      setConfirmGenerate(false);
      void queryClient.invalidateQueries({ queryKey: ["organizer-draw-details", effectiveTournamentId, effectiveCategoryId] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Drawing gagal dibuat."),
  });
  const reset = useMutation({
    mutationFn: async () => {
      const drawId = detailsQ.data?.draw?.id;
      if (!drawId) throw new Error("Drawing tidak ditemukan.");
      await resetTournamentDraw(drawId);
    },
    onSuccess: () => {
      toast.success("Drawing berhasil direset.");
      setConfirmReset(false);
      void queryClient.invalidateQueries({ queryKey: ["organizer-draw-details", effectiveTournamentId, effectiveCategoryId] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Drawing gagal direset."),
  });

  const matches = detailsQ.data?.matches ?? [];
  const teamCount = approvedTeamsQ.data ?? 0;
  const sanctionApproved = tournament?.sanction_status === "approved";
  const canGenerate = sanctionApproved && teamCount >= 2 && !!category && !generate.isPending;

  function updateNumber(key: "group_count" | "advancing_per_group" | "swiss_rounds", value: string) {
    setSettings((current) => ({ ...current, [key]: Number(value) }));
  }

  return (
    <div>
      <PageHeader eyebrow="Operasional kompetisi" title="Drawing & Bagan" />
      <Panel>
        <SectionTitle eyebrow="Konfigurasi drawing" title="Turnamen dan kategori" />
        {tournamentsQ.isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat daftar turnamen…</p>
        ) : tournamentsQ.isError ? (
          <p role="alert" className="text-sm text-destructive">Daftar turnamen gagal dimuat.</p>
        ) : !tournaments.length ? (
          <p className="text-sm text-muted-foreground">Belum ada turnamen yang dapat dipilih.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block text-sm font-medium" htmlFor="draw-tournament">
              Turnamen
              <select
                id="draw-tournament"
                value={effectiveTournamentId}
                onChange={(event) => {
                  setSelectedTournamentId(event.target.value);
                  setSelectedCategoryId("");
                }}
                className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm font-normal"
              >
                {tournaments.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium" htmlFor="draw-category">
              Kategori usia
              <select
                id="draw-category"
                value={effectiveCategoryId}
                onChange={(event) => setSelectedCategoryId(event.target.value)}
                disabled={categoriesQ.isLoading || !categories.length}
                className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm font-normal disabled:opacity-60"
              >
                {!categories.length && <option value="">Belum ada kategori</option>}
                {categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} · {item.min_birth_year}–{item.max_birth_year}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {tournament && !sanctionApproved && (
          <div role="alert" className="mt-4 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
            Turnamen belum mendapatkan SK pengesahan Asosiasi. Drawing baru dinonaktifkan sampai sanction disetujui.
          </div>
        )}
        {tournament?.sanction_status === "approved" && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Pill tone="success">SK Asosiasi disetujui</Pill>
            <Pill tone={matches.length ? "signal" : "neutral"}>{detailsQ.data?.draw?.status ?? "Belum diundi"}</Pill>
          </div>
        )}
      </Panel>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Tim disetujui" value={approvedTeamsQ.isLoading ? "…" : teamCount} sub="Minimal 2 tim" />
        <Stat label="Pertandingan" value={detailsQ.isLoading ? "…" : matches.length} />
        <Stat label="Format tersimpan" value={detailsQ.data?.draw?.format ?? "—"} />
      </div>

      <Panel className="mt-4">
        <SectionTitle eyebrow="Format kompetisi" title="Atur sistem pertandingan" />
        <label className="block max-w-xl text-sm font-medium" htmlFor="draw-format">
          Format drawing
          <select
            id="draw-format"
            value={format}
            onChange={(event) => setFormat(event.target.value as CompetitionFormat)}
            className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm font-normal"
          >
            {formats.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>

        {format === "group_knockout" && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <NumberField id="group-count" label="Jumlah grup" value={settings.group_count ?? 4} onChange={(value) => updateNumber("group_count", value)} min={1} />
            <NumberField id="advance-count" label="Tim lolos per grup" value={settings.advancing_per_group ?? 2} onChange={(value) => updateNumber("advancing_per_group", value)} min={1} />
            <label className="block text-sm font-medium" htmlFor="group-match-reduction">
              Pengurangan laga grup
              <select
                id="group-match-reduction"
                value={settings.group_match_reduction ?? "standard"}
                onChange={(event) => setSettings((current) => ({
                  ...current,
                  group_match_reduction: event.target.value === "cross_pot" ? "cross_pot" : "standard",
                }))}
                className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm font-normal"
              >
                <option value="standard">Setengah kompetisi dalam grup</option>
                <option value="cross_pot">Silang pot atas vs bawah</option>
              </select>
            </label>
            <label className="flex items-center gap-3 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                checked={settings.has_third_place_match ?? true}
                onChange={(event) => setSettings((current) => ({ ...current, has_third_place_match: event.target.checked }))}
                className="h-4 w-4 accent-primary"
              />
              Sertakan laga tempat ketiga
            </label>
          </div>
        )}
        {format === "single_elimination" && (
          <label className="mt-4 flex max-w-xl items-center gap-3 rounded-lg border p-3 text-sm">
            <input
              type="checkbox"
              checked={settings.has_third_place_match ?? true}
              onChange={(event) => setSettings((current) => ({ ...current, has_third_place_match: event.target.checked }))}
              className="h-4 w-4 accent-primary"
            />
            Sertakan laga tempat ketiga
          </label>
        )}
        {format === "swiss_system" && (
          <div className="mt-4 max-w-xl">
            <NumberField id="swiss-rounds" label="Jumlah ronde Swiss" value={settings.swiss_rounds ?? 4} onChange={(value) => updateNumber("swiss_rounds", value)} min={1} />
            <p className="mt-2 text-xs text-muted-foreground">Drawing awal hanya membentuk ronde pertama; ronde berikutnya mengikuti klasemen.</p>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Btn disabled={!canGenerate} onClick={() => setConfirmGenerate(true)}>
            <Dices className="h-4 w-4" /> {generate.isPending ? "Mengundi…" : "Buat Drawing"}
          </Btn>
          {detailsQ.data?.draw && (
            <Btn variant="outline" disabled={reset.isPending} onClick={() => setConfirmReset(true)}>
              <RotateCcw className="h-4 w-4" /> Reset Drawing
            </Btn>
          )}
          {!approvedTeamsQ.isLoading && teamCount < 2 && (
            <span className="text-xs text-muted-foreground">Belum cukup tim disetujui untuk mengundi.</span>
          )}
        </div>
      </Panel>

      <Panel className="mt-4 p-0 sm:p-0">
        <div className="p-4 pb-3 sm:p-5">
          <SectionTitle eyebrow="Hasil drawing" title="Urutan pertandingan" />
        </div>
        {detailsQ.isLoading ? (
          <p className="border-t px-5 py-5 text-sm text-muted-foreground">Memuat hasil drawing…</p>
        ) : detailsQ.isError ? (
          <p role="alert" className="border-t px-5 py-5 text-sm text-destructive">Hasil drawing gagal dimuat.</p>
        ) : !matches.length ? (
          <p className="border-t px-5 py-5 text-sm text-muted-foreground">Belum ada pertandingan pada kategori ini.</p>
        ) : (
          <ol className="divide-y border-t">
            {matches.map((match) => (
              <li key={match.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <Pill tone="pitch">#{match.match_order ?? "—"}</Pill>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {match.home_team} <span className="text-muted-foreground">vs</span> {match.away_team}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {stageLabels[match.stage] ?? match.stage} · Ronde {match.round_number}
                    {match.group_name ? ` · ${match.group_name}` : ""}
                  </p>
                </div>
                <Pill tone={match.status === "completed" ? "success" : "neutral"}>
                  {match.status === "completed" ? "Selesai" : match.status === "in_progress" ? "Berlangsung" : "Terjadwal"}
                </Pill>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Dialog open={confirmGenerate} onOpenChange={setConfirmGenerate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Konfirmasi drawing</DialogTitle>
            <DialogDescription>
              Drawing lama yang belum dimulai akan diganti. Sistem mengacak pasangan untuk {teamCount} tim pada {category?.code ?? "kategori terpilih"}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Btn type="button" variant="outline" onClick={() => setConfirmGenerate(false)}>Batal</Btn>
            <Btn type="button" disabled={!canGenerate} onClick={() => generate.mutate()}>
              {generate.isPending ? "Memproses…" : "Konfirmasi dan undi"}
            </Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset drawing?</DialogTitle>
            <DialogDescription>
              Jadwal yang belum dimulai akan dihapus. Drawing tidak dapat direset jika ada laga berjalan, skor, atau laporan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Btn type="button" variant="outline" onClick={() => setConfirmReset(false)}>Batal</Btn>
            <Btn type="button" disabled={reset.isPending} onClick={() => reset.mutate()}>
              {reset.isPending ? "Mereset…" : "Reset drawing"}
            </Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
  min,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: string) => void;
  min: number;
}) {
  return (
    <label className="block text-sm font-medium" htmlFor={id}>
      {label}
      <input
        id={id}
        type="number"
        min={min}
        step={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm font-normal"
      />
    </label>
  );
}