import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Building2, MapPinned, Search, ShieldAlert, ShieldCheck } from "lucide-react";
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
  fetchPendingKtaApplications,
  reviewCoachKtaApplication,
  filterApssiChapters,
  filterCoachApssiProfiles,
  southSulawesiApssiChapters,
  type CoachApssiProfile,
} from "@/lib/apssi";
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

export const Route = createFileRoute("/apssi")({
  ssr: false,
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

type PortalTab = "chapters" | "coaches" | "kta" | "discipline";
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
  const [tab, setTab] = useState<PortalTab>("chapters");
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
  const chaptersQ = useQuery({ queryKey: ["apssi-chapters"], queryFn: () => fetchApssiChapters() });
  const profilesQ = useQuery({
    queryKey: ["apssi-coach-profiles"],
    queryFn: fetchCoachApssiProfiles,
    enabled: admin,
  });
  const sanctionsQ = useQuery({
    queryKey: ["apssi-active-sanctions"],
    queryFn: () => fetchActiveSanctions(),
  });
  const chapters: ReadonlyArray<{ id?: string; code: string; name: string; level: string }> = chaptersQ.data?.length ? chaptersQ.data : southSulawesiApssiChapters;
  const districts = filterApssiChapters(chapters, "kab_kota");
  const province = chapters.find((chapter) => chapter.level === "provinsi");
  const profiles = profilesQ.data ?? [];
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
        <div
          className="mt-5 flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Bagian portal APSSI"
        >
          {(
            [
              ["chapters", "Struktur Wilayah"],
              ["coaches", "Direktori Pelatih & KTA"],
              ["kta", "Verifikasi KTA"],
              ["discipline", "Komisi Disiplin (Komdis)"],
            ] as const
          ).map(([id, label]) => (
            <Btn
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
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

      {tab === "chapters" && (
        <section className="pt-5" role="tabpanel" aria-label="Struktur Wilayah">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Wilayah" value="24" sub="Kabupaten dan kota" />
            <Stat
              label="Pelatih terdaftar"
              value={admin ? registeredProfiles.length : "—"}
              sub="Status keanggotaan aktif"
            />
            <Stat
              label="Bab wilayah"
              value={districts.length}
              sub="Di bawah kepengurusan provinsi"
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
          <SectionTitle title="APSSI Kabupaten & Kota" eyebrow="24 wilayah" />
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
                    {admin ? (chapter.id ? countsByChapter.get(chapter.id) ?? 0 : 0) : "—"}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">pelatih</span>
                </span>
              </article>
            ))}
          </div>
        </section>
      )}

      {tab === "coaches" && (
        <CoachDirectory
          admin={admin}
          profiles={profiles}
          chapters={chapters}
          sanctions={sanctionsQ.data ?? []}
          loading={profilesQ.isLoading || chaptersQ.isLoading}
          failed={profilesQ.isError}
        />
      )}

      {tab === "kta" && (
        <KtaVerificationPanel
          admin={admin}
          chapters={chapters}
        />
      )}

      {tab === "discipline" && (
        <DisciplinePanel
          admin={admin}
          sanctions={sanctionsQ.data ?? []}
          loading={sanctionsQ.isLoading}
          failed={sanctionsQ.isError}
          profiles={profiles}
        />
      )}
    </main>
  );
}

