import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowUpRight, BadgeCheck, Search } from "lucide-react";
import { PageHeader, Panel, SectionTitle, Stat, buttonVariants } from "@/components/kit";
import {
  fetchActiveRefereeCount,
  fetchActiveTournamentsMonitoring,
  fetchRefereeLicenseQueue,
  fetchTournamentSanctionQueue,
  fetchVerificationQueue,
  fetchVerifiedClubsDirectory,
} from "@/lib/association";
import { cn } from "@/lib/utils";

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
  const [clubSearch, setClubSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("");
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
