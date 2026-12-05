import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Building2, MapPinned, Network, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Btn, Panel, Pill, SectionTitle, Stat } from "@/components/kit";
import { ApssiKtaCard } from "@/components/apssi-kta-card";
import { CoachApssiKta } from "@/components/coach-apssi-kta";
import { toApssiKta } from "@/lib/apssi-kta";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { dispatchNotification } from "@/lib/notifications.service";
import {
  fetchApssiChapters,
  fetchCoachApssiProfiles,
  fetchChapterOfficials,
  fetchCurrentOfficerContext,
  fetchPendingKtaApplications,
  reviewCoachKtaTiered,
  filterApssiChapters,
  filterCoachApssiProfiles,
  southSulawesiApssiChapters,
  type ApssiOfficial,
  type ApssiOfficerContext,
  type CoachApssiProfile,
} from "@/lib/apssi";
import { getApssiChapterScope, getApssiKtaReviewActions, type KtaReviewAction } from "@/lib/apssi-governance";
import {
  buildSanctionInput,
  fetchActiveSanctions,
  issueSanction,
  revokeSanction,
  type ActiveSanction,
  type SanctionInput,
  type SanctionTargetType,
  type SanctionType,
} from "@/lib/discipline";

type PortalTab = "chapters" | "coaches" | "kta" | "discipline" | "officials";