function KtaVerificationPanel({
  admin,
  chapters,
}: {
  admin: boolean;
  chapters: ReadonlyArray<{ id?: string; code: string; name: string; level: string }>;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"pending" | "registered" | "rejected">("pending");
  const [selected, setSelected] = useState<CoachApssiProfile | null>(null);
  const [action, setAction] = useState<"approved" | "rejected" | null>(null);
  const [reason, setReason] = useState("");
  const applicationsQ = useQuery({
    queryKey: ["apssi-kta-applications"],
    queryFn: fetchPendingKtaApplications,
    enabled: admin,
  });

  const review = useMutation({
    mutationFn: () => {
      if (!selected || !action) throw new Error("Tindakan belum dipilih.");
      return reviewCoachKtaApplication(selected.id, action, action === "rejected" ? reason : undefined);
    },
    onSuccess: async () => {
      toast.success(action === "approved" ? "KTA disetujui dan diterbitkan." : "Pengajuan KTA ditolak.");
      if (selected && action) {
        const approved = action === "approved";
        void dispatchNotification({
          recipientUserId: selected.coach_user_id,
          type: "NOTIF_KTA_STATUS_CHANGED",
          title: approved ? "Pengajuan KTA APSSI disetujui" : "Pengajuan KTA APSSI ditolak",
          message: approved
            ? "KTA APSSI Anda telah disetujui dan diterbitkan."
            : `Pengajuan KTA APSSI ditolak. ${reason.trim() || "Silakan periksa persyaratan dan ajukan kembali."}`,
          actionUrl: "/coach",
          metadata: { source_id: selected.id },
        }).catch(() => toast.error("Status KTA tersimpan, tetapi notifikasi belum berhasil dicatat."));
      }
      setSelected(null);
      setAction(null);
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["apssi-coach-profiles"] });
      await queryClient.invalidateQueries({ queryKey: ["apssi-kta-applications"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const visible = (applicationsQ.data ?? []).filter((profile) => profile.registration_status === status);

  return (
    <section className="pt-5" role="tabpanel" aria-label="Verifikasi KTA">
      <SectionTitle title="Antrean Verifikasi KTA" eyebrow="Pengajuan pelatih" />
      {!admin ? (
        <Panel className="py-8 text-center"><ShieldAlert className="mx-auto mb-2 h-5 w-5" /> Akses verifikasi hanya untuk admin asosiasi.</Panel>
      ) : (
        <>
          <div className="mb-4 flex gap-2" role="tablist" aria-label="Filter status pengajuan">
            {(["pending", "registered", "rejected"] as const).map((value) => (
              <Btn key={value} type="button" variant="outline" size="sm" onClick={() => setStatus(value)} className={status === value ? "border-primary text-primary" : ""}>
                {value === "pending" ? "Menunggu" : value === "registered" ? "Terdaftar" : "Ditolak"}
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
                      <Pill tone={profile.registration_status === "registered" ? "success" : profile.registration_status === "rejected" ? "danger" : "warning"}>
                        {profile.registration_status}
                      </Pill>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div><dt className="text-xs text-muted-foreground">Lisensi</dt><dd className="mt-1 font-semibold">{profile.license_level?.replaceAll("_", " ") ?? "Belum tercatat"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Tanggal pengajuan</dt><dd className="mt-1 font-semibold">{profile.created_at ? new Date(profile.created_at).toLocaleDateString("id-ID") : "-"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">NIK</dt><dd className="mt-1 font-semibold">{profile.nik || "Belum diisi"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Tempat / tanggal lahir</dt><dd className="mt-1 font-semibold">{[profile.birth_place, profile.birth_date ? new Date(`${profile.birth_date}T00:00:00`).toLocaleDateString("id-ID") : null].filter(Boolean).join(", ") || "Belum diisi"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Jenis kelamin</dt><dd className="mt-1 font-semibold">{profile.gender === "male" ? "Laki-laki" : profile.gender === "female" ? "Perempuan" : "Belum diisi"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">WhatsApp</dt><dd className="mt-1 font-semibold">{profile.phone_contact || "Belum diisi"}</dd></div>
                    </dl>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <CoachDocumentPreview path={profile.photo_url} label="Pas foto" image />
                      <CoachDocumentPreview path={profile.id_card_url} label="Identitas" />
                      <CoachDocumentPreview path={profile.license_doc_url} label="Sertifikat lisensi" />
                    </div>
                    {profile.registration_status === "pending" && (
                      <div className="mt-4 flex gap-2">
                        <Btn size="sm" onClick={() => { setSelected(profile); setAction("approved"); }}>Setujui</Btn>
                        <Btn size="sm" variant="outline" onClick={() => { setSelected(profile); setAction("rejected"); setReason(""); }}>Tolak</Btn>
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
      )}

      <Dialog open={selected !== null && action !== null} onOpenChange={(open) => { if (!open) { setSelected(null); setAction(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{action === "approved" ? "Setujui pengajuan KTA?" : "Tolak pengajuan KTA"}</DialogTitle>
            <DialogDescription>{selected?.full_name}</DialogDescription>
          </DialogHeader>
          {action === "rejected" && (
            <label className="mt-4 block text-sm font-medium">Alasan penolakan
              <textarea className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Contoh: Foto lisensi belum valid" />
            </label>
          )}
          <DialogFooter className="mt-5">
            <Btn variant="outline" onClick={() => { setSelected(null); setAction(null); }}>Batal</Btn>
            <Btn variant={action === "rejected" ? "outline" : "primary"} disabled={review.isPending || (action === "rejected" && !reason.trim())} onClick={() => review.mutate()}>
              {review.isPending ? "Memproses…" : action === "approved" ? "Setujui & Terbitkan" : "Tolak Pengajuan"}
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

  return (
    <div className="min-w-0 rounded-md border border-border p-2">
      <p className="mb-2 text-xs font-medium text-muted-foreground">{label}</p>
      {signedUrl ? (
        <a href={signedUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary underline underline-offset-4">
          {image ? <img src={signedUrl} alt={`Pratinjau ${label.toLowerCase()}`} className="h-28 w-full rounded object-cover" /> : `Buka ${label.toLowerCase()}`}
        </a>
      ) : (
        <span className="text-xs text-muted-foreground">{path ? "Memuat dokumen…" : "Tidak diunggah"}</span>
      )}
    </div>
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
                                  : status === "pending"
                                    ? "warning"
                                    : "danger"
                              }
                            >
                              {status === "registered"
                                ? "Aktif"
                                : status === "pending"
                                  ? "Menunggu Verifikasi"
                                  : status === "suspended"
                                    ? "Skorsing"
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
