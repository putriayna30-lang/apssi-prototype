import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { BadgeCheck, CalendarRange, Trophy } from "lucide-react";
import { PageHeader, Panel, Pill, SectionTitle, Segmented, Stat } from "@/components/kit";
import { TournamentBracketViewer } from "@/components/tournament-bracket-viewer";
import { supabase } from "@/integrations/supabase/client";
import { isTournamentSanctioned } from "@/lib/tournament";

export const Route = createFileRoute("/tournament")({
  head: () => ({
    meta: [
      { title: "Turnamen · BolaID" },
      {
        name: "description",
        content: "Daftar turnamen sepak bola dan kategori usia yang sedang dibuka.",
      },
      { property: "og:title", content: "Turnamen · BolaID" },
      {
        property: "og:description",
        content: "Informasi turnamen dan kategori usia BolaID.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TournamentPage,
});

function TournamentPage() {
  const [selectedTournamentId, setSelectedTournamentId] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [activeTab, setActiveTab] = useState<"bracket" | "standings" | "info">("bracket");
  const tournamentsQ = useQuery({
    queryKey: ["tournaments", "public-active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournaments")
        .select("id, name, slug, description, start_date, end_date, status, sanction_status, sanction_number, tournament_categories(id, code, min_birth_year, max_birth_year, max_squad_size)")
        .in("status", ["open_registration", "ongoing"])
        .order("start_date");
      if (error) throw error;
      return data;
    },
  });

  if (tournamentsQ.isLoading) {
    return <p className="text-sm text-muted-foreground">Memuat turnamen…</p>;
  }
  if (tournamentsQ.isError) {
    return <p className="text-sm text-destructive">Daftar turnamen gagal dimuat.</p>;
  }

  const tournaments = tournamentsQ.data ?? [];
  if (!tournaments.length) {
    return (
      <div>
        <PageHeader eyebrow="Kompetisi" title="Belum ada turnamen aktif" />
        <Panel>
          <div className="flex items-center gap-3">
            <Trophy className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Turnamen akan tampil di sini saat pendaftaran dibuka atau kompetisi dimulai.
            </p>
          </div>
        </Panel>
      </div>
    );
  }

  const date = (value: string) =>
    new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  const statusLabel = (status: string) =>
    status === "open_registration" ? "Pendaftaran dibuka" : "Sedang berlangsung";
  const selectedTournament = tournaments.find((tournament) => tournament.id === selectedTournamentId)
    ?? tournaments[0];
  if (!selectedTournament) return null;
  const categories = selectedTournament.tournament_categories;
  const selectedCategory = categories.find((category) => category.id === selectedCategoryId)
    ?? categories[0];

  return (
    <div>
      <PageHeader eyebrow="Kompetisi BolaID" title={selectedTournament.name}>
        <p className="mt-2 text-sm text-muted-foreground">
          {selectedTournament.description || "Informasi turnamen, periode pelaksanaan, dan kategori usia."}
        </p>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        {tournaments.length > 1 && (
          <label className="grid min-w-56 gap-1 text-xs font-semibold text-muted-foreground">
            Pilih turnamen
            <select
              value={selectedTournament.id}
              onChange={(event) => {
                setSelectedTournamentId(event.target.value);
                setSelectedCategoryId("");
              }}
              className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
            >
              {tournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.name}</option>)}
            </select>
          </label>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={selectedTournament.status === "ongoing" ? "success" : "signal"}>
            {statusLabel(selectedTournament.status)}
          </Pill>
          <Pill>{categories.length} kategori usia</Pill>
        </div>
      </div>

      {categories.length > 0 && (
        <Segmented
          options={categories.map((category) => ({ value: category.id, label: category.code }))}
          value={selectedCategory?.id ?? ""}
          onChange={setSelectedCategoryId}
          className="mb-4"
        />
      )}
      <Segmented
        options={[
          { value: "bracket", label: "Bagan & Jadwal" },
          { value: "standings", label: "Klasemen & Top Scorer" },
          { value: "info", label: "Informasi & Regulasi" },
        ] as const}
        value={activeTab}
        onChange={setActiveTab}
        className="mb-4"
      />

      {activeTab === "bracket" && (
        selectedCategory
          ? <TournamentBracketViewer tournamentId={selectedTournament.id} categoryId={selectedCategory.id} />
          : <Panel><p className="text-sm text-muted-foreground">Kategori usia belum ditambahkan ke turnamen ini.</p></Panel>
      )}
      {activeTab === "standings" && (
        <TournamentAggregates tournamentId={selectedTournament.id} categoryCode={selectedCategory?.code ?? null} />
      )}
      {activeTab === "info" && (
        <div className="space-y-4">
          <Panel>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <SectionTitle eyebrow="Periode kompetisi" title={selectedTournament.name} />
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CalendarRange className="h-4 w-4 text-primary" />
                  {date(selectedTournament.start_date)} – {date(selectedTournament.end_date)}
                </p>
              </div>
              {isTournamentSanctioned(selectedTournament.sanction_status) ? (
                <Pill tone="success"><BadgeCheck className="h-3.5 w-3.5" /> SK disahkan Asosiasi</Pill>
              ) : (
                <Pill tone="warning">SK belum disahkan</Pill>
              )}
            </div>
            {selectedTournament.sanction_number && (
              <p className="mt-3 font-mono text-xs text-muted-foreground">Nomor SK: {selectedTournament.sanction_number}</p>
            )}
            {selectedTournament.description && <p className="mt-3 text-sm">{selectedTournament.description}</p>}
          </Panel>
          <SectionTitle eyebrow="Kelompok umur" title="Kategori turnamen" />
          {categories.length ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((category) => (
                <Stat
                  key={category.id}
                  label={category.code}
                  value={`${category.min_birth_year}–${category.max_birth_year}`}
                  sub={`Tahun lahir · Maks. ${category.max_squad_size} pemain`}
                />
              ))}
            </div>
          ) : <Panel><p className="text-sm text-muted-foreground">Kategori belum ditambahkan.</p></Panel>}
        </div>
      )}
    </div>
  );
}

function TournamentAggregates({ tournamentId, categoryCode }: { tournamentId: string; categoryCode: string | null }) {
  const standingsQ = useQuery({
    queryKey: ["tournament-standings", tournamentId, categoryCode],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_tournament_standings", { p_tournament_id: tournamentId, p_category: categoryCode });
      if (error) throw error;
      return data ?? [];
    },
  });
  const scorersQ = useQuery({
    queryKey: ["tournament-top-scorers", tournamentId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_tournament_top_scorers", { p_tournament_id: tournamentId });
      if (error) throw error;
      return data ?? [];
    },
  });

  const standings = standingsQ.data ?? [];
  const scorers = scorersQ.data ?? [];
  return (
    <div className="mb-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <Panel>
        <SectionTitle eyebrow="Hasil completed" title="Klasemen turnamen" />
        {standings.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-2">Tim</th><th>M</th><th>Mn</th><th>S</th><th>K</th><th>GM</th><th>GK</th><th>SG</th><th>Poin</th></tr></thead>
              <tbody>{standings.map((row: any, index: number) => <tr key={row.club_id} className="border-t"><td className="py-2 font-semibold">{index + 1}. {row.club_name}</td><td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td><td>{row.goals_for}</td><td>{row.goals_against}</td><td>{row.goal_difference}</td><td className="font-bold">{row.points}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="text-sm text-muted-foreground">Belum ada klasemen dari laga completed.</p>}
      </Panel>
      <Panel>
        <SectionTitle eyebrow="Turnamen" title="Top Scorer" />
        {scorers.length ? <ol className="space-y-2">{scorers.slice(0, 10).map((row: any, index: number) => <li key={row.player_id} className="flex items-center gap-3 rounded-xl border p-3"><span className="w-5 font-mono text-xs">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{row.player_name}</p><p className="text-xs text-muted-foreground">{row.club_name}</p></div><Pill tone="success">{row.goals} gol</Pill></li>)}</ol> : <p className="text-sm text-muted-foreground">Belum ada pencetak gol.</p>}
      </Panel>
    </div>
  );
}
