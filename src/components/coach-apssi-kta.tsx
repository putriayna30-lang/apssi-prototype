import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchApssiChapters,
  fetchCoachApssiProfiles,
  submitCoachKtaApplication,
} from "@/lib/apssi";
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
  DialogTrigger,
} from "@/components/ui/dialog";

export function CoachApssiKta() {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [accountName, setAccountName] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [chapterId, setChapterId] = useState("");

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      setAccountName(String(session?.user.user_metadata?.["full_name"] ?? session?.user.email ?? ""));
    });
    void supabase.auth.getUser().then(({ data }) => {
      setAccountName(String(data.user?.user_metadata?.["full_name"] ?? data.user?.email ?? ""));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const query = useQuery({
    queryKey: ["coach-own-apssi-kta", userId],
    enabled: typeof userId === "string",
    queryFn: async () => {
      const [profiles, chapters] = await Promise.all([fetchCoachApssiProfiles(), fetchApssiChapters("kab_kota")]);
      const own = profiles.find((profile) => profile.coach_user_id === userId);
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
    mutationFn: () => submitCoachKtaApplication(chapterId, fullName),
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
    setDialogOpen(true);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!chapterId || !fullName.trim()) {
      toast.error("Lengkapi nama dan wilayah APSSI.");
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
          <Link to="/auth" search={{ redirect: "/coach" }} className="mt-3 inline-block text-sm font-semibold text-primary underline underline-offset-4">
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
        <DialogTrigger asChild><span /></DialogTrigger>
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
