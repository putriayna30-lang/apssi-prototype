import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, BadgeCheck, Network } from "lucide-react";
import { PageHeader, Panel, SectionTitle, Stat, buttonVariants } from "@/components/kit";
import {
  fetchRefereeLicenseQueue,
  fetchTournamentSanctionQueue,
  fetchVerificationQueue,
} from "@/lib/association";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/association")({
  head: () => ({
    meta: [
      { title: "Ringkasan Operasional Asosiasi · BolaID" },
      {
        name: "description",
        content: "Status antrean verifikasi dan tautan ke direktori APSSI.",
      },
      { property: "og:title", content: "Operasional Asosiasi · BolaID" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssociationPage,
});

function AssociationPage() {
  const operationsQ = useQuery({
    queryKey: ["association-operations-summary"],
    retry: false,
    queryFn: async () => {
      const [verification, referees, tournaments] = await Promise.all([
        fetchVerificationQueue(),
        fetchRefereeLicenseQueue(),
        fetchTournamentSanctionQueue(),
      ]);
      return { verification, referees, tournaments };
    },
  });
  const counts = operationsQ.data;

  return (
    <div>
      <PageHeader
        eyebrow="Data antrean live · akses admin asosiasi"
        title="Ringkasan Operasional"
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
        <Stat label="Klub menunggu verifikasi" value={counts?.verification.clubs.length ?? "—"} />
        <Stat label="Lisensi pelatih" value={counts?.verification.licenses.length ?? "—"} />
        <Stat label="Lisensi wasit" value={counts?.referees.length ?? "—"} />
        <Stat label="Izin turnamen" value={counts?.tournaments.length ?? "—"} />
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
          <Link to="/apssi" className={cn(buttonVariants({ variant: "outline" }))}>
            <Network className="h-4 w-4" /> Direktori APSSI · 25 Kabupaten/Kota
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </Panel>
    </div>
  );
}