export const Route = createFileRoute("/apssi")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => {
    const section = search["section"];
    const validSections = ["chapters", "kta", "coaches", "discipline", "officials"];
    return {
      section: typeof section === "string" && validSections.includes(section)
        ? section as PortalTab
        : "chapters" as PortalTab,
    };
  },
  head: () => ({
    meta: [
      { title: "APSSI Sulawesi Selatan · BolaID" },
      {
        name: "description",
        content:
          "Struktur wilayah, direktori pelatih, KTA, dan Komisi Disiplin APSSI Sulawesi Selatan.",
      },
      { property: "og:title", content: "APSSI Sulawesi Selatan · BolaID" },
      {
        property: "og:description",
        content:
          "Struktur APSSI Provinsi dan Kab/Kota, KTA digital pelatih, dan Komisi Disiplin Sulawesi Selatan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ApssiPortal,
});

type SanctionFormValues = Omit<SanctionInput, "issuerOrg">;

const licenseOptions = [
  ["AFC_PRO", "AFC Pro"],
  ["AFC_A", "AFC A"],
  ["AFC_B", "AFC B"],
  ["AFC_C", "AFC C"],
  ["PSSI_D", "PSSI D"],
] as const;

const violationOptions: Array<{ value: SanctionInput["violationCategory"]; label: string }> = [
  { value: "pencurian_umur", label: "Pencurian umur" },
  { value: "kekerasan_etika", label: "Kekerasan / etika" },
  { value: "pemalsuan_dokumen", label: "Pemalsuan dokumen" },
  { value: "pelanggaran_lisensi", label: "Pelanggaran lisensi" },
  { value: "manipulasi_pertandingan", label: "Manipulasi pertandingan" },
  { value: "pemain_ilegal", label: "Pemain ilegal" },
  { value: "indisipliner_lainnya", label: "Indisipliner lainnya" },
];

const sanctionOptions: Array<{ value: SanctionType; label: string }> = [
  { value: "teguran", label: "Peringatan" },
  { value: "denda", label: "Denda" },
  { value: "skorsing_sementara", label: "Skorsing" },
  { value: "banned_permanen", label: "Banned" },
];

const fieldClass =
  "mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";
const labelClass = "block text-xs font-semibold text-muted-foreground";

function ApssiPortal() {
  const navigate = useNavigate();
  const { section: tab } = Route.useSearch();
  const [selectedChapterId, setSelectedChapterId] = useState("");
  const selectTab = (section: PortalTab) => {
    void navigate({ to: "/apssi", search: { section } });
  };
  const userQ = useQuery({
    queryKey: ["apssi-current-user"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return data.user;
    },
  });
  const adminQ = useQuery({
    queryKey: ["apssi-admin", userQ.data?.id],
    enabled: !!userQ.data,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("has_role", {
        _user_id: userQ.data?.id ?? "",
        _role: "admin",
      });
      if (error) throw error;
      return data;
    },
  });
  const admin = adminQ.data === true;
  const officerQ = useQuery({
    queryKey: ["apssi-current-officer-context", userQ.data?.id],
    queryFn: fetchCurrentOfficerContext,
    enabled: !!userQ.data,
  });
  const context = officerQ.data ?? null;
  const authorized = admin || (!!context && !context.is_admin && !!context.chapter_id);
  const chaptersQ = useQuery({ queryKey: ["apssi-chapters"], queryFn: () => fetchApssiChapters() });
  const profilesQ = useQuery({
    queryKey: ["apssi-coach-profiles", context?.chapter_id, selectedChapterId],
    queryFn: fetchCoachApssiProfiles,
    enabled: authorized,
  });
  const sanctionsQ = useQuery({
    queryKey: ["apssi-active-sanctions"],
    queryFn: () => fetchActiveSanctions(),
  });
  const chapters: ReadonlyArray<{ id?: string; code: string; name: string; level: string; parent_id?: string | null; city_regency?: string }> = chaptersQ.data?.length ? chaptersQ.data : southSulawesiApssiChapters;
  const chapterNodes = chapters.flatMap((chapter) => chapter.id
    ? [{ id: chapter.id, parent_id: chapter.parent_id ?? null }]
    : []);
  const chapterScope = getApssiChapterScope(chapterNodes, context);
  const chapterScopeSet = new Set(chapterScope);
  const scopedChapters = chapters.filter((chapter) => chapter.id && chapterScopeSet.has(chapter.id));
  const lockedChapterId = context?.chapter_level === "kab_kota" ? context.chapter_id : null;
  const activeChapterFilter = lockedChapterId ?? selectedChapterId;
  const activeFilterChapter = chapters.find((chapter) => chapter.id === activeChapterFilter);
  const activeChapterScope = activeChapterFilter
    ? getApssiChapterScope(chapterNodes, {
        chapter_id: activeChapterFilter,
        chapter_level: activeFilterChapter?.level ?? null,
        is_admin: false,
      })
    : chapterScope;
  const activeChapterScopeSet = new Set(activeChapterScope);
  const districts = filterApssiChapters(scopedChapters, "kab_kota");
  const province = scopedChapters.find((chapter) => chapter.level === "provinsi");
  const profiles = (profilesQ.data ?? []).filter((profile) =>
    activeChapterScopeSet.has(profile.chapter_id),
  );
  const officialsTargetChapterId = activeChapterFilter || context?.chapter_id || province?.id || "";
  const officialsQ = useQuery({
    queryKey: ["apssi-chapter-officials", officialsTargetChapterId],
    queryFn: () => fetchChapterOfficials(officialsTargetChapterId),
    enabled: tab === "officials" && authorized && Boolean(officialsTargetChapterId),
  });
  const countsByChapter = new Map<string, number>();
  const registeredProfiles = profiles.filter(
    (profile) => profile.registration_status === "registered",
  );
  registeredProfiles.forEach((profile) => {
    countsByChapter.set(profile.chapter_id, (countsByChapter.get(profile.chapter_id) ?? 0) + 1);
  });

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="border-b pb-5">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Portal organisasi · Sulawesi Selatan
        </p>
        <h1 className="mt-2 max-w-4xl font-display text-2xl font-extrabold leading-tight text-foreground sm:text-3xl">
          APSSI Sulawesi Selatan - Asosiasi Pelatih Sepakbola Seluruh Indonesia
        </h1>
        {context?.is_admin ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-3">
            <div><Pill tone="signal">Super Admin APSSI</Pill><p className="mt-1 text-sm">Akses lintas wilayah</p></div>
            <label className="text-xs font-semibold text-muted-foreground">Pilih wilayah
              <select className={`${fieldClass} min-w-64`} value={selectedChapterId} onChange={(event) => setSelectedChapterId(event.target.value)}>
                <option value="">Semua wilayah</option>
                {chapters.map((chapter) => chapter.id && <option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}
              </select>
            </label>
          </div>
        ) : context?.chapter_id ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-3">
            <div>
              <Pill tone="signal">{context.chapter_level === "provinsi" || context.chapter_level === "pusat" ? "Pengurus DPD / DPP" : "Pengurus Wilayah"}</Pill>
              <p className="mt-1 text-sm font-semibold">
                Anda bertindak sebagai {context.position?.replaceAll("_", " ")} — {context.chapter_name}
              </p>
              <p className="text-xs text-muted-foreground">SK {context.sk_number}</p>
            </div>
            {context.chapter_level === "provinsi" || context.chapter_level === "pusat" ? (
              <label className="text-xs font-semibold text-muted-foreground">Filter wilayah
                <select className={`${fieldClass} min-w-64`} value={selectedChapterId} onChange={(event) => setSelectedChapterId(event.target.value)}>
                  <option value="">Semua wilayah dalam yurisdiksi</option>
                  {scopedChapters.map((chapter) => chapter.id && <option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}
                </select>
              </label>
            ) : (
              <Pill tone="warning">Data terkunci · {context.chapter_name}</Pill>
            )}
          </div>
        ) : null}
        <div
          className="mt-5 flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Bagian portal APSSI"
        >
          {(
            [
              ["chapters", "Beranda Organisasi"],
              ["kta", "Verifikasi Wilayah"],
              ["coaches", "Direktori Pelatih"],
              ["discipline", "Komdis Wilayah"],
              ["officials", "Susunan Pengurus Wilayah"],
            ] as const
          ).map(([id, label]) => (
            <Btn
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => selectTab(id)}
              className={`shrink-0 border-b-2 px-3 py-2 text-sm font-semibold transition-colors ${
                tab === id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </Btn>
          ))}
        </div>
      </header>

      {(officerQ.isLoading || adminQ.isLoading) ? (
        <p className="py-8 text-sm text-muted-foreground">Memeriksa yurisdiksi…</p>
      ) : !authorized ? (
        <Panel className="mt-5 py-8 text-center">
          <ShieldAlert className="mx-auto mb-2 h-5 w-5" />
          Akses portal memerlukan peran admin atau pengurus APSSI aktif.
        </Panel>
      ) : null}

      {authorized && tab === "chapters" && (
        <section className="pt-5" role="tabpanel" aria-label="Struktur Wilayah">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Wilayah" value={districts.length} sub="Kabupaten dan kota" />
            <Stat
              label="Pelatih terdaftar"
              value={registeredProfiles.length}
              sub="Status keanggotaan aktif"
            />
            <Stat
              label="Bab wilayah"
              value={districts.length}
              sub="Dalam yurisdiksi aktif"
            />
          </div>
          <Panel className="mt-4 border-primary/25 bg-primary/5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <MapPinned className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-mono text-xs font-semibold text-primary">
                    {province?.code ?? "APSSI-PROV-73"}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold">
                    APSSI Provinsi Sulawesi Selatan
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Kepengurusan provinsi · Sulawesi Selatan
                  </p>
                </div>
              </div>
              <Pill tone="signal">Induk wilayah</Pill>
            </div>
          </Panel>
          <SectionTitle title="APSSI Kabupaten & Kota" eyebrow={`${districts.length} wilayah`} />
          {chaptersQ.isError && (
            <p className="mb-3 text-sm text-warning">
              Data wilayah memakai daftar resmi lokal sementara.
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {districts.map((chapter) => (
              <article
                key={chapter.code}
                className="flex min-w-0 items-center gap-3 rounded-lg border bg-card px-3 py-3"
              >
                <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {chapter.name.replace(/^APSSI /, "")}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">{chapter.code}</p>
                </div>
                <span className="shrink-0 text-right">
                  <span className="block font-display text-lg font-bold tabular">
                    {chapter.id ? countsByChapter.get(chapter.id) ?? 0 : 0}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">pelatih</span>
                </span>
              </article>
            ))}
          </div>
        </section>
      )}

      {authorized && tab === "coaches" && (
        <CoachDirectory
          admin={authorized}
          profiles={profiles}
          chapters={scopedChapters}
          sanctions={sanctionsQ.data ?? []}
          loading={profilesQ.isLoading || chaptersQ.isLoading}
          failed={profilesQ.isError}
        />
      )}

      {authorized && tab === "kta" && (
        <KtaVerificationPanel
          admin={admin}
          context={context}
          chapters={scopedChapters}
          chapterScopeIds={activeChapterScope}
        />
      )}

      {authorized && tab === "discipline" && (
        <DisciplinePanel
          admin={admin}
          sanctions={sanctionsQ.data ?? []}
          loading={sanctionsQ.isLoading}
          failed={sanctionsQ.isError}
          profiles={profiles}
        />
      )}

      {authorized && tab === "officials" && (
        <OfficialsPanel
          officials={officialsQ.data ?? []}
          loading={officialsQ.isLoading}
          failed={officialsQ.isError}
          chapterName={chapters.find((chapter) => chapter.id === officialsTargetChapterId)?.name ?? "Pilih wilayah"}
        />
      )}
    </main>
  );
}

function KtaVerificationPanel({
  admin,
  context,
  chapters,
  chapterScopeIds,
}: {
  admin: boolean;
  context: ApssiOfficerContext | null;
  chapters: ReadonlyArray<{ id?: string; code: string; name: string; level: string }>;
  chapterScopeIds: string[];
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"pending" | "verified_dpc" | "registered" | "rejected">("pending");
  const [selected, setSelected] = useState<CoachApssiProfile | null>(null);
  const [action, setAction] = useState<KtaReviewAction | null>(null);
  const [notes, setNotes] = useState("");
  const applicationsQ = useQuery({
    queryKey: ["apssi-kta-applications", context?.chapter_id, chapterScopeIds],
    queryFn: fetchPendingKtaApplications,
    enabled: admin || Boolean(context?.chapter_id),
  });
  const visibleStatuses = ["pending", "verified_dpc", "registered", "rejected"] as const;

  const review = useMutation({
    mutationFn: () => {
      if (!selected || !action) throw new Error("Tindakan belum dipilih.");
      return reviewCoachKtaTiered(selected.id, action.stage, action.decision, notes || undefined);
    },
    onSuccess: async () => {
      const approved = action?.decision === "approve";
      const recommended = action?.decision === "recommend";
      toast.success(approved ? "KTA disahkan dan nomor nasional diterbitkan." : recommended ? "Berkas terverifikasi DPC dan diteruskan ke DPD." : "Pengajuan KTA ditolak.");
      if (selected && action) {
        void dispatchNotification({
          recipientUserId: selected.coach_user_id,
          type: "NOTIF_KTA_STATUS_CHANGED",
          title: approved ? "KTA APSSI diterbitkan" : recommended ? "Berkas KTA lolos verifikasi DPC" : "Pengajuan KTA APSSI ditolak",
          message: approved
            ? "KTA APSSI Anda telah disahkan DPD dan diterbitkan."
            : recommended
              ? "Berkas KTA Anda telah diverifikasi DPC dan diteruskan untuk pengesahan DPD."
              : `Pengajuan KTA APSSI ditolak. ${notes.trim() || "Silakan periksa persyaratan dan ajukan kembali."}`,
          actionUrl: "/coach",
          metadata: { source_id: selected.id },
        }).catch(() => toast.error("Status KTA tersimpan, tetapi notifikasi belum berhasil dicatat."));
      }
      setSelected(null);
      setAction(null);
      setNotes("");
      await queryClient.invalidateQueries({ queryKey: ["apssi-coach-profiles"] });
      await queryClient.invalidateQueries({ queryKey: ["apssi-kta-applications"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const visible = (applicationsQ.data ?? []).filter((profile) =>
    (status === "pending"
      ? ["pending", "pending_dpc"].includes(profile.registration_status)
      : profile.registration_status === status) && chapterScopeIds.includes(profile.chapter_id),
  );

  return (
    <section className="pt-5" role="tabpanel" aria-label="Verifikasi KTA">
      <SectionTitle title="Antrean Verifikasi KTA" eyebrow="Pengajuan pelatih" />
      {admin || context?.chapter_id ? (
        <>
          <div className="mb-4 flex gap-2" role="tablist" aria-label="Filter status pengajuan">
            {visibleStatuses.map((value) => (
              <Btn key={value} type="button" role="tab" aria-selected={status === value} variant="outline" size="sm" onClick={() => setStatus(value)} className={status === value ? "border-primary text-primary" : ""}>
                {value === "pending" ? "Menunggu DPC" : value === "verified_dpc" ? "Menunggu DPD" : value === "registered" ? "Terdaftar / Aktif" : "Ditolak"}
              </Btn>
            ))}
          </div>
          {applicationsQ.isLoading ? (
            <p className="py-8 text-sm text-muted-foreground">Memuat antrean…</p>
          ) : applicationsQ.isError ? (
            <p className="py-8 text-sm text-destructive">Antrean tidak dapat dimuat.</p>
          ) : visible.length === 0 ? (
            <Panel className="py-8 text-center text-sm text-muted-foreground">Tidak ada pengajuan pada status ini.</Panel>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {visible.map((profile) => {
                const chapter = chapters.find((item) => item.id === profile.chapter_id);
                return (
                  <article key={profile.id} className="rounded-lg border border-border bg-card p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-bold">{profile.full_name}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{chapter?.name ?? "Wilayah belum tercatat"}</p>
                      </div>
                      <Pill tone={profile.registration_status === "registered" ? "success" : profile.registration_status === "rejected" ? "danger" : profile.registration_status === "verified_dpc" ? "signal" : "warning"}>
                        {profile.registration_status === "verified_dpc"
                          ? "Diverifikasi DPC · Menunggu Pengesahan DPD Provinsi"
                          : ["pending", "pending_dpc"].includes(profile.registration_status)
                            ? "Menunggu Verifikasi Administrasi DPC Kab/Kota"
                            : profile.registration_status === "registered" ? "Terdaftar / Aktif" : "Ditolak"}
                      </Pill>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div><dt className="text-xs text-muted-foreground">Lisensi</dt><dd className="mt-1 font-semibold">{profile.license_level?.replaceAll("_", " ") ?? "Belum tercatat"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Nomor lisensi</dt><dd className="mt-1 font-semibold">{profile.license_number || "Belum dicantumkan"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Tahun terbit</dt><dd className="mt-1 font-semibold">{profile.license_year ?? "-"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Tanggal pengajuan</dt><dd className="mt-1 font-semibold">{profile.created_at ? new Date(profile.created_at).toLocaleDateString("id-ID") : "-"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">NIK</dt><dd className="mt-1 font-semibold">{profile.nik || "Belum diisi"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Tempat / tanggal lahir</dt><dd className="mt-1 font-semibold">{[profile.birth_place, profile.birth_date ? new Date(`${profile.birth_date}T00:00:00`).toLocaleDateString("id-ID") : null].filter(Boolean).join(", ") || "Belum diisi"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Jenis kelamin</dt><dd className="mt-1 font-semibold">{profile.gender === "male" ? "Laki-laki" : profile.gender === "female" ? "Perempuan" : "Belum diisi"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">WhatsApp</dt><dd className="mt-1 font-semibold">{profile.phone_contact || "Belum diisi"}</dd></div>
                    </dl>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <CoachDocumentPreview path={profile.photo_url} label="Pas foto" image />
                      <CoachDocumentPreview path={profile.id_card_url} label="Identitas" />
                      <CoachDocumentPreview path={profile.license_doc_url} label="Sertifikat lisensi" image />
                    </div>
                    {profile.dpc_notes && <p className="mt-3 text-xs text-muted-foreground">Catatan DPC: {profile.dpc_notes}</p>}
                    {getApssiKtaReviewActions(profile.registration_status, admin ? { chapter_id: null, chapter_level: "pusat", is_admin: true } : context).length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {getApssiKtaReviewActions(profile.registration_status, admin ? { chapter_id: null, chapter_level: "pusat", is_admin: true } : context).map((nextAction) => (
                          <Btn
                            key={`${nextAction.stage}:${nextAction.decision}`}
                            size="sm"
                            variant={nextAction.decision === "reject" ? "outline" : "primary"}
                            onClick={() => { setSelected(profile); setAction(nextAction); setNotes(""); }}
                          >
                            {nextAction.decision === "recommend" ? "Verifikasi DPC & Teruskan ke DPD" : nextAction.stage === "dpd" && nextAction.decision === "approve" ? "Sahkan & Terbitkan KTA" : nextAction.stage === "dpd" ? "Tolak / Kembalikan" : "Tolak"}
                          </Btn>
                        ))}
                      </div>
                    )}
                    {profile.registration_status === "rejected" && profile.rejection_reason && (
                      <p className="mt-3 text-sm text-destructive">Alasan: {profile.rejection_reason}</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <Panel className="py-8 text-center"><ShieldAlert className="mx-auto mb-2 h-5 w-5" /> Antrean hanya tersedia untuk pengurus APSSI aktif.</Panel>
      )}

      <Dialog open={selected !== null && action !== null} onOpenChange={(open) => { if (!open) { setSelected(null); setAction(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{action?.decision === "approve" ? "Sahkan dan terbitkan KTA?" : action?.decision === "recommend" ? "Rekomendasikan ke DPD?" : "Tolak pengajuan KTA?"}</DialogTitle>
            <DialogDescription>{selected?.full_name}</DialogDescription>
          </DialogHeader>
          {action && (
            <label className="mt-4 block text-sm font-medium">{action.decision === "reject" ? "Catatan / alasan penolakan" : "Catatan pemeriksaan (opsional)"}
              <textarea className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Catatan pemeriksaan berkas" />
            </label>
          )}
          <DialogFooter className="mt-5">
            <Btn variant="outline" onClick={() => { setSelected(null); setAction(null); }}>Batal</Btn>
            <Btn variant={action?.decision === "reject" ? "outline" : "primary"} disabled={review.isPending || (action?.decision === "reject" && !notes.trim())} onClick={() => review.mutate()}>
              {review.isPending ? "Memproses…" : action?.decision === "approve" ? "Sahkan & Terbitkan KTA" : action?.decision === "recommend" ? "Rekomendasikan" : "Tolak Pengajuan"}
            </Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function CoachDocumentPreview({
  path,
  label,
  image = false,
}: {
  path: string | null | undefined;
  label: string;
  image?: boolean;
}) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setSignedUrl(null);
    if (!path) return () => { active = false; };

    void supabase.storage.from("coach-documents").createSignedUrl(path, 300).then(({ data, error }) => {
      if (active && !error) setSignedUrl(data.signedUrl);
    });
    return () => { active = false; };
  }, [path]);

  const imagePath = Boolean(path && /\.(jpe?g|png|webp)$/i.test(path));

  return (
    <div className="min-w-0 rounded-md border border-border p-2">
      <p className="mb-2 text-xs font-medium text-muted-foreground">{label}</p>
      {signedUrl ? (
        <a href={signedUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary underline underline-offset-4">
          {image && imagePath ? <img src={signedUrl} alt={`Pratinjau ${label.toLowerCase()}`} className="h-28 w-full rounded object-cover" /> : `Buka ${label.toLowerCase()}`}
        </a>
      ) : (
        <span className="text-xs text-muted-foreground">{path ? "Memuat dokumen…" : "Tidak diunggah"}</span>
      )}
    </div>
  );
}

function OfficialsPanel({
  officials,
  loading,
  failed,
  chapterName,
}: {
  officials: ApssiOfficial[];
  loading: boolean;
  failed: boolean;
  chapterName: string;
}) {
  return (
    <section className="pt-5" role="tabpanel" aria-label="Susunan Pengurus Wilayah">
      <SectionTitle title="Susunan Pengurus Wilayah" eyebrow={chapterName} />
      {loading ? (
        <p className="py-8 text-sm text-muted-foreground">Memuat susunan pengurus…</p>
      ) : failed ? (
        <Panel className="py-8 text-sm text-destructive">Data pengurus tidak dapat dimuat.</Panel>
      ) : officials.length === 0 ? (
        <Panel className="py-8 text-center text-sm text-muted-foreground">Belum ada data pengurus untuk wilayah ini.</Panel>
      ) : (
        <div className="divide-y rounded-md border bg-card">
          {officials.map((official) => (
            <article key={official.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted">
                <Network className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">{official.official_name ?? "Nama tidak tersedia"}</h3>
                <p className="text-xs capitalize text-muted-foreground">{official.position.replaceAll("_", " ")}</p>
                <p className="text-xs text-muted-foreground">
                  SK {official.sk_number} · {new Date(`${official.tenure_start}T00:00:00`).getFullYear()}–{new Date(`${official.tenure_end}T00:00:00`).getFullYear()}
                </p>
              </div>
              <Pill tone={official.status === "active" ? "success" : "warning"}>
                {official.status === "active" ? "Aktif" : "Demisioner"}
              </Pill>
              {official.sk_document_url && (
                <a href={official.sk_document_url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary underline underline-offset-4">
                  Lihat SK
                </a>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function CoachDirectory({
  admin,
  profiles,
  chapters,
  sanctions,
  loading,
  failed,
}: {
  admin: boolean;
  profiles: CoachApssiProfile[];
  chapters: ReadonlyArray<{ id?: string; code: string; name: string; level: string }>;
  sanctions: ActiveSanction[];
  loading: boolean;
  failed: boolean;
}) {
  const [chapterId, setChapterId] = useState("");
  const [licenseLevel, setLicenseLevel] = useState("");
  const [query, setQuery] = useState("");
  const [selectedKta, setSelectedKta] = useState<CoachApssiProfile | null>(null);
  const shown = filterCoachApssiProfiles(profiles, { chapterId, licenseLevel, query });
  const sanctionedIds = new Set(
    sanctions
      .filter((sanction) => sanction.target_type === "coach")
      .map((sanction) => sanction.target_id),
  );

  return (
    <section className="pt-5" role="tabpanel" aria-label="Direktori Pelatih & KTA">
      <SectionTitle title="Direktori Pelatih & KTA" eyebrow="Keanggotaan APSSI" />
      <CoachApssiKta />
      {!admin ? (
        <AdminNotice />
      ) : (
        <>
          <div className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-[1fr_1fr_1.4fr]">
            <label className={labelClass}>
              APSSI Kab/Kota
              <select
                aria-label="Filter APSSI Kab/Kota"
                className={fieldClass}
                value={chapterId}
                onChange={(event) => setChapterId(event.target.value)}
              >
                <option value="">Semua wilayah</option>
                {chapters
                  .filter((chapter) => chapter.level === "kab_kota")
                  .map((chapter) => (
                    <option key={chapter.id ?? chapter.code} value={chapter.id ?? chapter.code}>
                      {chapter.name.replace(/^APSSI /, "")}
                    </option>
                  ))}
              </select>
            </label>
            <label className={labelClass}>
              Lisensi
              <select
                aria-label="Filter lisensi"
                className={fieldClass}
                value={licenseLevel}
                onChange={(event) => setLicenseLevel(event.target.value)}
              >
                <option value="">Semua lisensi</option>
                {licenseOptions.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Cari nama atau nomor KTA
              <span className="relative mt-1 block">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <input
                  className={`${fieldClass} mt-0 pl-9`}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Nama pelatih / nomor KTA"
                />
              </span>
            </label>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Menampilkan {shown.length} dari {profiles.length} profil
          </p>
          {loading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Memuat direktori pelatih…
            </p>
          ) : failed ? (
            <Panel className="mt-3">
              <p className="text-sm text-destructive">
                Direktori tidak dapat dimuat. Periksa akses admin asosiasi.
              </p>
            </Panel>
          ) : shown.length === 0 ? (
            <Panel className="mt-3">
              <p className="text-sm text-muted-foreground">
                Tidak ada pelatih yang cocok dengan filter.
              </p>
            </Panel>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-lg border bg-card">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Pelatih</th>
                    <th className="px-4 py-3 font-semibold">Wilayah</th>
                    <th className="px-4 py-3 font-semibold">Lisensi</th>
                    <th className="px-4 py-3 font-semibold">KTA</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {shown.map((profile) => {
                    const chapter = chapters.find((item) => item.id === profile.chapter_id);
                    const status = profile.registration_status;
                    return (
                      <tr key={profile.id}>
                        <td className="px-4 py-3 font-semibold">
                          {profile.full_name}
                          <span className="mt-0.5 block font-mono text-[10px] font-normal text-muted-foreground">
                            {profile.kta_number || "Nomor KTA belum terbit"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {chapter?.name.replace(/^APSSI /, "") ?? "Wilayah belum dipetakan"}
                        </td>
                        <td className="px-4 py-3">
                          {licenseOptions.find(([value]) => value === profile.license_level)?.[1] ??
                            "Belum tercatat"}
                          {profile.license_status === "pending" && (
                            <span className="ml-1 text-xs text-warning">· Verifikasi</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Btn
                            variant="outline"
                            size="sm"
                            className="rounded-md"
                            onClick={() => setSelectedKta(profile)}
                          >
                            Lihat KTA
                          </Btn>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <Pill
                              tone={
                                status === "registered"
                                  ? "success"
                                  : status === "pending" || status === "verified_dpc"
                                    ? "warning"
                                    : "danger"
                              }
                            >
                              {status === "registered"
                                ? "Aktif"
                                : status === "pending"
                                  ? "Menunggu Verifikasi"
                                  : status === "verified_dpc"
                                    ? "Menunggu Pengesahan DPD"
                                  : status === "suspended"
                                    ? "Skorsing"
                                    : status === "rejected"
                                      ? "Ditolak"
                                      : "Banned"}
                            </Pill>
                            {sanctionedIds.has(profile.coach_user_id) && (
                              <Pill tone="danger">
                                <ShieldAlert className="h-3 w-3" /> Sanksi aktif
                              </Pill>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <Dialog
        open={selectedKta !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedKta(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>KTA Digital APSSI</DialogTitle>
            <DialogDescription>{selectedKta?.full_name}</DialogDescription>
          </DialogHeader>
          {selectedKta && (
            <ApssiKtaCard
              details={toApssiKta(
                selectedKta,
                chapters.find((chapter) => chapter.id === selectedKta.chapter_id)?.name ??
                  "Wilayah belum tercatat",
              )}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function DisciplinePanel({
  admin,
  sanctions,
  loading,
  failed,
  profiles,
}: {
  admin: boolean;
  sanctions: ActiveSanction[];
  loading: boolean;
  failed: boolean;
  profiles: CoachApssiProfile[];
}) {
  const queryClient = useQueryClient();
  const [issueOpen, setIssueOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<ActiveSanction | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const issue = useMutation({
    mutationFn: (values: SanctionFormValues) => issueSanction(buildSanctionInput(values)),
    onSuccess: () => {
      toast.success("Sanksi Komdis diterbitkan");
      setIssueOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["apssi-active-sanctions"] });
      void queryClient.invalidateQueries({ queryKey: ["apssi-coach-profiles"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Sanksi gagal diterbitkan."),
  });
  const revoke = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => revokeSanction(id, reason),
    onSuccess: () => {
      toast.success("Sanksi dicabut");
      setRevokeTarget(null);
      setRevokeReason("");
      void queryClient.invalidateQueries({ queryKey: ["apssi-active-sanctions"] });
      void queryClient.invalidateQueries({ queryKey: ["apssi-coach-profiles"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Sanksi gagal dicabut."),
  });

  return (
    <section className="pt-5" role="tabpanel" aria-label="Komisi Disiplin">
      <SectionTitle
        title="Komisi Disiplin"
        eyebrow="Putusan & sanksi"
        action={
          admin ? (
            <Btn onClick={() => setIssueOpen(true)}>
              <ShieldCheck className="h-4 w-4" /> Terbitkan Sanksi
            </Btn>
          ) : undefined
        }
      />
      {!admin && <AdminNotice />}
      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Memuat sanksi aktif…</p>
      ) : failed ? (
        <Panel>
          <p className="text-sm text-destructive">Daftar sanksi tidak dapat dimuat.</p>
        </Panel>
      ) : sanctions.length === 0 ? (
        <Panel>
          <p className="text-sm text-muted-foreground">Tidak ada sanksi aktif saat ini.</p>
        </Panel>
      ) : (
        <div className="divide-y rounded-lg border bg-card">
          {sanctions.map((sanction) => (
            <SanctionRow
              key={sanction.id}
              sanction={sanction}
              canManage={admin}
              onRevoke={() => setRevokeTarget(sanction)}
            />
          ))}
        </div>
      )}
      <IssueSanctionDialog
        open={issueOpen}
        onOpenChange={setIssueOpen}
        profiles={profiles}
        pending={issue.isPending}
        onSubmit={(values) => issue.mutate(values)}
      />
      <Dialog
        open={!!revokeTarget}
        onOpenChange={(open) => {
          if (!open) {
            setRevokeTarget(null);
            setRevokeReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cabut sanksi</DialogTitle>
            <DialogDescription>
              {revokeTarget?.target_name} · SK {revokeTarget?.sk_decision_number}
            </DialogDescription>
          </DialogHeader>
          <label className={labelClass}>
            Alasan pencabutan
            <textarea
              className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3 text-sm text-foreground"
              value={revokeReason}
              onChange={(event) => setRevokeReason(event.target.value)}
              required
            />
          </label>
          <DialogFooter>
            <Btn variant="outline" onClick={() => setRevokeTarget(null)}>
              Batal
            </Btn>
            <Btn
              variant="primary"
              disabled={revoke.isPending || !revokeReason.trim()}
              onClick={() =>
                revokeTarget && revoke.mutate({ id: revokeTarget.id, reason: revokeReason })
              }
            >
              Cabut Sanksi
            </Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function SanctionRow({
  sanction,
  canManage,
  onRevoke,
}: {
  sanction: ActiveSanction;
  canManage: boolean;
  onRevoke: () => void;
}) {
  const label =
    sanctionOptions.find((option) => option.value === sanction.sanction_type)?.label ??
    sanction.sanction_type;
  return (
    <article className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-destructive">
        <ShieldAlert className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">{sanction.target_name}</h3>
          <Pill tone="danger">{label}</Pill>
          <Pill tone="neutral">{sanction.target_type === "coach" ? "Pelatih" : "Klub"}</Pill>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          SK {sanction.sk_decision_number} · {sanction.violation_category.replaceAll("_", " ")}
        </p>
        <p className="mt-1 text-sm">{sanction.reason}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Berlaku hingga{" "}
          {sanction.end_date
            ? new Date(`${sanction.end_date}T00:00:00`).toLocaleDateString("id-ID")
            : "waktu tidak ditentukan"}
        </p>
      </div>
      {canManage && (
        <Btn variant="outline" size="sm" onClick={onRevoke}>
          Cabut Sanksi
        </Btn>
      )}
    </article>
  );
}

function IssueSanctionDialog({
  open,
  onOpenChange,
  profiles,
  pending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profiles: CoachApssiProfile[];
  pending: boolean;
  onSubmit: (values: SanctionFormValues) => void;
}) {
  const [targetType, setTargetType] = useState<SanctionTargetType>("coach");
  const [targetId, setTargetId] = useState("");
  const [skDecisionNumber, setSkDecisionNumber] = useState("");
  const [violationCategory, setViolationCategory] =
    useState<SanctionInput["violationCategory"]>("indisipliner_lainnya");
  const [sanctionType, setSanctionType] = useState<SanctionType>("teguran");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const clubsQ = useQuery({
    queryKey: ["apssi-sanction-clubs"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("clubs").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });
  const targets =
    targetType === "coach"
      ? profiles.map((profile) => ({ id: profile.coach_user_id, name: profile.full_name }))
      : (clubsQ.data ?? []).map((club) => ({ id: club.id, name: club.name }));
  const today = new Date().toISOString().slice(0, 10);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = targets.find((option) => option.id === targetId);
    if (!target) {
      toast.error("Pilih target sanksi.");
      return;
    }
    try {
      onSubmit({
        targetType,
        targetId,
        targetName: target.name,
        violationCategory,
        sanctionType,
        skDecisionNumber,
        reason,
        endDate: endDate || null,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Periksa kembali formulir sanksi.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Terbitkan Sanksi Komdis</DialogTitle>
          <DialogDescription>
            Putusan baru akan divalidasi dan dicatat oleh sistem asosiasi.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>
            Target
            <select
              className={fieldClass}
              value={targetType}
              onChange={(event) => {
                const next = event.target.value as SanctionTargetType;
                setTargetType(next);
                setTargetId("");
              }}
            >
              <option value="coach">Pelatih</option>
              <option value="club">Klub</option>
            </select>
          </label>
          <label className={labelClass}>
            {targetType === "coach" ? "Pelatih" : "Klub"}
            <select
              className={fieldClass}
              required
              value={targetId}
              onChange={(event) => setTargetId(event.target.value)}
            >
              <option value="">Pilih target</option>
              {targets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.name}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Nomor SK Keputusan
            <input
              className={fieldClass}
              required
              value={skDecisionNumber}
              onChange={(event) => setSkDecisionNumber(event.target.value)}
              placeholder="SK-APSSI/2026/001"
            />
          </label>
          <label className={labelClass}>
            Kategori Pelanggaran
            <select
              className={fieldClass}
              value={violationCategory}
              onChange={(event) =>
                setViolationCategory(event.target.value as SanctionInput["violationCategory"])
              }
            >
              {violationOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Jenis Sanksi
            <select
              className={fieldClass}
              value={sanctionType}
              onChange={(event) => {
                const next = event.target.value as SanctionType;
                setSanctionType(next);
                if (next === "banned_permanen") setEndDate("");
              }}
            >
              {sanctionOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Tanggal Berakhir
            <input
              className={fieldClass}
              type="date"
              min={today}
              disabled={sanctionType === "banned_permanen"}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            Alasan putusan
            <textarea
              className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3 text-sm text-foreground"
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <DialogFooter className="sm:col-span-2">
            <Btn type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Btn>
            <Btn
              type="submit"
              disabled={pending || !targetId || !skDecisionNumber.trim() || !reason.trim()}
            >
              <ShieldCheck className="h-4 w-4" /> Terbitkan Sanksi
            </Btn>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AdminNotice() {
  return (
    <Panel className="mb-4 border-warning/30 bg-warning-soft/40">
      <div className="flex gap-3 text-sm">
        <ShieldAlert className="h-5 w-5 shrink-0 text-warning" />
        <p>
          Direktori lengkap dan tindakan Komdis hanya tersedia untuk akun admin asosiasi yang
          terverifikasi.
        </p>
      </div>
    </Panel>
  );
}
