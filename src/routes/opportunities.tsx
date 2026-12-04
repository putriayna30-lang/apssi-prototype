import { createFileRoute, Link } from "@tanstack/react-router";
import { BriefcaseBusiness, CalendarDays, Users } from "lucide-react";
import { PageHeader, Panel, SectionTitle, buttonVariants } from "@/components/kit";
import { useRole } from "@/lib/roles";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/opportunities")({
  head: () => ({
    meta: [
      { title: "Peluang Pemain · BolaID" },
      { name: "description", content: "Pilih portal resmi sesuai peran Anda." },
    ],
  }),
  component: OpportunitiesRedirectHub,
});

function OpportunitiesRedirectHub() {
  const { role } = useRole();
  const destination =
    role.id === "coach"
      ? {
          to: "/ssb/jobs" as const,
          title: "Bursa Kerja Pelatih",
          description: "Kelola lowongan pelatih melalui portal resmi SSB.",
          action: "Buka bursa kerja",
          Icon: BriefcaseBusiness,
        }
      : role.id === "scout"
        ? {
            to: "/scout" as const,
            title: "Talent Pool Turnamen Resmi",
            description: "Cari pemain yang tampil pada kompetisi resmi dan memiliki izin wali.",
            action: "Buka talent pool",
            Icon: Users,
          }
        : {
            to: "/schedule" as const,
            title: "Jadwal Kompetisi Resmi",
            description: "Lihat agenda pertandingan dan kompetisi yang tercatat di BolaID.",
            action: "Buka jadwal",
            Icon: CalendarDays,
          };
  const Icon = destination.Icon;

  return (
    <div className="max-w-2xl">
      <PageHeader
        eyebrow={`${role.label} · portal resmi`}
        title="Peluang kini berada di portal peran"
      />
      <Panel className="mt-4">
        <SectionTitle eyebrow="Tujuan yang disarankan" title={destination.title} />
        <p className="mb-4 text-sm text-muted-foreground">{destination.description}</p>
        <Link to={destination.to} className={cn(buttonVariants({ size: "sm" }))}>
          <Icon className="h-4 w-4" /> {destination.action}
        </Link>
      </Panel>
    </div>
  );
}
