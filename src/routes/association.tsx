import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowUpRight, BadgeCheck, Download, Search } from "lucide-react";
import { Btn, PageHeader, Panel, SectionTitle, Stat, buttonVariants } from "@/components/kit";
import {
  fetchActiveRefereeCount,
  fetchActiveTournamentsMonitoring,
  fetchRefereeLicenseQueue,
  fetchTournamentSanctionQueue,
  fetchVerificationQueue,
  fetchVerifiedClubsDirectory,
  fetchDelegatedMatches,
  fetchEligibleReferees,
  assignMatchReferee,
  fetchAssociationAuditLogs,
  filterAssociationAuditLogs,
  associationAuditActionLabel,
  associationAuditTargetLabel,
  fetchGrassrootsTalentSummary,
  ASSOCIATION_AUDIT_QUERY_KEY,
  type AssociationAuditFilter,
  type DelegatedMatch,
} from "@/lib/association";
import { cn } from "@/lib/utils";
import { fetchAssociationSanctions } from "@/lib/discipline";
import {
  downloadCsvReport,
  exportActiveSanctionsCsv,
  exportClubsDirectoryCsv,
  exportRefereesDirectoryCsv,
  exportTournamentsMonitoringCsv,
  exportAuditLogsToCsv,
} from "@/lib/export-reports";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/association")({
  head: () => ({
    meta: [
      { title: "Ringkasan Operasional Asosiasi · BolaID" },
      {
        name: "description",
        content: "Status antrean verifikasi legalitas klub dan regulasi kompetisi.",
      },
      { property: "og:title", content: "Operasional Asosiasi · BolaID" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssociationPage,
});

function AssociationPage() {
  const queryClient = useQueryClient();
  const [clubSearch, setClubSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [tournamentFilter, setTournamentFilter] = useState("");
  const [selectedMatch, setSelectedMatch] = useState<DelegatedMatch | null>(null);
  const [selectedRefereeId, setSelectedRefereeId] = useState("");
  const [auditFilter, setAuditFilter] = useState<AssociationAuditFilter>("all");
  const operationsQ = useQuery({
    queryKey: ["association-operations-summary"],
    retry: false,
    queryFn: async () => {
      const [verification, referees, tournaments, activeTournaments, clubs, activeReferees] = await Promise.all([
        fetchVerificationQueue(),
        fetchRefereeLicenseQueue(),
        fetchTournamentSanctionQueue(),
        fetchActiveTournamentsMonitoring(),
        fetchVerifiedClubsDirectory(),
        fetchActiveRefereeCount(),
      ]);
      return { verification, referees, tournaments, activeTournaments, clubs, activeReferees };
    },
  });
  const counts = operationsQ.data;
  const clubs = counts?.clubs ?? [];
  const cities = [...new Set(clubs.map((club) => club.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id-ID"));
  const visibleClubs = clubs.filter((club) =>
    (!cityFilter || club.city === cityFilter) &&
    (!clubSearch.trim() || club.name.toLocaleLowerCase("id-ID").includes(clubSearch.trim().toLocaleLowerCase("id-ID"))),
  );
  const pendingClubCount = counts?.verification.clubs.filter((club) => club.legal_status === "pending").length ?? 0;
  const activeTournaments = counts?.activeTournaments ?? [];
  const delegatedTournaments = activeTournaments.filter(
    (tournament: any) => tournament.referee_assignment_authority === "association",
  );
  const delegatedMatchesQ = useQuery({
    queryKey: ["association-delegated-matches", tournamentFilter || null],
    retry: false,
    queryFn: () => fetchDelegatedMatches(tournamentFilter || undefined),
  });
  const auditQ = useQuery({
    queryKey: ["association-audit-logs"],
    retry: false,
    queryFn: () => fetchAssociationAuditLogs(50),
  });
  const visibleAuditLogs = filterAssociationAuditLogs(auditQ.data ?? [], auditFilter);
  const talentQ = useQuery({
    queryKey: ["association-grassroots-talents"],
    retry: false,
    queryFn: fetchGrassrootsTalentSummary,
  });
  const sanctionsQ = useQuery({
    queryKey: ["association-active-sanctions-report"],
    retry: false,
    queryFn: fetchAssociationSanctions,
  });
  const eligibleRefereesQ = useQuery({
    queryKey: ["association-eligible-referees"],
    retry: false,
    queryFn: fetchEligibleReferees,
  });
  const assignMutation = useMutation({
    mutationFn: ({ matchId, refereeUserId }: { matchId: string; refereeUserId: string }) =>
      assignMatchReferee(matchId, refereeUserId),
    onSuccess: () => {
      toast.success("Wasit berhasil ditugaskan.");
      setSelectedMatch(null);
      setSelectedRefereeId("");
      void queryClient.invalidateQueries({ queryKey: ["association-delegated-matches"] });
      void queryClient.invalidateQueries({ queryKey: ASSOCIATION_AUDIT_QUERY_KEY });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Penugasan wasit gagal disimpan."),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Data antrean live · akses admin asosiasi"
        title="Command Center Asosiasi"
      />

      {operationsQ.isError && (
        <Panel className="mt-4 border-warning/40 bg-warning-soft">
          <p role="alert" className="text-sm">
            Status operasional hanya tersedia untuk admin asosiasi. Masuk dengan akun yang berwenang
            untuk memuat antrean aktual.
          </p>
        </Panel>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="SSB terverifikasi" value={counts?.clubs.length ?? "—"} sub={`${pendingClubCount} menunggu verifikasi`} />
        <Stat label="Wasit aktif C1 / Grassroots" value={counts?.activeReferees ?? "—"} sub="Lisensi terverifikasi dan berlaku" />
        <Stat label="Turnamen musim berjalan" value={counts ? activeTournaments.length : "—"} sub="Pengajuan, pendaftaran, dan berlangsung" />
        <Stat label="Antrean sanction" value={counts?.tournaments.length ?? "—"} sub="Menunggu tinjauan asosiasi" />
      </div>

      {operationsQ.isLoading && (
        <p className="mt-3 text-sm text-muted-foreground">Memuat antrean operasional…</p>
      )}

      <Panel className="mt-4">
        <SectionTitle eyebrow="Tindak lanjut" title="Portal asosiasi" />
        <div className="flex flex-wrap gap-3">
          <Link
            to="/association/verification"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <BadgeCheck className="h-4 w-4" /> Verifikasi Legalitas & Lisensi
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </Panel>

      <section className="mt-6" aria-label="Monitoring kompetisi dan sanction">
        <SectionTitle eyebrow="Kompetisi dan perizinan" title="Monitoring Kompetisi & Sanction" />
        <Panel className="mt-3 overflow-hidden p-0">
          {operationsQ.isLoading ? <p className="p-4 text-sm text-muted-foreground">Memuat monitoring kompetisi…</p> : activeTournaments.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Tidak ada kompetisi aktif atau pengajuan sanction.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="border-b bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-4 py-3">Nama turnamen</th><th className="px-4 py-3">Kategori usia</th><th className="px-4 py-3">Penyelenggaraan</th><th className="px-4 py-3">Otoritas wasit</th><th className="px-4 py-3">Status sanction</th><th className="px-4 py-3">Aksi</th></tr></thead>
                <tbody className="divide-y">
                  {activeTournaments.map((tournament: any) => {
                    const categoryCodes = (tournament.tournament_categories ?? []).map((category: { code: string }) => category.code).join(", ") || "Belum ditentukan";
                    const authority = tournament.referee_assignment_authority === "delegated_organizer" ? "Panitia" : "Didelegasikan ke Asosiasi";
                    const sanction = tournament.sanction_status ?? "draft";
                    return <tr key={tournament.id}>
                      <td className="px-4 py-3"><span className="font-semibold">{tournament.name}</span><span className="block text-xs text-muted-foreground capitalize">{tournament.status.replaceAll("_", " ")}</span></td>
                      <td className="px-4 py-3">{categoryCodes}</td>
                      <td className="px-4 py-3">{new Date(`${tournament.start_date}T00:00:00`).toLocaleDateString("id-ID")} – {new Date(`${tournament.end_date}T00:00:00`).toLocaleDateString("id-ID")}</td>
                      <td className="px-4 py-3">{authority}</td>
                      <td className="px-4 py-3"><span className="rounded-sm border px-2 py-1 text-xs capitalize">{sanction}</span></td>
                      <td className="px-4 py-3">{sanction === "submitted" ? <Link to="/association/verification" className="font-semibold text-primary underline underline-offset-4">Tinjau Izin</Link> : tournament.status === "ongoing" ? <Link to="/organizer/checkin" className="font-semibold text-primary underline underline-offset-4">Masuk ke Roster Pertandingan</Link> : <Link to="/association/verification" className="font-semibold text-primary underline underline-offset-4">Lihat Detail</Link>}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </section>

      <section className="mt-6" aria-label="Pusat laporan ekosistem">
        <SectionTitle eyebrow="Akuntabilitas regulasi" title="Unduh Laporan Resmi (.CSV)" />
        <Panel className="mt-3 flex flex-wrap gap-2">
          <Btn size="sm" variant="outline" onClick={() => downloadCsvReport("direktori-ssb-terakreditasi.csv", exportClubsDirectoryCsv(clubs))}>Rekap Direktori SSB Terakreditasi</Btn>
          <Btn size="sm" variant="outline" onClick={() => downloadCsvReport("perangkat-wasit-aktif.csv", exportRefereesDirectoryCsv(eligibleRefereesQ.data ?? []))}>Rekap Perangkat Wasit Aktif & Lisensi</Btn>
          <Btn size="sm" variant="outline" onClick={() => downloadCsvReport("izin-rekomendasi-turnamen.csv", exportTournamentsMonitoringCsv(activeTournaments))}>Rekap Izin Turnamen</Btn>
          <Btn size="sm" variant="outline" onClick={() => downloadCsvReport("sanksi-komdis-aktif.csv", exportActiveSanctionsCsv((sanctionsQ.data ?? []).filter((sanction) => sanction.issuer_org === "association_komdis")))}>Rekap Sanksi Komdis Aktif</Btn>
        </Panel>
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-[1.1fr_.9fr]" aria-label="Audit dan talenta grassroots">
        <div>
          <SectionTitle eyebrow="Riwayat keputusan" title="Audit Trail & Catatan Regulasi" />
          <Panel className="mt-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter audit trail">
              {([
                ["all", "Semua"], ["club", "Verifikasi SSB"], ["license", "Lisensi Pelatih/Wasit"],
                ["sanction", "Sanksi Komdis"], ["referee", "Penugasan Wasit"], ["payment", "Pembayaran"],
              ] as const).map(([value, label]) => (
                <button key={value} type="button" onClick={() => setAuditFilter(value)} className={cn("rounded-md border px-3 py-1.5 text-xs", auditFilter === value && "border-primary bg-primary/5 text-primary")}>{label}</button>
              ))}
              </div>
              <Btn
                size="sm"
                variant="outline"
                disabled={!auditQ.data?.length}
                onClick={() => exportAuditLogsToCsv(visibleAuditLogs)}
              >
                <Download className="h-4 w-4" /> Ekspor CSV
              </Btn>
            </div>
            {auditQ.isLoading ? (
              <p className="py-6 text-sm text-muted-foreground">Memuat audit trail…</p>
            ) : auditQ.isError ? (
              <p className="py-6 text-sm text-destructive">Audit trail gagal dimuat.</p>
            ) : visibleAuditLogs.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">Belum ada catatan keputusan regulasi.</p>
            ) : (
              <div className="divide-y">
                {visibleAuditLogs.map((log) => (
                  <article key={log.id} className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted-foreground">{new Date(log.created_at).toLocaleString("id-ID")}</span>
                      <span className="rounded-sm border px-2 py-0.5 text-xs font-semibold">{associationAuditActionLabel(log.action_type)}</span>
                      <span className="rounded-sm bg-muted px-2 py-0.5 text-xs text-muted-foreground">{associationAuditTargetLabel(log.target_type)}</span>
                    </div>
                    <p className="mt-1 text-sm"><span className="font-semibold">{log.actor_name || log.actor_user_id}</span> · {log.target_name}</p>
                    {log.notes && <p className="mt-1 text-xs text-muted-foreground">{log.notes}</p>}
                  </article>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div>
          <SectionTitle eyebrow="Pemantauan usia dini" title="Talenta Grassroots" />
          <Panel className="mt-3">
            {talentQ.isLoading ? (
              <p className="py-6 text-sm text-muted-foreground">Memuat ringkasan talenta…</p>
            ) : talentQ.isError ? (
              <p className="py-6 text-sm text-destructive">Ringkasan talenta gagal dimuat.</p>
            ) : talentQ.data ? (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {["U-10", "U-12", "U-14", "U-16"].map((category) => {
                    const count = talentQ.data.age_distribution.find((item) => item.category === category)?.total_players ?? 0;
                    return <div key={category} className="rounded-md border p-3"><p className="text-xs text-muted-foreground">{category}</p><p className="mt-1 text-xl font-semibold">{count}</p></div>;
                  })}
                </div>
                <div className="mt-3 border-t pt-3">
                  <p className="text-xs text-muted-foreground">Pemain aktif kompetisi resmi</p>
                  <p className="text-2xl font-semibold">{talentQ.data.active_competition_players}</p>
                </div>
                <div className="mt-3 border-t pt-3">
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">Top talenta</p>
                  {talentQ.data.top_talents.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada data laga resmi.</p> : (
                    <div className="divide-y">
                      {talentQ.data.top_talents.slice(0, 5).map((talent) => (
                        <div key={`${talent.player_name}-${talent.club_name}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                          <div><p className="font-semibold">{talent.player_name}</p><p className="text-xs text-muted-foreground">{talent.club_name} · {talent.category}</p></div>
                          <span className="shrink-0 text-right text-xs"><b>{talent.caps}</b> caps · <b>{talent.average_rating}</b>/10</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </Panel>
        </div>
      </section>

      <section className="mt-6" aria-label="Penugasan perangkat pertandingan">
        <SectionTitle eyebrow="Kewenangan Asosiasi" title="Penugasan Perangkat Pertandingan (Wasit)" />
        <Panel className="mt-3">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold" htmlFor="delegated-tournament-filter">Filter turnamen</label>
            <select
              id="delegated-tournament-filter"
              value={tournamentFilter}
              onChange={(event) => setTournamentFilter(event.target.value)}
              className="h-9 min-w-56 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Semua turnamen aktif</option>
              {delegatedTournaments.map((tournament: any) => (
                <option key={tournament.id} value={tournament.id}>{tournament.name}</option>
              ))}
            </select>
          </div>
          {delegatedMatchesQ.isLoading ? (
            <p className="py-6 text-sm text-muted-foreground">Memuat daftar pertandingan…</p>
          ) : delegatedMatchesQ.isError ? (
            <p className="py-6 text-sm text-destructive">Daftar pertandingan gagal dimuat.</p>
          ) : (delegatedMatchesQ.data ?? []).length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">Tidak ada pertandingan dalam kewenangan asosiasi.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Waktu &amp; Lapangan</th>
                    <th className="px-4 py-3">Pertandingan</th>
                    <th className="px-4 py-3">Turnamen/Kategori</th>
                    <th className="px-4 py-3">Wasit Bertugas</th>
                    <th className="px-4 py-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(delegatedMatchesQ.data ?? []).map((match) => (
                    <tr key={match.match_id}>
                      <td className="px-4 py-3">
                        <span className="font-semibold">{match.kickoff_time || "—"}</span>
                        <span className="block text-xs text-muted-foreground">{match.venue || "Lapangan belum ditentukan"}</span>
                        <span className="block text-xs text-muted-foreground">{match.match_date}</span>
                      </td>
                      <td className="px-4 py-3 font-semibold">{match.home_team_name} <span className="text-muted-foreground">vs</span> {match.away_team_name}</td>
                      <td className="px-4 py-3"><span className="font-medium">{match.tournament_name}</span><span className="block text-xs text-muted-foreground">{match.category_code || "Kategori umum"}</span></td>
                      <td className="px-4 py-3">
                        {match.referee_id ? (
                          <><span className="rounded-sm border px-2 py-1 text-xs">{match.referee_license_level || "Lisensi"}</span><span className="ml-2 font-semibold">{match.referee_name}</span></>
                        ) : (
                          <span className="text-muted-foreground">Belum Ditugaskan</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Btn size="sm" variant="outline" onClick={() => {
                          setSelectedMatch(match);
                          setSelectedRefereeId(match.referee_id ?? "");
                        }}>
                          {match.referee_id ? "Ganti Wasit" : "Tugaskan Wasit"}
                        </Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </section>

      <Dialog open={!!selectedMatch} onOpenChange={(open) => { if (!open) { setSelectedMatch(null); setSelectedRefereeId(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedMatch?.referee_id ? "Ganti Wasit" : "Tugaskan Wasit"}</DialogTitle>
            <DialogDescription>
              {selectedMatch ? `${selectedMatch.home_team_name} vs ${selectedMatch.away_team_name}` : "Pilih wasit berlisensi."}
            </DialogDescription>
          </DialogHeader>
          <label className="block text-sm font-semibold">
            Wasit eligible
            <select
              value={selectedRefereeId}
              onChange={(event) => setSelectedRefereeId(event.target.value)}
              className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Pilih wasit</option>
              {(eligibleRefereesQ.data ?? []).map((referee) => (
                <option key={referee.referee_user_id} value={referee.referee_user_id}>
                  {referee.referee_name} · {referee.referee_id_code} · {referee.license_level} · {referee.region}
                </option>
              ))}
            </select>
          </label>
          {eligibleRefereesQ.isLoading && <p className="text-xs text-muted-foreground">Memuat daftar wasit…</p>}
          {eligibleRefereesQ.isError && <p className="text-xs text-destructive">Daftar wasit eligible gagal dimuat.</p>}
          <DialogFooter>
            <Btn variant="outline" onClick={() => { setSelectedMatch(null); setSelectedRefereeId(""); }}>Batal</Btn>
            <Btn
              disabled={!selectedMatch || !selectedRefereeId || assignMutation.isPending}
              onClick={() => selectedMatch && selectedRefereeId && assignMutation.mutate({
                matchId: selectedMatch.match_id,
                refereeUserId: selectedRefereeId,
              })}
            >
              {assignMutation.isPending ? "Menugaskan…" : "Simpan Penugasan"}
            </Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <section className="mt-6" aria-label="Direktori klub resmi PSSI">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <SectionTitle eyebrow="Legalitas klub" title="Direktori SSB Resmi PSSI" />
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <label className="relative min-w-[220px] flex-1 sm:flex-none"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input aria-label="Cari nama SSB" value={clubSearch} onChange={(event) => setClubSearch(event.target.value)} placeholder="Cari nama SSB" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm" /></label>
            <select aria-label="Filter kota atau kabupaten" value={cityFilter} onChange={(event) => setCityFilter(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">Semua kota/kabupaten</option>{cities.map((city) => <option key={city} value={city}>{city}</option>)}</select>
          </div>
        </div>
        <Panel className="mt-3 overflow-hidden p-0">
          {operationsQ.isLoading ? <p className="p-4 text-sm text-muted-foreground">Memuat direktori SSB…</p> : visibleClubs.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Tidak ada SSB resmi yang sesuai pencarian.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-4 py-3">Nama SSB</th><th className="px-4 py-3">Kota / Kabupaten</th><th className="px-4 py-3">Kontak admin SSB</th><th className="px-4 py-3">Registrasi</th><th className="px-4 py-3">Legalitas</th></tr></thead>
                <tbody className="divide-y">
                  {visibleClubs.map((club) => <tr key={club.id}>
                    <td className="px-4 py-3"><div className="flex items-center gap-3">{club.logo_url ? <img src={club.logo_url} alt="" className="h-9 w-9 rounded-sm border object-cover" /> : <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-muted"><BadgeCheck className="h-4 w-4 text-muted-foreground" /></span>}<span className="font-semibold">{club.name}</span></div></td>
                    <td className="px-4 py-3">{club.city || "—"}</td>
                    <td className="px-4 py-3">{club.contact_name || "—"}{club.contact_phone && <span className="block text-xs text-muted-foreground">{club.contact_phone}</span>}</td>
                    <td className="px-4 py-3">{club.registration_number || "—"}</td>
                    <td className="px-4 py-3"><span className="inline-flex items-center gap-1 font-medium text-success"><BadgeCheck className="h-4 w-4" />PSSI Resmi</span></td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </section>
    </div>
  );
}
