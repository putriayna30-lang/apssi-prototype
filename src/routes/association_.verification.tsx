import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, Segmented, Stat } from "@/components/kit";
import {
  approveClubVerification,
  approveCoachLicense,
  approveRefereeLicense,
  approveTournamentSanction,
  fetchRefereeLicenseQueue,
  fetchTournamentSanctionQueue,
  fetchVerificationQueue,
  rejectClubVerification,
  rejectCoachLicense,
  rejectRefereeLicense,
  rejectTournamentSanction,
  ASSOCIATION_AUDIT_QUERY_KEY,
} from "@/lib/association";
import { supabase } from "@/integrations/supabase/client";
import { RoleGuard } from "@/components/role-guard";
import { getClubDocumentSignedUrl } from "@/lib/ssb-registration";
import {
  buildSanctionInput,
  fetchAssociationSanctions,
  issueSanction,
  revokeDisciplinarySanction,
  type ActiveSanction,
  type SanctionTargetType,
  type SanctionType,
} from "@/lib/discipline";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/association_/verification")({
  head: () => ({
    meta: [
      { title: "Verifikasi & Lisensi · BolaID" },
      {
        name: "description",
        content: "Antrian verifikasi SSB, lisensi pelatih, dan izin kompetisi.",
      },
      { property: "og:title", content: "Verifikasi & Lisensi · BolaID" },
      {
        property: "og:description",
        content: "Antrian verifikasi SSB, lisensi pelatih, dan izin kompetisi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RoleGuard allowedRoles={["association"]}>
      <VerificationPage />
    </RoleGuard>
  ),
});

type Queue = Awaited<ReturnType<typeof fetchVerificationQueue>>;
type TournamentQueue = Awaited<ReturnType<typeof fetchTournamentSanctionQueue>>;
type RefereeQueue = Awaited<ReturnType<typeof fetchRefereeLicenseQueue>>;
type VerificationItem =
  | { kind: "club"; record: Queue["clubs"][number] }
  | { kind: "license"; record: Queue["licenses"][number] }
  | { kind: "tournament"; record: TournamentQueue[number] }
  | { kind: "referee"; record: RefereeQueue[number] };

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

const licenseLabel: Record<string, string> = {
  AFC_PRO: "AFC Pro",
  AFC_A: "AFC A",
  AFC_B: "AFC B",
  AFC_C: "AFC C",
  PSSI_D: "PSSI D",
  GRASSROOTS: "Grassroots",
};

const refereeLicenseLabel: Record<string, string> = {
  C1_NATIONAL: "C1 Nasional",
  C2_PROVINCIAL: "C2 Provinsi",
  C3_DISTRICT: "C3 Askot",
  GRASSROOTS: "Grassroots",
};

function verificationTitle(item: VerificationItem) {
  if (item.kind === "club") return item.record.name;
  if (item.kind === "license") return item.record.coach_name;
  if (item.kind === "tournament") return item.record.name;
  return item.record.referee_name;
}

function VerificationPage() {
  const queryClient = useQueryClient();
  const invalidateQueues = () => {
    void queryClient.invalidateQueries({ queryKey: ["association-verification-queue"] });
    void queryClient.invalidateQueries({ queryKey: ["association-tournament-sanction-queue"] });
    void queryClient.invalidateQueries({ queryKey: ["association-referee-license-queue"] });
    void queryClient.invalidateQueries({ queryKey: ["coach-dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["club-coaches"] });
    void queryClient.invalidateQueries({ queryKey: ASSOCIATION_AUDIT_QUERY_KEY });
  };
  const [kind, setKind] = useState<"all" | "club" | "license" | "tournament" | "referee" | "discipline">("all");
  const [clubStatus, setClubStatus] = useState<"pending" | "verified" | "rejected">("pending");
  const [rejecting, setRejecting] = useState<VerificationItem | null>(null);
  const [reason, setReason] = useState("");
  const [sanctioning, setSanctioning] = useState<TournamentQueue[number] | null>(null);
  const [sanctionNumber, setSanctionNumber] = useState("");
  const [sanctionAuthority, setSanctionAuthority] = useState<"association" | "delegated_organizer">("association");
  const [issueDisciplineOpen, setIssueDisciplineOpen] = useState(false);
  const [disciplineTargetType, setDisciplineTargetType] = useState<SanctionTargetType>("club");
  const [disciplineTargetId, setDisciplineTargetId] = useState("");
  const [disciplineTargetName, setDisciplineTargetName] = useState("");
  const [disciplineViolation, setDisciplineViolation] = useState("indisipliner_lainnya");
  const [disciplineType, setDisciplineType] = useState<SanctionType>("teguran");
  const [disciplineSkNumber, setDisciplineSkNumber] = useState("");
  const [disciplineReason, setDisciplineReason] = useState("");
  const [disciplineEndDate, setDisciplineEndDate] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<ActiveSanction | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const userQ = useQuery({
    queryKey: ["association-verification-user"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return data.user;
    },
  });
  const adminQ = useQuery({
    queryKey: ["association-verification-admin", userQ.data?.id],
    enabled: !!userQ.data,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("has_role", {
        _user_id: userQ.data!.id,
        _role: "admin",
      });
      if (error) throw error;
      return data;
    },
  });
  const queueQ = useQuery({
    queryKey: ["association-verification-queue"],
    enabled: adminQ.data === true,
    queryFn: fetchVerificationQueue,
  });
  const tournamentQueueQ = useQuery({
    queryKey: ["association-tournament-sanction-queue"],
    enabled: adminQ.data === true,
    queryFn: fetchTournamentSanctionQueue,
  });
  const coachProfilesQ = useQuery({
    queryKey: ["association-coach-kta-profiles"],
    enabled: adminQ.data === true,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("coach_apssi_profiles")
        .select("coach_user_id, kta_number, registration_status, chapter:apssi_chapters(code, name, level)");
      if (error) throw error;
      return data ?? [];
    },
  });
  const refereeQueueQ = useQuery({
    queryKey: ["association-referee-license-queue"],
    enabled: adminQ.data === true,
    queryFn: fetchRefereeLicenseQueue,
  });
  const sanctionsQ = useQuery({
    queryKey: ["association-komdis-sanctions"],
    enabled: adminQ.data === true,
    queryFn: fetchAssociationSanctions,
  });
  const clubTargetsQ = useQuery({
    queryKey: ["association-komdis-club-targets"],
    enabled: issueDisciplineOpen,
    queryFn: async () => {
      const { data, error } = await supabase.from("clubs").select("id, name").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const coachTargetsQ = useQuery({
    queryKey: ["association-komdis-coach-targets"],
    enabled: issueDisciplineOpen,
    queryFn: async () => {
      const { data, error } = await supabase.from("coach_apssi_profiles").select("coach_user_id, full_name").order("full_name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const refereeTargetsQ = useQuery({
    queryKey: ["association-komdis-referee-targets"],
    enabled: issueDisciplineOpen,
    queryFn: async () => {
      const { data, error } = await supabase.from("referee_licenses").select("referee_user_id, referee_name, referee_id_code").order("referee_name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const review = useMutation({
    mutationFn: async ({ item, status, reason: rejectionReason }: {
      item: VerificationItem;
      status: "verified" | "rejected";
      reason?: string;
    }) => {
      if (item.kind === "club") {
        return status === "verified"
          ? approveClubVerification(item.record.id)
          : rejectClubVerification(item.record.id, rejectionReason ?? "");
      }
      if (item.kind === "tournament") {
        if (status !== "rejected") throw new Error("Nomor sanction diperlukan untuk menyetujui turnamen.");
        return rejectTournamentSanction(item.record.id, rejectionReason ?? "");
      }
      if (item.kind === "referee") {
        return status === "verified"
          ? approveRefereeLicense(item.record.id)
          : rejectRefereeLicense(item.record.id, rejectionReason ?? "");
      }
      return status === "verified"
        ? approveCoachLicense(item.record.id)
        : rejectCoachLicense(item.record.id, rejectionReason ?? "");
    },
    onSuccess: (_data, variables) => {
      const title = verificationTitle(variables.item);
      toast.success(variables.status === "verified" ? `${title} disetujui` : `${title} ditolak`);
      setRejecting(null);
      setReason("");
      invalidateQueues();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Verifikasi gagal disimpan."),
  });
  const sanction = useMutation({
    mutationFn: ({ tournament, number, authority }: {
      tournament: TournamentQueue[number];
      number: string;
      authority: "association" | "delegated_organizer";
    }) => approveTournamentSanction(tournament.id, number, authority),
    onSuccess: (_data, variables) => {
  toast.success(`${variables.tournament.name} mendapat izin turnamen`);
      setSanctioning(null);
      setSanctionNumber("");
      invalidateQueues();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Izin turnamen gagal disimpan."),
  });

  const issueDiscipline = useMutation({
    mutationFn: () => issueSanction(buildSanctionInput({
      targetType: disciplineTargetType,
      targetId: disciplineTargetId,
      targetName: disciplineTargetName,
      violationCategory: disciplineViolation as any,
      sanctionType: disciplineType,
      skDecisionNumber: disciplineSkNumber,
      reason: disciplineReason,
      endDate: disciplineType === "banned_permanen" ? null : (disciplineEndDate || null),
    }, "association_komdis")),
    onSuccess: () => {
      toast.success("SK sanksi Komdis diterbitkan.");
      setIssueDisciplineOpen(false);
      setDisciplineTargetId("");
      setDisciplineTargetName("");
      setDisciplineSkNumber("");
      setDisciplineReason("");
      setDisciplineEndDate("");
      void queryClient.invalidateQueries({ queryKey: ["association-komdis-sanctions"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Sanksi gagal diterbitkan."),
  });
  const revokeDiscipline = useMutation({
    mutationFn: () => revokeDisciplinarySanction(revokeTarget!.id, revokeReason),
    onSuccess: () => {
      toast.success("Sanksi dicabut.");
      setRevokeTarget(null);
      setRevokeReason("");
      void queryClient.invalidateQueries({ queryKey: ["association-komdis-sanctions"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Sanksi gagal dicabut."),
  });

  const queue = queueQ.data;
  const items: VerificationItem[] = [
    ...(queue?.clubs ?? []).map((record) => ({ kind: "club" as const, record })),
    ...(queue?.licenses ?? []).map((record) => ({ kind: "license" as const, record })),
    ...(tournamentQueueQ.data ?? []).map((record) => ({ kind: "tournament" as const, record })),
    ...(refereeQueueQ.data ?? []).map((record) => ({ kind: "referee" as const, record })),
  ];
  const shown = items.filter((item) => {
    if (kind === "all") return true;
    if (kind === "club" && item.kind === "club") {
      return item.record.legal_status === clubStatus;
    }
    return item.kind === kind;
  });
  const clubCount = queue?.clubs.length ?? 0;
  const licenseCount = queue?.licenses.length ?? 0;
  const tournamentCount = tournamentQueueQ.data?.length ?? 0;
  const refereeCount = refereeQueueQ.data?.length ?? 0;
  const queuesLoading = queueQ.isLoading || tournamentQueueQ.isLoading || refereeQueueQ.isLoading;
  const queuesError = queueQ.isError || tournamentQueueQ.isError || refereeQueueQ.isError;
  const isAdmin = adminQ.data === true;

  return (
    <div>
      <PageHeader eyebrow="Askot PSSI Makassar" title="Verifikasi & Perizinan" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Verifikasi SSB" value={isAdmin ? clubCount : "—"} />
        <Stat label="Lisensi pelatih" value={isAdmin ? licenseCount : "—"} />
        <Stat label="Sanction turnamen" value={isAdmin ? tournamentCount : "—"} />
        <Stat label="Lisensi wasit" value={isAdmin ? refereeCount : "—"} />
      </div>

      {userQ.isLoading || (!!userQ.data && adminQ.isLoading) ? (
        <Panel className="mt-4"><p className="text-sm text-muted-foreground">Memeriksa akses asosiasi…</p></Panel>
      ) : !isAdmin ? (
        <Panel className="mt-4">
          <div className="flex gap-3 text-sm">
            <ShieldAlert className="h-5 w-5 shrink-0 text-warning" />
            <p>
              Hak verifikasi khusus regulator asosiasi. Masuk dengan akun yang memiliki role admin
              asosiasi untuk meninjau pengajuan SSB dan lisensi pelatih.
            </p>
          </div>
        </Panel>
      ) : (
        <>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        {kind === "club" && (
          <Segmented
            className="sm:flex-1"
            value={clubStatus}
            onChange={(value) => setClubStatus(value as "pending" | "verified" | "rejected")}
            options={[
              { value: "pending", label: "Menunggu Review" },
              { value: "verified", label: "Terverifikasi" },
              { value: "rejected", label: "Ditolak" },
            ]}
          />
        )}
        <Segmented
          className="sm:flex-1"
          value={kind}
          onChange={setKind}
          options={[
            { value: "all", label: `Semua (${items.length})` },
            { value: "club", label: `SSB (${clubCount})` },
            { value: "license", label: `Lisensi Pelatih (${licenseCount})` },
            { value: "tournament", label: `Turnamen (${tournamentCount})` },
            { value: "referee", label: `Wasit (${refereeCount})` },
            { value: "discipline", label: "Komisi Disiplin" },
          ]}
        />
      </div>

      {kind === "discipline" ? (
        <Panel className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Komisi Disiplin</p>
              <h2 className="mt-1 text-base font-semibold">Sanksi Asosiasi Aktif</h2>
            </div>
            <Btn onClick={() => setIssueDisciplineOpen(true)}>Terbitkan SK Sanksi Komdis</Btn>
          </div>
          {sanctionsQ.isLoading ? (
            <p className="py-8 text-sm text-muted-foreground">Memuat sanksi aktif…</p>
          ) : sanctionsQ.isError ? (
            <p className="py-8 text-sm text-destructive">Daftar sanksi gagal dimuat.</p>
          ) : (sanctionsQ.data ?? []).filter((sanction) => sanction.issuer_org === "association_komdis" && sanction.status === "active").length === 0 ? (
            <p className="py-8 text-sm text-muted-foreground">Belum ada sanksi aktif dari Komdis Asosiasi.</p>
          ) : (
            <div className="mt-4 divide-y rounded-md border">
              {(sanctionsQ.data ?? []).filter((sanction) => sanction.issuer_org === "association_komdis" && sanction.status === "active").map((sanction) => (
                <article key={sanction.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{sanction.target_name}</h3>
                      <Pill tone="danger">{sanction.sanction_type.replaceAll("_", " ")}</Pill>
                      <Pill tone="neutral">{sanction.target_type === "club" ? "Klub SSB" : sanction.target_type === "coach" ? "Pelatih" : "Wasit"}</Pill>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">SK {sanction.sk_decision_number} · {sanction.violation_category.replaceAll("_", " ")}</p>
                    <p className="mt-2 text-sm">{sanction.reason}</p>
                    <p className="mt-2 text-xs text-muted-foreground">Berlaku {formatDate(sanction.start_date)} s/d {sanction.end_date ? formatDate(sanction.end_date) : "Tidak terbatas"}</p>
                  </div>
                  <Btn size="sm" variant="outline" onClick={() => { setRevokeTarget(sanction); setRevokeReason(""); }}>Cabut Sanksi</Btn>
                </article>
              ))}
            </div>
          )}
        </Panel>
      ) : (
      <Panel className="mt-4 p-0 sm:p-0">
        {queuesLoading ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Memuat antrean verifikasi…</p>
        ) : queuesError ? (
          <p className="p-8 text-center text-sm text-destructive">Antrean gagal dimuat. Coba muat ulang halaman.</p>
        ) : shown.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            {kind === "all" ? "Belum ada pengajuan verifikasi yang perlu ditinjau." : "Tidak ada pengajuan pada kategori ini."}
          </p>
        ) : (
          <ul className="divide-y">
            {shown.map((item) => (
              <li
                key={`${item.kind}-${item.record.id}`}
                className="flex flex-col gap-3 px-4 py-4 sm:px-5"
              >
                <div className="flex flex-wrap items-start gap-3">
                  <Pill tone="pitch">
                    {item.kind === "club" ? "SSB" : item.kind === "license" ? "Pelatih" : item.kind === "tournament" ? "Turnamen" : "Wasit"}
                  </Pill>
                  <div className="min-w-0 flex-1">
                    {item.kind === "club" ? (
                      <>
                        <p className="text-sm font-semibold">{item.record.name}</p>
                        <p className="text-xs text-muted-foreground">{item.record.city || "Kota belum dicantumkan"}</p>
                        <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                          <div><dt className="inline text-muted-foreground">No. registrasi: </dt><dd className="inline">{item.record.registration_number || "Belum dicantumkan"}</dd></div>
                          <div><dt className="inline text-muted-foreground">Diajukan: </dt><dd className="inline">{formatDate(item.record.created_at)}</dd></div>
                        </dl>
                        <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                          <div><dt className="inline text-muted-foreground">Narahubung: </dt><dd className="inline">{item.record.contact_name || "Belum dicantumkan"}</dd></div>
                          <div><dt className="inline text-muted-foreground">WhatsApp: </dt><dd className="inline">{item.record.contact_phone || "Belum dicantumkan"}</dd></div>
                          <div className="sm:col-span-2"><dt className="inline text-muted-foreground">Alamat: </dt><dd className="inline">{item.record.address || "Belum dicantumkan"}</dd></div>
                          <div><dt className="inline text-muted-foreground">Tahun berdiri: </dt><dd className="inline">{item.record.founded_year || "-"}</dd></div>
                          <div><dt className="inline text-muted-foreground">Badan hukum: </dt><dd className="inline">{item.record.legal_entity_type || "Belum dicantumkan"}</dd></div>
                        </dl>
                        <div className="mt-2 flex flex-wrap gap-3">
                          {item.record.contact_phone && (
                            <a href={`https://wa.me/${item.record.contact_phone.replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline">
                              WhatsApp Cepat <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          {item.record.document_url && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const url = await getClubDocumentSignedUrl(item.record.document_url!);
                                  window.open(url, "_blank", "noopener,noreferrer");
                                } catch (error) {
                                  toast.error(error instanceof Error ? error.message : "Dokumen gagal dibuka.");
                                }
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline"
                            >
                              Preview dokumen <ExternalLink className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </>
                    ) : item.kind === "license" ? (
                      <>
                        <p className="text-sm font-semibold">{item.record.coach_name}</p>
                        {( () => {
                          const profile = (coachProfilesQ.data ?? []).find((candidate) => candidate.coach_user_id === (item.record as any).coach_user_id);
                          return profile ? (
                            <p className="mt-1 text-xs text-foreground">
                              KTA APSSI: <b>{profile.kta_number ?? "Belum tersedia"}</b> · {profile.registration_status} · {(profile as any).chapter?.name ?? "Chapter DPC/DPD belum terdata"}
                            </p>
                          ) : null;
                        })()}
                        <p className="text-xs text-muted-foreground">
                          {item.record.clubs?.name ?? "Klub tidak dicantumkan"}
                          {item.record.clubs?.city ? ` · ${item.record.clubs.city}` : ""}
                        </p>
                        <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                          <div><dt className="inline text-muted-foreground">Lisensi: </dt><dd className="inline">{licenseLabel[item.record.license_level] ?? item.record.license_level} · {item.record.license_number}</dd></div>
                          <div><dt className="inline text-muted-foreground">Tahun terbit: </dt><dd className="inline">{item.record.issued_year}</dd></div>
                          <div><dt className="inline text-muted-foreground">Diajukan: </dt><dd className="inline">{formatDate(item.record.created_at)}</dd></div>
                          {item.record.expiry_date && <div><dt className="inline text-muted-foreground">Berlaku sampai: </dt><dd className="inline">{formatDate(item.record.expiry_date)}</dd></div>}
                        </dl>
                      </>
                    ) : item.kind === "tournament" ? (
                      <>
                        <p className="text-sm font-semibold">{item.record.name}</p>
                        <p className="text-xs text-muted-foreground">{item.record.slug}</p>
                        <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                          <div><dt className="inline text-muted-foreground">Pelaksanaan: </dt><dd className="inline">{formatDate(item.record.start_date)} – {formatDate(item.record.end_date)}</dd></div>
                          <div><dt className="inline text-muted-foreground">Status izin: </dt><dd className="inline">{item.record.sanction_status}</dd></div>
                          <div>
                            <dt className="inline text-muted-foreground">Wewenang wasit: </dt>
                            <dd className="inline">
                              {item.record.referee_assignment_authority === "delegated_organizer"
                                ? "Didelegasikan ke Panitia"
                                : "Eksklusif Asosiasi (PSSI)"}
                            </dd>
                          </div>
                          <div className="sm:col-span-2"><dt className="inline text-muted-foreground">Kategori usia: </dt><dd className="inline">{item.record.tournament_categories.length ? item.record.tournament_categories.map((category) => `${category.code} (${category.min_birth_year}–${category.max_birth_year})`).join(", ") : "Belum ditentukan"}</dd></div>
                        </dl>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold">{item.record.referee_name}</p>
                        <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                          <div><dt className="inline text-muted-foreground">ID wasit: </dt><dd className="inline font-mono">{item.record.referee_id_code}</dd></div>
                          <div><dt className="inline text-muted-foreground">Lisensi: </dt><dd className="inline">{refereeLicenseLabel[item.record.license_level] ?? item.record.license_level}</dd></div>
                          <div><dt className="inline text-muted-foreground">Wilayah: </dt><dd className="inline">{item.record.region}</dd></div>
                          <div><dt className="inline text-muted-foreground">Diajukan: </dt><dd className="inline">{formatDate(item.record.created_at)}</dd></div>
                        </dl>
                      </>
                    )}
                  </div>
                  {item.kind === "tournament" && (
                    <Pill tone={item.record.referee_assignment_authority === "delegated_organizer" ? "success" : "neutral"}>
                      {item.record.referee_assignment_authority === "delegated_organizer"
                        ? "Wasit didelegasikan"
                        : "Wasit oleh Asosiasi"}
                    </Pill>
                  )}
                  <Pill tone="warning">{item.kind === "tournament" ? "Menunggu sanction" : "Menunggu"}</Pill>
                </div>
                <div className="flex justify-end gap-2">
                  <Btn size="sm" variant="outline" disabled={review.isPending || sanction.isPending} onClick={() => { setReason(""); setRejecting(item); }}>
                    <X className="h-3.5 w-3.5" /> Tolak
                  </Btn>
                  {item.kind === "tournament" ? (
                    <Btn size="sm" disabled={sanction.isPending || review.isPending} onClick={() => { setSanctioning(item.record); setSanctionNumber(""); setSanctionAuthority("association"); }}>
                      <Check className="h-3.5 w-3.5" /> Beri Izin / Sanction
                    </Btn>
                  ) : (
                    <Btn size="sm" disabled={review.isPending || sanction.isPending} onClick={() => review.mutate({ item, status: "verified" })}>
                      <Check className="h-3.5 w-3.5" /> Setujui
                    </Btn>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      )}
        </>
      )}

      <Dialog open={issueDisciplineOpen} onOpenChange={setIssueDisciplineOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Terbitkan SK Sanksi Komdis</DialogTitle>
            <DialogDescription>Putusan akan dicatat atas nama Komisi Disiplin Asosiasi.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => event.preventDefault()} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Tipe Target
              <select value={disciplineTargetType} onChange={(event) => {
                setDisciplineTargetType(event.target.value as SanctionTargetType);
                setDisciplineTargetId("");
                setDisciplineTargetName("");
              }} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm">
                <option value="club">Klub SSB</option>
                <option value="coach">Pelatih</option>
                <option value="referee">Wasit</option>
              </select>
            </label>
            <label className="text-sm font-semibold">Target
              <select value={disciplineTargetId} onChange={(event) => {
                const id = event.target.value;
                setDisciplineTargetId(id);
                const target = disciplineTargetType === "club"
                  ? (clubTargetsQ.data ?? []).find((item) => item.id === id)
                  : disciplineTargetType === "coach"
                    ? (coachTargetsQ.data ?? []).find((item) => item.coach_user_id === id)
                    : (refereeTargetsQ.data ?? []).find((item) => item.referee_user_id === id);
                setDisciplineTargetName(disciplineTargetType === "club"
                  ? (target as any)?.name ?? ""
                  : disciplineTargetType === "coach"
                    ? (target as any)?.full_name ?? ""
                    : (target as any)?.referee_name ?? "");
              }} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm">
                <option value="">Pilih target</option>
                {disciplineTargetType === "club" && (clubTargetsQ.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                {disciplineTargetType === "coach" && (coachTargetsQ.data ?? []).map((item) => <option key={item.coach_user_id} value={item.coach_user_id}>{item.full_name}</option>)}
                {disciplineTargetType === "referee" && (refereeTargetsQ.data ?? []).map((item) => <option key={item.referee_user_id} value={item.referee_user_id}>{item.referee_name} · {item.referee_id_code}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold">Kategori pelanggaran
              <select value={disciplineViolation} onChange={(event) => setDisciplineViolation(event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm">
                <option value="pencurian_umur">Pencurian umur</option>
                <option value="pemalsuan_dokumen">Pemalsuan dokumen</option>
                <option value="pelanggaran_lisensi">Pelanggaran lisensi</option>
                <option value="kekerasan_etika">Kekerasan etika</option>
                <option value="manipulasi_pertandingan">Manipulasi pertandingan</option>
                <option value="pemain_ilegal">Pemain ilegal</option>
                <option value="indisipliner_lainnya">Indisipliner lainnya</option>
              </select>
            </label>
            <label className="text-sm font-semibold">Jenis sanksi
              <select value={disciplineType} onChange={(event) => {
                setDisciplineType(event.target.value as SanctionType);
                if (event.target.value === "banned_permanen") setDisciplineEndDate("");
              }} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm">
                <option value="teguran">Teguran</option>
                <option value="denda">Denda</option>
                <option value="skorsing_sementara">Skorsing sementara</option>
                <option value="banned_permanen">Banned permanen</option>
              </select>
            </label>
            <label className="text-sm font-semibold">Nomor SK Keputusan Komdis
              <input value={disciplineSkNumber} onChange={(event) => setDisciplineSkNumber(event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" />
            </label>
            <label className="text-sm font-semibold">Tanggal berakhir sanksi
              <input type="date" disabled={disciplineType === "banned_permanen"} value={disciplineEndDate} onChange={(event) => setDisciplineEndDate(event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm disabled:opacity-50" />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">Alasan pertimbangan
              <textarea rows={4} value={disciplineReason} onChange={(event) => setDisciplineReason(event.target.value)} className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
          </form>
          <DialogFooter>
            <Btn variant="outline" onClick={() => setIssueDisciplineOpen(false)}>Batal</Btn>
            <Btn disabled={issueDiscipline.isPending || !disciplineTargetId || !disciplineSkNumber.trim() || !disciplineReason.trim()} onClick={() => issueDiscipline.mutate()}>
              {issueDiscipline.isPending ? "Menerbitkan…" : "Terbitkan SK Sanksi"}
            </Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!revokeTarget} onOpenChange={(open) => { if (!open) { setRevokeTarget(null); setRevokeReason(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Cabut Sanksi</DialogTitle><DialogDescription>{revokeTarget?.target_name} · SK {revokeTarget?.sk_decision_number}</DialogDescription></DialogHeader>
          <label className="block text-sm font-semibold">Alasan pencabutan resmi
            <textarea rows={4} value={revokeReason} onChange={(event) => setRevokeReason(event.target.value)} className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <DialogFooter>
            <Btn variant="outline" onClick={() => { setRevokeTarget(null); setRevokeReason(""); }}>Batal</Btn>
            <Btn disabled={!revokeReason.trim() || revokeDiscipline.isPending} onClick={() => revokeDiscipline.mutate()}>{revokeDiscipline.isPending ? "Mencabut…" : "Cabut Sanksi"}</Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejecting} onOpenChange={(open) => { if (!open) setRejecting(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tolak pengajuan</DialogTitle>
            <DialogDescription>Berikan alasan yang akan dicatat pada pengajuan ini.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => {
            event.preventDefault();
            if (!rejecting || !reason.trim()) return;
            review.mutate({ item: rejecting, status: "rejected", reason: reason.trim() });
          }}>
            <label className="block text-sm font-medium" htmlFor="rejection-reason">Alasan penolakan</label>
            <textarea
              id="rejection-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
              rows={4}
              maxLength={1000}
              className="mt-2 w-full resize-y rounded-md border bg-background px-3 py-2 text-sm"
            />
            <DialogFooter className="mt-4">
              <Btn type="button" variant="outline" onClick={() => setRejecting(null)}>Batal</Btn>
              <Btn type="submit" disabled={!reason.trim() || review.isPending}>Kirim penolakan</Btn>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!sanctioning} onOpenChange={(open) => { if (!open) setSanctioning(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Beri izin turnamen</DialogTitle>
            <DialogDescription>
              {sanctioning ? `Masukkan nomor SK perizinan untuk ${sanctioning.name}.` : "Masukkan nomor SK perizinan turnamen."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => {
            event.preventDefault();
            if (!sanctioning || !sanctionNumber.trim()) return;
            sanction.mutate({
              tournament: sanctioning,
              number: sanctionNumber.trim(),
              authority: sanctionAuthority,
            });
          }}>
            <label className="block text-sm font-medium" htmlFor="sanction-number">Nomor SK perizinan</label>
            <input
              id="sanction-number"
              value={sanctionNumber}
              onChange={(event) => setSanctionNumber(event.target.value)}
              placeholder="REK-PSSI-MKS/2026/XI/088"
              required
              maxLength={120}
              className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
            <fieldset className="mt-5 space-y-3">
              <legend className="text-sm font-semibold">Wewenang penugasan wasit</legend>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
                <input
                  type="radio"
                  name="referee-assignment-authority"
                  value="association"
                  checked={sanctionAuthority === "association"}
                  onChange={() => setSanctionAuthority("association")}
                  className="mt-1 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium">Wewenang Penuh Komite Wasit Asosiasi (PSSI)</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">Panitia tidak dapat mengubah penugasan wasit.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
                <input
                  type="radio"
                  name="referee-assignment-authority"
                  value="delegated_organizer"
                  checked={sanctionAuthority === "delegated_organizer"}
                  onChange={() => setSanctionAuthority("delegated_organizer")}
                  className="mt-1 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium">Delegasikan ke Panitia Pelaksana (Organizer)</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">Panitia dapat menugaskan wasit berlisensi aktif.</span>
                </span>
              </label>
            </fieldset>
            <DialogFooter className="mt-4">
              <Btn type="button" variant="outline" onClick={() => setSanctioning(null)}>Batal</Btn>
              <Btn type="submit" disabled={!sanctionNumber.trim() || sanction.isPending || review.isPending}>Terbitkan izin</Btn>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
