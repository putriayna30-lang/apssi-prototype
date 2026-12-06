import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, Link2, MapPin, Search, ShieldAlert, Upload } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Segmented, Stat } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchClubCoaches } from "@/lib/coach-harmony";
import {
  acceptClubInvitation,
  createClubInvitation,
  requestClubMembership,
  registerClub,
  resubmitClubDocs,
  reviewClubMembershipRequest,
  searchVerifiedClub,
  uploadClubDocument,
  type ClubJoinRequestRow,
  type VerifiedClubMatch,
} from "@/lib/ssb-registration";

const db = supabase;
const EMPTY_PLAYERS: never[] = [];

export const Route = createFileRoute("/ssb")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    return { user: data.user };
  },
  head: () => ({
    meta: [
      { title: "Football OS — Dashboard SSB · BolaID" },
      {
        name: "description",
        content:
          "Kelola pemain, tim, absensi latihan, dan iuran SSB — terhubung langsung dengan Football ID pemain.",
      },
      { property: "og:title", content: "Football OS untuk SSB · BolaID" },
      {
        property: "og:description",
        content: "Roster, absensi, dan keuangan SSB dalam satu dashboard mobile.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SsbPage,
});

function SsbPage() {
  const { user } = Route.useRouteContext();
  const membershipsQ = useQuery({
    queryKey: ["club-memberships", user.id],
    queryFn: async () => {
      const { data, error } = await (db as any)
        .from("club_members")
        .select("club_id, role, created_at, clubs(id, name, city, club_code, legal_status, verified, rejection_reason, registration_number, document_url, contact_name, contact_phone, address, founded_year, legal_entity_type, logo_url)")
        .eq("user_id", user.id)
        .order("created_at");
      if (error) throw error;
      return data as ClubMembership[];
    },
  });

  if (membershipsQ.isLoading)
    return <p className="text-sm text-muted-foreground">Memuat dashboard SSB…</p>;
  if (membershipsQ.isError)
    return <p className="text-sm text-destructive">Keanggotaan SSB gagal dimuat.</p>;
  const memberships = membershipsQ.data ?? [];
  if (!memberships.length) {
    return <SsbOnboarding userId={user.id} />;
  }
  return <ClubDashboard memberships={memberships} userId={user.id} />;
}

export function SsbOnboarding({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const activationQ = useQuery({
    queryKey: ["ssb-onboarding-activation", userId],
    queryFn: async () => {
      const { data: authData, error: authError } = await db.auth.getUser();
      if (authError) throw authError;
      if (!authData.user || authData.user.id !== userId) return false;
      const { data, error } = await db
        .from("account_onboarding")
        .select("completed_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return Boolean(authData.user.email_confirmed_at && data?.completed_at);
    },
  });
  const profileQ = useQuery({
    queryKey: ["ssb-onboarding-profile", userId],
    queryFn: async () => {
      const { data, error } = await db
        .from("profiles")
        .select("bola_id")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [joinMethod, setJoinMethod] = useState<"invite" | "idclub">("invite");
  const [invitationCode, setInvitationCode] = useState("");
  const [clubCode, setClubCode] = useState("");
  const [verifiedClub, setVerifiedClub] = useState<VerifiedClubMatch | null>(null);
  const [joinRequestPending, setJoinRequestPending] = useState(false);
  const [form, setForm] = useState({
    name: "",
    city: "",
    address: "",
    founded_year: "",
    legal_entity_type: "Perkumpulan",
    contact_name: "",
    contact_phone: "",
    registration_number: "",
    document_url: "",
  });

  const acceptInvitation = useMutation({
    mutationFn: () => acceptClubInvitation(invitationCode),
    onSuccess: async (result) => {
      toast.success(`Undangan ${result.club_name} berhasil diterima.`);
      await queryClient.invalidateQueries({ queryKey: ["club-memberships", userId] });
      await queryClient.invalidateQueries({ queryKey: ["account-profile"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Undangan tidak dapat diterima."),
  });
  const findVerifiedClub = useMutation({
    mutationFn: () => searchVerifiedClub(clubCode),
    onSuccess: (result) => {
      setVerifiedClub(result);
      setJoinRequestPending(false);
      if (!result) toast.error("IDClub tidak ditemukan atau SSB belum terverifikasi.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Pencarian IDClub gagal."),
  });
  const requestMembership = useMutation({
    mutationFn: () => requestClubMembership(clubCode),
    onSuccess: (result) => {
      if (result.status === "already_member") {
        toast.info("Akun Anda sudah terhubung dengan SSB ini.");
      } else {
        setJoinRequestPending(true);
        toast.success("Permintaan bergabung dikirim untuk ditinjau admin SSB.");
      }
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Permintaan bergabung gagal."),
  });

  const register = useMutation({
    mutationFn: () => {
      if (activationQ.data !== true) {
        throw new Error("Konfirmasi email dan selesaikan onboarding sebelum mendaftarkan SSB.");
      }
      return registerClub({
        name: form.name,
        city: form.city,
        address: form.address,
        founded_year: form.founded_year ? Number(form.founded_year) : null,
        legal_entity_type: form.legal_entity_type,
        contact_name: form.contact_name,
        contact_phone: form.contact_phone,
        registration_number: form.registration_number,
        document_url: form.document_url,
      });
    },
    onSuccess: async () => {
      toast.success("Pendaftaran SSB berhasil dikirim dan masuk antrean verifikasi.");
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["club-memberships", userId] });
      await queryClient.invalidateQueries({ queryKey: ["account-profile"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Pendaftaran gagal disimpan."),
  });

  const uploadFile = async (file: File) => {
    setUploading(true);
    try {
      const path = await uploadClubDocument(file, userId);
      setForm((current) => ({ ...current, document_url: path }));
      toast.success("Dokumen legalitas berhasil diunggah.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unggah dokumen gagal.");
    } finally {
      setUploading(false);
    }
  };

  const canNext = step === 1
    ? !!form.name.trim() && !!form.city.trim()
    : step === 2
      ? !!form.contact_name.trim() && !!form.contact_phone.trim()
      : !!form.registration_number.trim() && !!form.document_url;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Onboarding SSB" title="Bangun Ekosistem SSB BolaID" />
      <div className="mt-4 grid gap-3 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel>
          <SectionTitle eyebrow="SSB sudah terdaftar" title="Gabung ke SSB" />
          <Segmented
            value={joinMethod}
            onChange={(value) => setJoinMethod(value as "invite" | "idclub")}
            options={[
              { value: "invite", label: "Undangan" },
              { value: "idclub", label: "Cari IDClub" },
            ]}
          />
          {joinMethod === "invite" ? (
            <form
              className="mt-4 grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                acceptInvitation.mutate();
              }}
            >
              <p className="text-sm text-muted-foreground">
                Masukkan kode undangan dari admin SSB terverifikasi. Undangan hanya berlaku untuk email akun yang dituju.
              </p>
              <label className="grid gap-1 text-sm font-semibold">
                Kode undangan
                <input
                  required
                  autoComplete="off"
                  value={invitationCode}
                  onChange={(event) => setInvitationCode(event.target.value.trim())}
                  className="h-10 rounded-md border bg-background px-3 font-mono text-sm"
                  placeholder="Tempel kode undangan"
                />
              </label>
              <Btn type="submit" disabled={activationQ.data !== true || acceptInvitation.isPending}>
                <Link2 className="h-4 w-4" />
                {acceptInvitation.isPending ? "Memeriksa undangan…" : "Terima Undangan"}
              </Btn>
            </form>
          ) : (
            <div className="mt-4 grid gap-3">
              <p className="text-sm text-muted-foreground">
                Cari dengan IDClub. Hasil hanya menampilkan SSB yang sudah diverifikasi asosiasi; admin SSB tetap menyetujui permintaan sinkronisasi.
              </p>
              <form
                className="grid gap-2 sm:grid-cols-[1fr_auto]"
                onSubmit={(event) => {
                  event.preventDefault();
                  setVerifiedClub(null);
                  setJoinRequestPending(false);
                  findVerifiedClub.mutate();
                }}
              >
                <label className="grid gap-1 text-sm font-semibold">
                  IDClub
                  <input
                    required
                    autoComplete="off"
                    value={clubCode}
                    onChange={(event) => setClubCode(event.target.value.toUpperCase())}
                    className="h-10 rounded-md border bg-background px-3 font-mono text-sm"
                    placeholder="IDCLUB-XXXXXXXXXXXX"
                  />
                </label>
                <Btn type="submit" className="self-end" variant="outline" disabled={findVerifiedClub.isPending}>
                  <Search className="h-4 w-4" />
                  {findVerifiedClub.isPending ? "Mencari…" : "Cari"}
                </Btn>
              </form>
              {verifiedClub && (
                <div className="rounded-md border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{verifiedClub.name}</p>
                      <p className="text-sm text-muted-foreground">{verifiedClub.city}</p>
                      <p className="mt-1 font-mono text-xs">{verifiedClub.club_code}</p>
                    </div>
                    {joinRequestPending ? (
                      <Pill tone="warning">Menunggu persetujuan admin</Pill>
                    ) : (
                      <Btn
                        size="sm"
                        disabled={activationQ.data !== true || requestMembership.isPending}
                        onClick={() => requestMembership.mutate()}
                      >
                        {requestMembership.isPending ? "Mengirim…" : "Minta Bergabung"}
                      </Btn>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </Panel>
        <Panel className="flex flex-col items-start">
          <SectionTitle eyebrow="SSB belum terdaftar" title="Daftarkan SSB baru" />
          <p className="flex-1 text-sm text-muted-foreground">
            Kirim data dan legalitas klub. SSB baru akan berstatus menunggu verifikasi asosiasi.
          </p>
          <Btn className="mt-4" disabled={activationQ.data !== true} onClick={() => { setStep(1); setOpen(true); }}>
            Daftarkan SSB Baru
          </Btn>
        </Panel>
      </div>
      <Panel className="mt-3">
        <SectionTitle eyebrow="Identitas BolaID" title="Klub tujuan" />
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">BolaID akun pengurus</dt>
            <dd className="mt-1 font-mono font-semibold">
              {profileQ.data?.bola_id ?? (profileQ.isError ? "Gagal dimuat" : "Memuat…")}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Nama SSB tujuan</dt>
            <dd className="mt-1 font-semibold">{form.name.trim() || "Belum ditentukan"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Status klub</dt>
            <dd className="mt-1 font-semibold">Belum terdaftar</dd>
          </div>
        </dl>
      </Panel>
      {activationQ.data !== true && (
        <Panel className="mt-3 border-warning/40 bg-warning/10">
          <p className="text-sm">
            {activationQ.isError
              ? "Status aktivasi akun gagal dimuat."
              : "Konfirmasi email dan selesaikan onboarding sebelum mendaftarkan SSB."}
          </p>
          {activationQ.isError ? (
            <Btn className="mt-3" size="sm" variant="outline" onClick={() => void activationQ.refetch()}>
              Coba lagi
            </Btn>
          ) : (
            <Link to="/activate" className="mt-3 inline-flex text-sm font-semibold underline">
              Lanjutkan aktivasi akun
            </Link>
          )}
        </Panel>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Daftarkan SSB Baru</DialogTitle>
            <DialogDescription>Langkah {step} dari 3</DialogDescription>
          </DialogHeader>

          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium sm:col-span-2">Nama SSB<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
              <label className="text-sm font-medium">Kota/Kabupaten<input required value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
              <label className="text-sm font-medium">Tahun Berdiri<input type="number" min="1900" max={new Date().getFullYear()} value={form.founded_year} onChange={(event) => setForm({ ...form, founded_year: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
              <label className="text-sm font-medium sm:col-span-2">Jenis Badan Hukum<select value={form.legal_entity_type} onChange={(event) => setForm({ ...form, legal_entity_type: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3"><option>Perkumpulan</option><option>Yayasan</option><option>Akta Notaris</option><option>Rekomendasi PSSI</option></select></label>
              <label className="text-sm font-medium sm:col-span-2">Alamat Sekretariat<textarea value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} rows={3} className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3">
              <label className="text-sm font-medium">Nama Penanggung Jawab / Ketua SSB<input required value={form.contact_name} onChange={(event) => setForm({ ...form, contact_name: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
              <label className="text-sm font-medium">Nomor WhatsApp Aktif<input required type="tel" value={form.contact_phone} onChange={(event) => setForm({ ...form, contact_phone: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3">
              <label className="text-sm font-medium">Nomor SK / Akta / Registrasi<input required value={form.registration_number} onChange={(event) => setForm({ ...form, registration_number: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
              <label
                className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-5 text-center"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const file = event.dataTransfer.files[0];
                  if (file) void uploadFile(file);
                }}
              >
                <Upload className="mb-2 h-6 w-6 text-muted-foreground" />
                <span className="text-sm font-medium">{uploading ? "Mengunggah dokumen…" : form.document_url ? "Dokumen siap diunggah" : "Seret atau pilih PDF / foto legalitas"}</span>
                <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadFile(file); }} />
              </label>
            </div>
          )}

          <DialogFooter>
            {step > 1 && <Btn type="button" variant="outline" onClick={() => setStep((current) => current - 1)}>Kembali</Btn>}
            {step < 3 ? (
              <Btn type="button" disabled={!canNext} onClick={() => setStep((current) => current + 1)}>Lanjut</Btn>
            ) : (
              <Btn type="button" disabled={!canNext || activationQ.data !== true || register.isPending} onClick={() => register.mutate()}>{register.isPending ? "Mengirim…" : "Kirim Pendaftaran"}</Btn>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type ClubMembership = {
  club_id: string;
  role: "admin" | "owner" | "coach" | "staff";
  created_at: string;
  clubs: {
    id: string;
    name: string;
    city: string;
    club_code?: string;
    legal_status?: string;
    verified?: boolean;
    rejection_reason?: string | null;
    registration_number?: string | null;
    document_url?: string | null;
  } | null;
};

function ClubDashboard({ memberships, userId }: { memberships: ClubMembership[]; userId: string }) {
  const [selectedClubId, setSelectedClubId] = useState(memberships[0]?.club_id ?? "");
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const membership = memberships.find((item) => item.club_id === selectedClubId) ?? memberships[0];
  const clubId = membership?.club_id ?? "";
  const club = membership?.clubs;
  const queryClient = useQueryClient();
  const [invitedEmail, setInvitedEmail] = useState("");
  const [invitedRole, setInvitedRole] = useState<"admin" | "staff" | "coach">("admin");
  const [invitationToken, setInvitationToken] = useState("");
  const [joinReviewNote, setJoinReviewNote] = useState("");
  const [resubmitOpen, setResubmitOpen] = useState(false);
  const [registrationNumber, setRegistrationNumber] = useState(club?.registration_number ?? "");
  const [resubmitDocumentUrl, setResubmitDocumentUrl] = useState("");
  const [resubmitUploading, setResubmitUploading] = useState(false);
  const canManageMembership =
    membership?.role === "admin" && club?.legal_status === "verified" && club.verified === true;
  const joinRequestsQ = useQuery({
    queryKey: ["club-join-requests", clubId],
    enabled: canManageMembership,
    queryFn: async () => {
      const { data, error } = await (db as any)
        .from("club_join_requests")
        .select("id, requester_user_id, requester_email, requested_role, created_at")
        .eq("club_id", clubId)
        .eq("status", "pending")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ClubJoinRequestRow[];
    },
  });

  const createInvitationM = useMutation({
    mutationFn: () => createClubInvitation(clubId, invitedEmail, invitedRole),
    onSuccess: async (result) => {
      setInvitationToken(result.token);
      setInvitedEmail("");
      await queryClient.invalidateQueries({ queryKey: ["club-invitations", clubId] });
      toast.success("Kode undangan dibuat", {
        description: `Berlaku sampai ${new Date(result.expires_at).toLocaleDateString("id-ID")}. Salin dan kirim ke email yang diundang.`,
      });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Undangan gagal dibuat."),
  });

  const reviewJoinRequestM = useMutation({
    mutationFn: ({ requestId, decision }: { requestId: string; decision: "approved" | "rejected" }) =>
      reviewClubMembershipRequest(requestId, decision, joinReviewNote),
    onSuccess: async (_result, variables) => {
      setJoinReviewNote("");
      toast.success(variables.decision === "approved" ? "Permintaan disetujui." : "Permintaan ditolak.");
      await queryClient.invalidateQueries({ queryKey: ["club-join-requests", clubId] });
      await queryClient.invalidateQueries({ queryKey: ["club-memberships"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Review permintaan gagal."),
  });

  const resubmit = useMutation({
    mutationFn: () => resubmitClubDocs({
      club_id: clubId,
      registration_number: registrationNumber,
      document_url: resubmitDocumentUrl,
    }),
    onSuccess: async () => {
      toast.success("Dokumen perbaikan berhasil dikirim untuk ditinjau kembali.");
      setResubmitOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["club-memberships"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Perbaikan berkas gagal dikirim."),
  });

  const uploadResubmitFile = async (file: File) => {
    setResubmitUploading(true);
    try {
      const path = await uploadClubDocument(file, userId);
      setResubmitDocumentUrl(path);
      toast.success("Dokumen revisi berhasil diunggah.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unggah revisi gagal.");
    } finally {
      setResubmitUploading(false);
    }
  };

  const playersQ = useQuery({
    queryKey: ["ssb-dashboard-players", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await db
        .from("players")
        .select("id, football_id, full_name, team, category, position")
        .eq("club_id", clubId)
        .order("category")
        .order("full_name");
      if (error) throw error;
      return data as {
        id: string;
        football_id: string;
        full_name: string;
        team: string;
        category: string;
        position: string | null;
      }[];
    },
  });
  const coachesQ = useQuery({
    queryKey: ["club-coaches", clubId],
    enabled: !!clubId,
    queryFn: () => fetchClubCoaches(clubId),
  });

  const sessionsQ = useQuery({
    queryKey: ["ssb-dashboard-sessions", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await db
        .from("training_sessions")
        .select("id, title, starts_at, venue, team")
        .eq("club_id", clubId)
        .gte("starts_at", new Date().toISOString())
        .order("starts_at")
        .limit(6);
      if (error) throw error;
      return data as {
        id: string;
        title: string;
        starts_at: string;
        venue: string;
        team: string;
      }[];
    },
  });

  const players = playersQ.data ?? EMPTY_PLAYERS;
  const categories = useMemo(
    () => [...new Set(players.map((player) => player.category))],
    [players],
  );
  const filtered = players.filter(
    (player) =>
      (!category || player.category === category) &&
      (!search.trim() ||
        player.full_name.toLowerCase().includes(search.trim().toLowerCase()) ||
        player.football_id.toLowerCase().includes(search.trim().toLowerCase())),
  );

  return (
    <div>
      <PageHeader
        eyebrow={`${club?.city ?? "SSB"} · ${membership?.role}`}
        title={club?.name ?? "Dashboard SSB"}
      >
        <p className="mt-2 text-sm text-muted-foreground">
          Roster dan sesi hanya menampilkan data klub yang menghubungkan akun Anda.
        </p>
      </PageHeader>

      <Panel className="mb-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">IDClub</dt>
            <dd className="mt-1 font-mono font-semibold">
              {club?.legal_status === "verified" && club.verified
                ? club.club_code ?? "Belum tersedia"
                : "Dapat dicari setelah verifikasi"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Status verifikasi</dt>
            <dd className="mt-1 font-semibold">{club?.legal_status ?? "Belum tersedia"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">BolaID pengurus</dt>
            <dd className="mt-1 font-semibold">Tersedia di Akun & Peran</dd>
          </div>
        </dl>
      </Panel>

      {club?.legal_status === "pending" && (
        <Panel className="mb-4 border-amber-300 bg-amber-50 text-amber-950">
          Pendaftaran SSB Sedang Ditinjau Asosiasi — Berkas legalitas klub Anda sedang dalam antrean verifikasi resmi.
        </Panel>
      )}
      {club?.legal_status === "rejected" && (
        <Panel className="mb-4 border-red-300 bg-red-50 text-red-950">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>Verifikasi Ditolak: {club.rejection_reason || "Berkas memerlukan perbaikan."}</p>
            <Btn variant="outline" onClick={() => setResubmitOpen(true)}>Unggah Perbaikan Berkas</Btn>
          </div>
        </Panel>
      )}
      {club?.legal_status === "verified" && (
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> Terverifikasi resmi asosiasi
        </div>
      )}

      {canManageMembership && (
        <Panel className="mb-4">
          <SectionTitle eyebrow="Akses SSB" title="Undangan & permintaan bergabung" />
          <form
            className="grid gap-3 sm:grid-cols-[1fr_170px_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              setInvitationToken("");
              createInvitationM.mutate();
            }}
          >
            <label className="grid gap-1 text-sm font-semibold">
              Email pengurus yang diundang
              <input
                type="email"
                required
                autoComplete="email"
                value={invitedEmail}
                onChange={(event) => setInvitedEmail(event.target.value)}
                className="h-10 rounded-md border bg-background px-3 text-sm font-normal"
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Peran setelah menerima
              <select
                value={invitedRole}
                onChange={(event) => setInvitedRole(event.target.value as "admin" | "staff" | "coach")}
                className="h-10 rounded-md border bg-background px-3 text-sm font-normal"
              >
                <option value="admin">Admin SSB</option>
                <option value="staff">Staf</option>
                <option value="coach">Pelatih</option>
              </select>
            </label>
            <Btn type="submit" disabled={createInvitationM.isPending}>
              {createInvitationM.isPending ? "Membuat…" : "Buat Undangan"}
            </Btn>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">
            Kode berlaku tujuh hari, hanya dapat digunakan oleh akun dengan email tujuan, dan tampil sekali setelah dibuat.
          </p>
          {invitationToken && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-3">
              <code className="min-w-0 flex-1 break-all text-xs">{invitationToken}</code>
              <Btn
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(invitationToken);
                    toast.success("Kode undangan disalin.");
                  } catch {
                    toast.error("Kode tidak dapat disalin otomatis. Pilih dan salin kodenya.");
                  }
                }}
              >
                Salin Kode
              </Btn>
            </div>
          )}

          <div className="mt-5 border-t pt-4">
            <SectionTitle eyebrow="IDClub" title="Permintaan sinkronisasi akun" />
            <label className="mt-3 grid max-w-xl gap-1 text-sm font-semibold">
              Catatan review (wajib saat menolak)
              <input
                value={joinReviewNote}
                onChange={(event) => setJoinReviewNote(event.target.value)}
                className="h-10 rounded-md border bg-background px-3 text-sm font-normal"
                placeholder="Alasan atau catatan untuk pemohon"
              />
            </label>
            {joinRequestsQ.isLoading ? (
              <p className="mt-3 text-sm text-muted-foreground">Memuat permintaan…</p>
            ) : joinRequestsQ.isError ? (
              <p role="alert" className="mt-3 text-sm text-destructive">Permintaan bergabung gagal dimuat.</p>
            ) : !joinRequestsQ.data?.length ? (
              <p className="mt-3 text-sm text-muted-foreground">Belum ada permintaan bergabung.</p>
            ) : (
              <ul className="mt-3 divide-y">
                {joinRequestsQ.data.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{request.requester_email}</p>
                      <p className="text-xs text-muted-foreground">
                        {request.requested_role === "admin" ? "Admin SSB" : request.requested_role === "coach" ? "Pelatih" : "Staf"}
                        {" · "}{new Date(request.created_at).toLocaleDateString("id-ID")}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Btn
                        size="sm"
                        disabled={reviewJoinRequestM.isPending}
                        onClick={() => reviewJoinRequestM.mutate({ requestId: request.id, decision: "approved" })}
                      >
                        Setujui
                      </Btn>
                      <Btn
                        size="sm"
                        variant="outline"
                        disabled={reviewJoinRequestM.isPending || !joinReviewNote.trim()}
                        onClick={() => reviewJoinRequestM.mutate({ requestId: request.id, decision: "rejected" })}
                      >
                        Tolak
                      </Btn>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      )}

      {memberships.length > 1 && (
        <Segmented
          className="mb-4 max-w-md"
          value={clubId}
          onChange={setSelectedClubId}
          options={memberships.map((item) => ({
            value: item.club_id,
            label: item.clubs?.name ?? "SSB",
          }))}
        />
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Pemain" value={players.length} />
        <Stat label="Kategori" value={categories.length} />
        <Stat label="Sesi mendatang" value={sessionsQ.data?.length ?? 0} />
        <Stat label="Akses Anda" value={membership?.role ?? "—"} />
      </div>

      <section className="mt-5" aria-label="Staf dan pelatih terdaftar">
        <SectionTitle eyebrow="Sumber daya kepelatihan" title="Staf & Pelatih Terdaftar" />
        <Panel className="mt-3 p-0">
          {coachesQ.isLoading ? (
            <p className="p-4 text-sm text-muted-foreground">Memuat staf pelatih…</p>
          ) : coachesQ.isError ? (
            <p className="p-4 text-sm text-destructive">Data staf pelatih gagal dimuat.</p>
          ) : !coachesQ.data?.length ? (
            <p className="p-4 text-sm text-muted-foreground">Belum ada pelatih resmi terdaftar di klub.</p>
          ) : (
            <div className="divide-y">
              {coachesQ.data.map((coach) => (
                <article key={coach.user_id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold">
                    {coach.photo_url ? <img src={coach.photo_url} alt="" className="h-full w-full rounded-full object-cover" /> : coach.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{coach.name}</p>
                    <p className="text-xs text-muted-foreground">KTA: {coach.kta_number ?? "Belum tersedia"} · {coach.apssi_status ?? "draft"}</p>
                    <p className="text-xs text-muted-foreground">Lisensi: {coach.license_level ?? "Belum terdata"} · {coach.license_number ?? "Tanpa nomor sertifikat"} · {coach.license_status ?? "pending"}</p>
                  </div>
                  <Pill tone={coach.harmony_status === "eligible" ? "success" : coach.harmony_status === "pending" ? "warning" : "danger"}>
                    {coach.harmony_status === "eligible" ? "Eligible" : coach.harmony_status === "pending" ? "Menunggu Verifikasi" : "Tidak Eligible"}
                  </Pill>
                  {coach.license_status !== "verified" && (
                    <p className="text-xs text-muted-foreground sm:max-w-56">Pelatih diminta mengunggah berkas sertifikat lisensi di portal pelatih.</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </Panel>
      </section>

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Panel>
          <SectionTitle eyebrow="Jadwal klub" title="Sesi latihan mendatang" />
          {sessionsQ.isLoading && <p className="text-sm text-muted-foreground">Memuat sesi…</p>}
          {sessionsQ.isError && <p className="text-sm text-destructive">Jadwal gagal dimuat.</p>}
          {!sessionsQ.isLoading && !sessionsQ.isError && !sessionsQ.data?.length && (
            <p className="text-sm text-muted-foreground">Belum ada sesi latihan mendatang.</p>
          )}
          <ul className="space-y-2.5">
            {(sessionsQ.data ?? []).map((session) => (
              <li key={session.id} className="rounded-xl border p-3">
                <div className="flex items-center justify-between gap-3">
                  <Pill tone="pitch">{session.team}</Pill>
                  <span className="flex items-center gap-1 text-right font-mono text-xs font-bold">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {new Date(session.starts_at).toLocaleString("id-ID", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
                <p className="mt-2 text-sm font-semibold">{session.title}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" /> {session.venue || "Lokasi belum ditentukan"}
                </p>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="p-0 sm:p-0">
          <div className="p-4 pb-3 sm:p-5 sm:pb-3">
            <SectionTitle eyebrow="Roster tersimpan" title="Pemain klub" />
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama atau Football ID"
                aria-label="Cari pemain klub"
                className="h-10 w-full rounded-full border bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3 sm:px-5">
            {[null, ...categories].map((item) => (
              <button
                key={item ?? "all"}
                onClick={() => setCategory(item)}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold",
                  category === item
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card",
                )}
              >
                {item ?? "Semua"}
              </button>
            ))}
          </div>
          {playersQ.isLoading && (
            <p className="border-t p-5 text-sm text-muted-foreground">Memuat roster…</p>
          )}
          {playersQ.isError && (
            <p className="border-t p-5 text-sm text-destructive">Roster gagal dimuat.</p>
          )}
          {!playersQ.isLoading && !playersQ.isError && !filtered.length && (
            <p className="border-t p-5 text-sm text-muted-foreground">
              Belum ada pemain yang cocok.
            </p>
          )}
          {!!filtered.length && (
            <ul className="divide-y border-t">
              {filtered.map((player) => (
                <li key={player.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{player.full_name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {player.football_id} · {player.team}
                    </p>
                  </div>
                  <Pill>{player.category}</Pill>
                  {player.position && <Pill tone="pitch">{player.position}</Pill>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Dialog open={resubmitOpen} onOpenChange={setResubmitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Unggah Perbaikan Berkas</DialogTitle>
            <DialogDescription>Perbarui nomor registrasi dan dokumen legalitas untuk ditinjau kembali.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <label className="text-sm font-medium">Nomor registrasi baru<input value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
            <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-4 text-center">
              <Upload className="mb-2 h-5 w-5 text-muted-foreground" />
              <span className="text-sm">{resubmitUploading ? "Mengunggah revisi…" : resubmitDocumentUrl ? "Dokumen revisi siap dikirim" : "Pilih PDF / foto dokumen revisi"}</span>
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" disabled={resubmitUploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadResubmitFile(file); }} />
            </label>
          </div>
          <DialogFooter>
            <Btn variant="outline" onClick={() => setResubmitOpen(false)}>Batal</Btn>
            <Btn disabled={!registrationNumber.trim() || !resubmitDocumentUrl || resubmit.isPending} onClick={() => resubmit.mutate()}>{resubmit.isPending ? "Mengirim…" : "Kirim Perbaikan"}</Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
