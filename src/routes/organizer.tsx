import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, ScanLine, ShieldAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Segmented, Stat } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { TournamentFinesManager, TournamentRulesForm } from "@/components/organizer-tournament-finance";

export const Route = createFileRoute("/organizer")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    return { user: data.user };
  },
  head: () => ({
    meta: [
      { title: "Kelola Turnamen · Makassar Youth Cup 2027 · BolaID" },
      {
        name: "description",
        content:
          "Pendaftaran tim, pembayaran, verifikasi roster Football ID, drawing, dan penugasan wasit.",
      },
      { property: "og:title", content: "Kelola Turnamen · BolaID" },
      {
        property: "og:description",
        content: "Semua operasional turnamen usia dini dalam satu dashboard.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OrganizerPage,
});

function OrganizerPage() {
  const { user } = Route.useRouteContext();
  const rolesQ = useQuery({
    queryKey: ["my-roles", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      if (error) throw error;
      return data.map((item) => item.role);
    },
  });
  if (rolesQ.isLoading) return <p className="text-sm text-muted-foreground">Memuat akses panitia…</p>;
  if (rolesQ.isError) return <p className="text-sm text-destructive">Akses panitia gagal dimuat.</p>;
  if (!rolesQ.data?.some((role) => role === "organizer" || role === "admin")) {
    return (
      <Panel className="mx-auto max-w-lg">
        <div className="flex gap-3 text-sm">
          <ShieldAlert className="h-6 w-6 shrink-0 text-warning" />
          <p>Dashboard ini hanya tersedia untuk akun organizer atau admin.</p>
        </div>
      </Panel>
    );
  }
  return <OrganizerTournamentDashboard />;
}

type TournamentSummary = {
  id: string;
  name: string;
  status: string;
  start_date: string;
  end_date: string;
};

function OrganizerTournamentDashboard() {
  const tournamentsQ = useQuery({
    queryKey: ["organizer-tournaments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournaments")
        .select("id, name, status, start_date, end_date")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  if (tournamentsQ.isLoading) return <p className="text-sm text-muted-foreground">Memuat turnamen…</p>;
  if (tournamentsQ.isError) return <p className="text-sm text-destructive">Data turnamen gagal dimuat.</p>;
  const tournaments = tournamentsQ.data ?? [];
  if (!tournaments.length) {
    return (
      <div>
        <PageHeader eyebrow="Operasional kompetisi" title="Belum ada turnamen" />
        <Panel>
          <p className="text-sm text-muted-foreground">Turnamen yang sudah dibuat akan tampil di dashboard ini.</p>
        </Panel>
      </div>
    );
  }
  return <TournamentRegistrations tournaments={tournaments} />;
}

function TournamentRegistrations({ tournaments }: { tournaments: TournamentSummary[] }) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState(tournaments[0]!.id);
  const [activeTab, setActiveTab] = useState<"registration" | "rules" | "fines">("registration");
  const tournament = tournaments.find((item) => item.id === selectedId) ?? tournaments[0]!;
  const registrationsQ = useQuery({
    queryKey: ["tournament-registrations", tournament.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_registrations")
        .select("id, status, created_at, tournament_categories(code), clubs(name)")
        .eq("tournament_id", tournament.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const registrationIds = (registrationsQ.data ?? []).map((item) => item.id);
  const squadsQ = useQuery({
    queryKey: ["tournament-squad-screening", tournament.id, registrationIds],
    enabled: registrationIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_squad")
        .select("registration_id, screening_status")
        .in("registration_id", registrationIds);
      if (error) throw error;
      return data;
    },
  });
  const updateStatus = useMutation({
    mutationFn: async ({ registrationId, status }: { registrationId: string; status: "approved" | "rejected" }) => {
      const { data, error } = await supabase
        .from("tournament_registrations")
        .update({ status })
        .eq("id", registrationId)
        .eq("status", "pending")
        .select("id")
        .single();
      if (error) throw error;
      return { data, status };
    },
    onSuccess: ({ status }) => {
      toast.success(status === "approved" ? "Pendaftaran disetujui" : "Pendaftaran ditolak");
      void queryClient.invalidateQueries({ queryKey: ["tournament-registrations", tournament.id] });
    },
    onError: () => toast.error("Status pendaftaran gagal diperbarui."),
  });

  const registrations = registrationsQ.data ?? [];
  const squads = squadsQ.data ?? [];
  const squadCounts = new Map<string, number>();
  for (const squad of squads) squadCounts.set(squad.registration_id, (squadCounts.get(squad.registration_id) ?? 0) + 1);
  const pending = registrations.filter((item) => item.status === "pending").length;
  const approved = registrations.filter((item) => item.status === "approved").length;
  const screeningCounts = {
    eligible: squads.filter((item) => item.screening_status === "eligible").length,
    overage: squads.filter((item) => item.screening_status === "overage").length,
    unverified: squads.filter((item) => item.screening_status === "unverified").length,
  };

  return (
    <div>
      <PageHeader eyebrow={`${tournament.start_date} – ${tournament.end_date}`} title={tournament.name}>
        <Link to="/organizer/checkin">
          <Btn variant="signal"><ScanLine className="h-4 w-4" /> Check-in pemain</Btn>
        </Link>
      </PageHeader>
      {tournaments.length > 1 && (
        <Segmented
          className="mb-4 max-w-xl"
          value={tournament.id}
          onChange={setSelectedId}
          options={tournaments.map((item) => ({ value: item.id, label: item.name }))}
        />
      )}
      <Segmented
        className="mb-4 max-w-3xl"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: "registration", label: "Pendaftaran & Skuad" },
          { value: "rules", label: "Regulasi & Denda Kartu" },
          { value: "fines", label: "Monitoring Denda Kartu" },
        ]}
      />
      {activeTab === "registration" && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Tim terdaftar" value={registrations.length} />
            <Stat label="Pemain terscreening" value={squads.length} />
            <Stat label="Menunggu approval" value={pending} />
            <Stat label="Disetujui" value={approved} />
          </div>
          <Panel className="mt-4">
            <SectionTitle eyebrow="Screening skuad" title="Status pemain" />
            {squadsQ.isError && <p className="text-sm text-destructive">Data screening gagal dimuat.</p>}
            <div className="grid grid-cols-3 gap-3">
              <Stat label="Memenuhi syarat" value={screeningCounts.eligible} />
              <Stat label="Lewat umur" value={screeningCounts.overage} />
              <Stat label="Perlu verifikasi" value={screeningCounts.unverified} />
            </div>
          </Panel>
          <Panel className="mt-4 p-0 sm:p-0">
            <div className="p-4 pb-3 sm:p-5">
              <SectionTitle eyebrow="Pendaftaran masuk" title="Tim peserta" />
            </div>
            {registrationsQ.isLoading && <p className="px-5 pb-4 text-sm text-muted-foreground">Memuat pendaftaran…</p>}
            {registrationsQ.isError && <p className="px-5 pb-4 text-sm text-destructive">Pendaftaran gagal dimuat.</p>}
            {!registrationsQ.isLoading && !registrationsQ.isError && !registrations.length && (
              <p className="border-t px-5 py-5 text-sm text-muted-foreground">Belum ada tim yang mendaftar.</p>
            )}
            {!!registrations.length && (
              <ul className="divide-y border-t">
                {registrations.map((registration) => (
                  <li key={registration.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <Pill tone="pitch">{registration.tournament_categories?.code ?? "Kategori"}</Pill>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{registration.clubs?.name ?? "Klub"}</p>
                      <p className="text-xs text-muted-foreground">
                        {squadCounts.get(registration.id) ?? 0} pemain · {new Date(registration.created_at).toLocaleDateString("id-ID")}
                      </p>
                    </div>
                    <Pill tone={registration.status === "approved" ? "success" : registration.status === "rejected" ? "danger" : "warning"}>
                      {registration.status === "approved" ? "Disetujui" : registration.status === "rejected" ? "Ditolak" : "Menunggu"}
                    </Pill>
                    {registration.status === "pending" && (
                      <div className="flex gap-2">
                        <Btn
                          size="sm"
                          disabled={updateStatus.isPending}
                          onClick={() => updateStatus.mutate({ registrationId: registration.id, status: "approved" })}
                        >
                          <CheckCircle2 className="h-4 w-4" /> Setujui
                        </Btn>
                        <Btn
                          size="sm"
                          variant="outline"
                          disabled={updateStatus.isPending}
                          onClick={() => updateStatus.mutate({ registrationId: registration.id, status: "rejected" })}
                        >
                          <XCircle className="h-4 w-4" /> Tolak
                        </Btn>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
      {activeTab === "rules" && <TournamentRulesForm tournamentId={tournament.id} />}
      {activeTab === "fines" && <TournamentFinesManager tournamentId={tournament.id} />}
    </div>
  );
}
