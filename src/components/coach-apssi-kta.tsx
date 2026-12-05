import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { FileText, ImagePlus, UserRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchApssiChapters,
  fetchCoachApssiProfiles,
  fetchOwnCoachKtaApplication,
  submitCoachKtaApplication,
  uploadCoachDocument,
} from "@/lib/apssi";
import {
  buildCoachLicenseSubmission,
  coachLicenseLevels,
  validateCoachKtaDocuments,
  validateCoachKtaIdentity,
  type CoachLicenseLevel,
} from "@/lib/coach-lifecycle";
import { sampleApssiKta, toApssiKta } from "@/lib/apssi-kta";
import { ApssiKtaCard } from "@/components/apssi-kta-card";
import { Btn, Pill } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const fieldClass =
  "mt-1 h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return url;
}

function formatFileSize(size: number) {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function FilePreview({ file, label }: { file: File | null; label: string }) {
  const previewUrl = useObjectUrl(file);
  if (!file) return null;
  const isImage = file.type.startsWith("image/");
  const extension = file.name.split(".").pop()?.toUpperCase() ?? "FILE";

  return (
    <div className="mt-3 flex min-w-0 items-center gap-3 rounded-md border bg-muted/40 p-2">
      {isImage && previewUrl ? (
        <img
          src={previewUrl}
          alt={`Pratinjau ${label}`}
          className="h-16 w-16 shrink-0 rounded object-cover"
        />
      ) : (
        <span className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded bg-background text-muted-foreground">
          <FileText className="h-5 w-5" />
          <span className="mt-1 text-[9px] font-bold">{extension}</span>
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{file.name}</span>
        <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
      </span>
    </div>
  );
}

export function CoachApssiKta() {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [accountName, setAccountName] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [nik, setNik] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [birthPlace, setBirthPlace] = useState("");
  const [gender, setGender] = useState<"" | "male" | "female">("");
  const [phoneContact, setPhoneContact] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [idCardFile, setIdCardFile] = useState<File | null>(null);
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [licenseLevel, setLicenseLevel] = useState<CoachLicenseLevel | "">("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [licenseYear, setLicenseYear] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoPreviewUrl = useObjectUrl(photoFile);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      setAccountName(
        String(session?.user.user_metadata?.["full_name"] ?? session?.user.email ?? ""),
      );
    });
    void supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
      setAccountName(String(data.user?.user_metadata?.["full_name"] ?? data.user?.email ?? ""));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const query = useQuery({
    queryKey: ["coach-own-apssi-kta", userId],
    enabled: typeof userId === "string",
    queryFn: async () => {
      const [profiles, chapters, privateProfile] = await Promise.all([
        fetchCoachApssiProfiles(),
        fetchApssiChapters("kab_kota"),
        fetchOwnCoachKtaApplication(userId!),
      ]);
      const ownListProfile = profiles.find((profile) => profile.coach_user_id === userId);
      const own = ownListProfile ? { ...ownListProfile, ...privateProfile } : privateProfile;
      return {
        profile: own ?? null,
        chapters,
        details: own
          ? toApssiKta(
              own,
              chapters.find((chapter) => chapter.id === own.chapter_id)?.name ??
                "Wilayah belum tercatat",
            )
          : null,
      };
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Sesi akun tidak ditemukan. Silakan masuk kembali.");
      const [photoUrl, idCardUrl, licenseDocUrl] = await Promise.all([
        photoFile
          ? uploadCoachDocument(userId, "photo", photoFile)
          : Promise.resolve(query.data?.profile?.photo_url ?? ""),
        idCardFile
          ? uploadCoachDocument(userId, "identity", idCardFile)
          : Promise.resolve(query.data?.profile?.id_card_url ?? ""),
        licenseFile
          ? uploadCoachDocument(userId, "license", licenseFile)
          : Promise.resolve(query.data?.profile?.license_doc_url ?? null),
      ]);
      return submitCoachKtaApplication({
        chapterId,
        fullName: fullName.trim(),
        nik: nik.trim(),
        birthDate,
        birthPlace: birthPlace.trim(),
        gender: gender as "male" | "female",
        photoUrl,
        idCardUrl,
        phoneContact: phoneContact.trim(),
        licenseDocUrl,
        licenseLevel: licenseLevel || null,
        licenseNumber: licenseNumber.trim() || null,
        issuedYear: licenseYear ? Number(licenseYear) : null,
        expiryDate: expiryDate || null,
      });
    },
    onSuccess: async () => {
      toast.success("Pengajuan KTA diterima untuk peninjauan.");
      setDialogOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["coach-own-apssi-kta", userId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const openApplication = () => {
    setFullName(accountName);
    setChapterId(query.data?.profile?.chapter_id ?? "");
    setNik(query.data?.profile?.nik ?? "");
    setBirthDate(query.data?.profile?.birth_date ?? "");
    setBirthPlace(query.data?.profile?.birth_place ?? "");
    setGender((query.data?.profile?.gender as "male" | "female" | null) ?? "");
    setPhoneContact(query.data?.profile?.phone_contact ?? "");
    setPhotoFile(null);
    setIdCardFile(null);
    setLicenseFile(null);
    setLicenseLevel((query.data?.profile?.license_level as CoachLicenseLevel | null) ?? "");
    setLicenseNumber(query.data?.profile?.license_number ?? "");
    setLicenseYear(query.data?.profile?.license_year?.toString() ?? "");
    setExpiryDate("");
    setDialogOpen(true);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!chapterId || !fullName.trim() || !birthPlace.trim() || !gender || !phoneContact.trim()) {
      toast.error("Lengkapi nama, wilayah, tempat lahir, jenis kelamin, dan WhatsApp.");
      return;
    }
    const identityError = validateCoachKtaIdentity({ nik, birthDate });
    if (identityError) {
      toast.error(identityError);
      return;
    }
    const documentError = validateCoachKtaDocuments({
      hasPhoto: Boolean(photoFile || query.data?.profile?.photo_url),
      hasIdentityDocument: Boolean(idCardFile || query.data?.profile?.id_card_url),
    });
    if (documentError) {
      toast.error(documentError);
      return;
    }
    if (!licenseLevel && (licenseNumber.trim() || licenseYear || expiryDate)) {
      toast.error("Pilih tingkat lisensi sebelum mengisi nomor atau tanggal lisensi.");
      return;
    }
    if (licenseLevel && userId) {
      try {
        buildCoachLicenseSubmission({
          coachUserId: userId,
          coachName: fullName,
          licenseLevel,
          licenseNumber,
          issuedYear: Number(licenseYear),
          expiryDate: expiryDate || null,
        });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Data lisensi belum valid.");
        return;
      }
    }
    submitMutation.mutate();
  };

  const profile = query.data?.profile;
  const details = userId === null ? sampleApssiKta : query.data?.details;

  return (
    <section className="my-6 border-y py-5" aria-label="KTA Digital APSSI">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">KEANGGOTAAN PELATIH</p>
          <h2 className="mt-1 text-xl font-bold">KTA Digital APSSI</h2>
        </div>
        {userId === null && <Pill tone="warning">Contoh desain</Pill>}
      </div>

      {userId === undefined || (typeof userId === "string" && query.isPending) ? (
        <p className="py-8 text-sm text-muted-foreground">Memuat kartu anggota…</p>
      ) : query.isError ? (
        <div className="py-5">
          <p className="mb-3 text-sm text-destructive">KTA belum dapat dimuat.</p>
          <Btn variant="outline" size="sm" onClick={() => void query.refetch()}>
            Coba lagi
          </Btn>
        </div>
      ) : userId === null ? (
        <div className="py-5">
          <ApssiKtaCard details={sampleApssiKta} />
          <Link
            to="/auth"
            search={{ redirect: "/coach", mode: undefined, recovery: false }}
            className="mt-3 inline-block text-sm font-semibold text-primary underline underline-offset-4"
          >
            Masuk untuk mengajukan KTA Anda
          </Link>
        </div>
      ) : profile?.registration_status === "registered" && details ? (
        <ApssiKtaCard details={details} />
      ) : profile && ["pending", "pending_dpc"].includes(profile.registration_status) ? (
        <div className="relative overflow-hidden rounded-md border border-border bg-card p-5">
          <Pill tone="warning">Menunggu Verifikasi Administrasi (DPC Kab/Kota)</Pill>
          <h3 className="mt-3 font-bold">Pengajuan sedang ditinjau DPC</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Berkas dan lisensi Anda sedang diperiksa oleh pengurus wilayah.
          </p>
        </div>
      ) : profile?.registration_status === "verified_dpc" ? (
        <div className="relative overflow-hidden rounded-md border border-sky-500/30 bg-sky-500/5 p-5">
          <Pill tone="signal">Diverifikasi DPC · Menunggu Pengesahan DPD Provinsi</Pill>
          <h3 className="mt-3 font-bold">Verifikasi administrasi selesai</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Pengajuan menunggu penerbitan nomor KTA resmi oleh DPD Provinsi.
          </p>
        </div>
      ) : profile?.registration_status === "rejected" ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-5">
          <Pill tone="danger">Pengajuan Ditolak</Pill>
          <p className="mt-3 text-sm">
            {profile.rejection_reason ?? "Persyaratan belum memenuhi standar"}
          </p>
          <Btn className="mt-4" size="sm" onClick={openApplication}>
            Ajukan Ulang / Perbaiki
          </Btn>
        </div>
      ) : (
        <div className="rounded-md border border-border bg-card p-5">
          <h3 className="font-bold">Ajukan KTA Digital APSSI</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Daftarkan keanggotaan resmi melalui wilayah APSSI Kab/Kota Anda.
          </p>
          <Btn className="mt-4" size="sm" onClick={openApplication}>
            Ajukan KTA Digital APSSI
          </Btn>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden p-0 sm:max-w-xl">
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <DialogHeader className="sticky top-0 z-10 shrink-0 border-b bg-background p-4 text-left">
              <DialogTitle>Pengajuan KTA Digital</DialogTitle>
              <DialogDescription>
                Data pengajuan dikirim ke antrean verifikasi pengurus APSSI.
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
              <label className="block text-sm font-medium">
                Nama Lengkap
                <input
                  className={fieldClass}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  required
                />
              </label>
              <label className="block text-sm font-medium">
                APSSI Wilayah
                <select
                  className={fieldClass}
                  value={chapterId}
                  onChange={(event) => setChapterId(event.target.value)}
                  required
                >
                  <option value="">Pilih kabupaten/kota</option>
                  {query.data?.chapters.map((chapter) => (
                    <option key={chapter.id} value={chapter.id}>
                      {chapter.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium">
                NIK
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  pattern="[0-9]{16}"
                  maxLength={16}
                  aria-invalid={nik.length > 0 && nik.length !== 16}
                  className={`${fieldClass} ${nik.length === 16 ? "border-emerald-600" : nik.length > 0 ? "border-amber-500" : ""}`}
                  value={nik}
                  onChange={(event) => setNik(event.target.value.replace(/\D/g, "").slice(0, 16))}
                  required
                />
                <span
                  className={`mt-1 block text-xs ${nik.length === 16 ? "text-emerald-700" : "text-amber-700"}`}
                >
                  {nik.length}/16 angka
                </span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Tempat lahir
                  <input
                    maxLength={100}
                    className={fieldClass}
                    value={birthPlace}
                    onChange={(event) => setBirthPlace(event.target.value)}
                    required
                  />
                </label>
                <label className="block text-sm font-medium">
                  Tanggal lahir
                  <input
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    className={fieldClass}
                    value={birthDate}
                    onChange={(event) => setBirthDate(event.target.value)}
                    required
                  />
                </label>
              </div>
              <label className="block text-sm font-medium">
                Jenis kelamin
                <select
                  className={fieldClass}
                  value={gender}
                  onChange={(event) => setGender(event.target.value as "" | "male" | "female")}
                  required
                >
                  <option value="">Pilih jenis kelamin</option>
                  <option value="male">Laki-laki</option>
                  <option value="female">Perempuan</option>
                </select>
              </label>
              <label className="block text-sm font-medium">
                Nomor WhatsApp
                <input
                  type="tel"
                  autoComplete="tel"
                  maxLength={24}
                  className={fieldClass}
                  value={phoneContact}
                  onChange={(event) => setPhoneContact(event.target.value)}
                  placeholder="08... atau +62..."
                  required
                />
                <span className="mt-1 block text-xs text-muted-foreground">
                  Gunakan format nomor Indonesia, misalnya 08... atau +62...
                </span>
              </label>
              <section className="space-y-2" aria-label="Pas foto resmi">
                <p className="text-sm font-medium">Pas foto resmi</p>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(event) => setPhotoFile(event.target.files?.[0] ?? null)}
                />
                <div className="flex items-center gap-4">
                  <div className="flex aspect-[3/4] w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                    {photoPreviewUrl ? (
                      <img
                        src={photoPreviewUrl}
                        alt="Pratinjau pas foto"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserRound className="h-10 w-10 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-2">
                    {photoFile && (
                      <p className="truncate text-xs text-muted-foreground">
                        {photoFile.name} · {formatFileSize(photoFile.size)}
                      </p>
                    )}
                    {!photoFile && profile?.photo_url && (
                      <p className="text-xs text-muted-foreground">
                        Pas foto tersimpan akan dipakai kembali.
                      </p>
                    )}
                    <Btn
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => photoInputRef.current?.click()}
                    >
                      <ImagePlus className="h-4 w-4" />
                      {photoFile ? "Ganti Foto" : "Pilih Foto"}
                    </Btn>
                    {photoFile && (
                      <Btn
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setPhotoFile(null);
                          if (photoInputRef.current) photoInputRef.current.value = "";
                        }}
                      >
                        <X className="h-4 w-4" />
                        Hapus
                      </Btn>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  JPG, PNG, WebP, maksimal 10 MB. Wajib diisi.
                </p>
              </section>
              <section className="space-y-2" aria-label="Scan identitas">
                <label className="block text-sm font-medium">
                  Scan KTP / dokumen identitas
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2"
                    onChange={(event) => setIdCardFile(event.target.files?.[0] ?? null)}
                  />
                </label>
                <FilePreview file={idCardFile} label="dokumen identitas" />
                {!idCardFile && profile?.id_card_url && (
                  <p className="text-xs text-muted-foreground">
                    Dokumen tersimpan akan dipakai kembali.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  JPG, PNG, WebP, atau PDF maksimal 10 MB. Wajib diisi.
                </p>
              </section>
              <section
                className="space-y-4 rounded-md border p-4"
                aria-label="Data lisensi kepelatihan"
              >
                <div>
                  <h3 className="text-sm font-semibold">Data Lisensi Kepelatihan (Opsional)</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Lisensi akan dikirim untuk verifikasi bersama pengajuan KTA.
                  </p>
                </div>
                <label className="block text-sm font-medium">
                  Tingkat lisensi
                  <select
                    className={fieldClass}
                    value={licenseLevel}
                    onChange={(event) =>
                      setLicenseLevel(event.target.value as CoachLicenseLevel | "")
                    }
                  >
                    <option value="">Belum menambahkan lisensi</option>
                    {coachLicenseLevels.map((level) => (
                      <option key={level} value={level}>
                        {level === "GRASSROOTS"
                          ? "Grassroots"
                          : level.replace("PSSI_D", "PSSI D").replace("AFC_", "AFC ")}
                      </option>
                    ))}
                  </select>
                </label>
                {licenseLevel && (
                  <>
                    <label className="block text-sm font-medium">
                      Nomor registrasi sertifikat
                      <input
                        className={fieldClass}
                        value={licenseNumber}
                        onChange={(event) => setLicenseNumber(event.target.value)}
                        required={Boolean(licenseLevel)}
                      />
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-sm font-medium">
                        Tahun diterbitkan
                        <input
                          type="number"
                          min="1950"
                          max={new Date().getFullYear()}
                          className={fieldClass}
                          value={licenseYear}
                          onChange={(event) => setLicenseYear(event.target.value)}
                          required
                        />
                      </label>
                      <label className="block text-sm font-medium">
                        Tanggal kedaluwarsa
                        <input
                          type="date"
                          className={fieldClass}
                          value={expiryDate}
                          onChange={(event) => setExpiryDate(event.target.value)}
                        />
                      </label>
                    </div>
                  </>
                )}
                <label className="block text-sm font-medium">
                  Sertifikat lisensi
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2"
                    onChange={(event) => setLicenseFile(event.target.files?.[0] ?? null)}
                  />
                </label>
                <FilePreview file={licenseFile} label="sertifikat lisensi" />
                <p className="text-xs text-muted-foreground">
                  JPG, PNG, WebP, atau PDF maksimal 10 MB.
                </p>
              </section>
            </div>
            <DialogFooter className="sticky bottom-0 z-10 shrink-0 border-t bg-background/95 p-4 backdrop-blur">
              <Btn type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Batal
              </Btn>
              <Btn type="submit" disabled={submitMutation.isPending}>
                {submitMutation.isPending ? "Mengirim…" : "Kirim Pengajuan"}
              </Btn>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
