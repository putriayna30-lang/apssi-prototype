import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchApssiChapters,
  fetchCoachApssiProfiles,
  fetchOwnCoachKtaApplication,
  submitCoachKtaApplication,
  uploadCoachDocument,
} from "@/lib/apssi";
import { validateCoachKtaIdentity } from "@/lib/coach-lifecycle";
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

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      setAccountName(String(session?.user.user_metadata?.["full_name"] ?? session?.user.email ?? ""));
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
          ? toApssiKta(own, chapters.find((chapter) => chapter.id === own.chapter_id)?.name ?? "Wilayah belum tercatat")
          : null,
      };
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Sesi akun tidak ditemukan. Silakan masuk kembali.");
      const [photoUrl, idCardUrl, licenseDocUrl] = await Promise.all([
        photoFile ? uploadCoachDocument(userId, "photo", photoFile) : Promise.resolve(query.data?.profile?.photo_url ?? ""),
        idCardFile ? uploadCoachDocument(userId, "identity", idCardFile) : Promise.resolve(query.data?.profile?.id_card_url ?? ""),
        licenseFile ? uploadCoachDocument(userId, "license", licenseFile) : Promise.resolve(query.data?.profile?.license_doc_url ?? null),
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
    if (!photoFile && !query.data?.profile?.photo_url) {
      toast.error("Pas foto resmi wajib diunggah.");
      return;
    }
    if (!idCardFile && !query.data?.profile?.id_card_url) {
      toast.error("Scan identitas wajib diunggah.");
      return;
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
          <Btn variant="outline" size="sm" onClick={() => void query.refetch()}>Coba lagi</Btn>
        </div>
      ) : userId === null ? (
        <div className="py-5">
          <ApssiKtaCard details={sampleApssiKta} />
          <Link to="/auth" search={{ redirect: "/coach", mode: undefined, recovery: false }} className="mt-3 inline-block text-sm font-semibold text-primary underline underline-offset-4">
            Masuk untuk mengajukan KTA Anda
          </Link>
        </div>
      ) : profile?.registration_status === "registered" && details ? (
        <ApssiKtaCard details={details} />
      ) : profile?.registration_status === "pending" ? (
        <div className="relative overflow-hidden rounded-md border border-border bg-card p-5">
          <Pill tone="warning">MENUNGGU VERIFIKASI PENGURUS</Pill>
          <h3 className="mt-3 font-bold">Pengajuan sedang ditinjau</h3>
          <p className="mt-1 text-sm text-muted-foreground">Estimasi peninjauan: 1–3 hari kerja setelah berkas diterima.</p>
        </div>
      ) : profile?.registration_status === "rejected" ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-5">
          <Pill tone="danger">Pengajuan Ditolak</Pill>
          <p className="mt-3 text-sm">{profile.rejection_reason ?? "Persyaratan belum memenuhi standar"}</p>
          <Btn className="mt-4" size="sm" onClick={openApplication}>Ajukan Ulang / Perbaiki</Btn>
        </div>
      ) : (
        <div className="rounded-md border border-border bg-card p-5">
          <h3 className="font-bold">Ajukan KTA Digital APSSI</h3>
          <p className="mt-1 text-sm text-muted-foreground">Daftarkan keanggotaan resmi melalui wilayah APSSI Kab/Kota Anda.</p>
          <Btn className="mt-4" size="sm" onClick={openApplication}>Ajukan KTA Digital APSSI</Btn>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>Pengajuan KTA Digital</DialogTitle>
              <DialogDescription>Data pengajuan dikirim ke antrean verifikasi pengurus APSSI.</DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-4">
              <label className="block text-sm font-medium">Nama Lengkap
                <input className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={fullName} onChange={(event) => setFullName(event.target.value)} required />
              </label>
              <label className="block text-sm font-medium">APSSI Wilayah
                <select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={chapterId} onChange={(event) => setChapterId(event.target.value)} required>
                  <option value="">Pilih kabupaten/kota</option>
                  {query.data?.chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium">NIK
                <input inputMode="numeric" autoComplete="off" pattern="[0-9]{16}" maxLength={16} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={nik} onChange={(event) => setNik(event.target.value.replace(/\D/g, "").slice(0, 16))} required />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">Tempat lahir
                  <input maxLength={100} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={birthPlace} onChange={(event) => setBirthPlace(event.target.value)} required />
                </label>
                <label className="block text-sm font-medium">Tanggal lahir
                  <input type="date" max={new Date().toISOString().slice(0, 10)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} required />
                </label>
              </div>
              <label className="block text-sm font-medium">Jenis kelamin
                <select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={gender} onChange={(event) => setGender(event.target.value as "" | "male" | "female")} required>
                  <option value="">Pilih jenis kelamin</option>
                  <option value="male">Laki-laki</option>
                  <option value="female">Perempuan</option>
                </select>
              </label>
              <label className="block text-sm font-medium">Nomor WhatsApp
                <input type="tel" autoComplete="tel" maxLength={24} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={phoneContact} onChange={(event) => setPhoneContact(event.target.value)} required />
              </label>
              <label className="block text-sm font-medium">Pas foto resmi
                <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2" onChange={(event) => setPhotoFile(event.target.files?.[0] ?? null)} />
                <span className="mt-1 block text-xs text-muted-foreground">JPG, PNG, atau WebP, maksimal 10 MB. {photoFile?.name ?? (profile?.photo_url ? "Berkas tersimpan akan dipakai kembali." : "Wajib diisi.")}</span>
              </label>
              <label className="block text-sm font-medium">Scan KTP / identitas
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2" onChange={(event) => setIdCardFile(event.target.files?.[0] ?? null)} />
                <span className="mt-1 block text-xs text-muted-foreground">Gambar atau PDF, maksimal 10 MB. {idCardFile?.name ?? (profile?.id_card_url ? "Berkas tersimpan akan dipakai kembali." : "Wajib diisi.")}</span>
              </label>
              <label className="block text-sm font-medium">Sertifikat lisensi
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2" onChange={(event) => setLicenseFile(event.target.files?.[0] ?? null)} />
                <span className="mt-1 block text-xs text-muted-foreground">Opsional, gambar atau PDF maksimal 10 MB. {licenseFile?.name ?? ""}</span>
              </label>
              <div className="rounded-md border border-border p-3">
                <p className="text-xs font-semibold text-muted-foreground">LISENSI KEPELATIHAN</p>
                <p className="mt-1 text-sm">{profile?.license_level?.replaceAll("_", " ") ?? "Lisensi terverifikasi belum tercatat"}</p>
              </div>
            </div>
            <DialogFooter className="mt-5">
              <Btn type="button" variant="outline" onClick={() => setDialogOpen(false)}>Batal</Btn>
              <Btn type="submit" disabled={submitMutation.isPending}>{submitMutation.isPending ? "Mengirim…" : "Kirim Pengajuan"}</Btn>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
