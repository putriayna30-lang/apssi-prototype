import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, CalendarRange, Trophy } from "lucide-react";
import { PageHeader, Panel, Pill, SectionTitle } from "@/components/kit";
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
  const selectedTournament = tournaments[0];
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

  return (
    <div>
      <PageHeader eyebrow="Kompetisi BolaID" title="Turnamen aktif">
        <p className="mt-2 text-sm text-muted-foreground">
          Informasi turnamen, periode pelaksanaan, dan kategori usia.
        </p>
      </PageHeader>
      {selectedTournament && <TournamentAggregates tournamentId={selectedTournament.id} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {tournaments.map((tournament) => (
          <Panel key={tournament.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold">{tournament.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{tournament.description || "Informasi turnamen belum ditambahkan."}</p>
                {isTournamentSanctioned(tournament.sanction_status) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Pill tone="success"><BadgeCheck className="mr-1 h-3.5 w-3.5" /> Sanctioned by Asosiasi</Pill>
                    {tournament.sanction_number && (
                      <span className="font-mono text-xs text-muted-foreground">{tournament.sanction_number}</span>
                    )}
                  </div>
                )}
              </div>
              <Pill tone={tournament.status === "ongoing" ? "success" : "signal"}>
                {statusLabel(tournament.status)}
              </Pill>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm">
              <CalendarRange className="h-4 w-4 text-primary" />
              {date(tournament.start_date)} – {date(tournament.end_date)}
            </p>
            <div className="mt-4 border-t pt-3">
              <SectionTitle eyebrow="Kategori usia" title={`${tournament.tournament_categories.length} kategori`} />
              {tournament.tournament_categories.length ? (
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {tournament.tournament_categories.map((category) => (
                    <li key={category.id} className="rounded-lg border p-3">
                      <p className="font-display text-base font-bold">{category.code}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Lahir {category.min_birth_year}–{category.max_birth_year}
                      </p>
                      <p className="text-xs text-muted-foreground">Maks. {category.max_squad_size} pemain</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Kategori belum ditambahkan.</p>
              )}
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}

function TournamentAggregates({ tournamentId }: { tournamentId: string }) {
  const standingsQ = useQuery({
    queryKey: ["tournament-standings", tournamentId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_tournament_standings", { p_tournament_id: tournamentId, p_category: null });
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
