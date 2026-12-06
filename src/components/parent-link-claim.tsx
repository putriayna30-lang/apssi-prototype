import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Clock3, Link2, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Btn, Panel, Pill, SectionTitle } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type ParentLinkClaimRow = {
  claim_id: string;
  player_id: string;
  player_name: string;
  football_id: string;
  category: string;
  club_id: string;
  club_name: string;
  status: "pending" | "approved" | "rejected";
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
};

export function ParentLinkClaimDialog({
  userId,
  triggerLabel = "Tautkan Anak Lain",
  children,
}: {
  userId: string;
  triggerLabel?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const eligibilityQ = useAccountLinkEligibility(userId);
  if (eligibilityQ.data !== true) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children ?? (
          <Btn type="button" variant="signal" size="sm">
            <Plus className="h-4 w-4" /> {triggerLabel}
          </Btn>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-3xl border-0 bg-transparent p-0 shadow-none">
        <DialogHeader className="sr-only">
          <DialogTitle>Tautkan profil anak</DialogTitle>
          <DialogDescription>Ajukan penautan anak menggunakan Football ID dan tanggal lahir.</DialogDescription>
        </DialogHeader>
        <ParentLinkClaim userId={userId} />
      </DialogContent>
    </Dialog>
  );
}

export function ParentLinkClaim({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [footballId, setFootballId] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const eligibilityQ = useAccountLinkEligibility(userId);
  const claimsQ = useQuery({
    queryKey: ["parent-link-claims", userId],
    enabled: eligibilityQ.data === true,
    refetchInterval: (query) =>
      query.state.data?.some((claim) => claim.status === "pending") ? 5_000 : false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_parent_link_claims");
      if (error) throw error;
      return (data ?? []) as ParentLinkClaimRow[];
    },
  });
  const requestClaim = useMutation({
    mutationFn: async ({ footballId, birthDate }: { footballId: string; birthDate: string }) => {
      const { data, error } = await supabase.rpc("request_parent_link_claim", {
        p_football_id: footballId.trim().toUpperCase(),
        p_birth_date: birthDate,
      });
      if (error) throw error;
      return data as { status: "pending" | "linked"; claim_id?: string };
    },
    onSuccess: async (result) => {
      setFootballId("");
      setBirthDate("");
      await queryClient.invalidateQueries({ queryKey: ["parent-link-claims", userId] });
      if (result.status === "linked") {
        toast.success("Akun wali sudah tertaut ke pemain ini.");
      } else {
        toast.success("Permintaan tautan dikirim", {
          description: "Admin SSB akan memeriksa identitas sebelum akses data anak dibuka.",
        });
      }
    },
    onError: (error: Error) => toast.error(error.message || "Permintaan tautan gagal dikirim."),
  });

  useEffect(() => {
    if (!claimsQ.data?.some((claim) => claim.status === "approved")) return;
    void queryClient.invalidateQueries({ queryKey: ["player-links", userId, "parent"] });
    toast.success("Anak tertaut. Rapor, latihan, dan persetujuan scouting kini tersedia.");
  }, [claimsQ.data, queryClient, userId]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    requestClaim.mutate({ footballId, birthDate });
  }

  if (eligibilityQ.data !== true) {
    return (
      <Panel>
        <SectionTitle eyebrow="Status akun" title="Penautan belum tersedia" />
        <p className="text-sm text-muted-foreground">
          Penautan profil pemain tersedia setelah akun aktif. Permintaan tetap menunggu persetujuan
          admin SSB terkait.
        </p>
        {eligibilityQ.isError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            Status verifikasi gagal diperiksa. Coba muat ulang halaman.
          </p>
        )}
      </Panel>
    );
  }

  return (
    <Panel>
      <SectionTitle eyebrow="Verifikasi akun wali" title="Tautkan anak" />
      <div className="mb-4 rounded-lg border border-primary/20 bg-primary/[0.04] p-3 text-sm">
        <p className="font-semibold">Sebelum mengajukan</p>
        <p className="mt-1 text-muted-foreground">
          Football ID tertera pada Football Passport anak atau kartu pemain resmi dari SSB. Tanggal
          lahir sesuai Akta/Kartu Keluarga digunakan sebagai kunci pengaman untuk mencocokkan data
          sebelum admin SSB memverifikasi penautan; tanggal lahir tidak disimpan.
        </p>
      </div>
      <form
        id="parent-link-claim-form"
        ref={formRef}
        onSubmit={submit}
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <label className="grid gap-1 text-sm font-semibold">
          Football ID
          <input
            name="footballId"
            required
            autoComplete="off"
            maxLength={40}
            value={footballId}
            onChange={(event) => setFootballId(event.target.value.toUpperCase())}
            placeholder="IDN-FB-2012-XXXXXX"
            className="h-10 rounded-lg border bg-background px-3 font-mono text-sm"
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Tanggal lahir
          <input
            name="birthDate"
            type="date"
            required
            value={birthDate}
            onChange={(event) => setBirthDate(event.target.value)}
            max={new Date().toISOString().slice(0, 10)}
            className="h-10 rounded-lg border bg-background px-3 text-sm"
          />
        </label>
        <Btn type="submit" disabled={requestClaim.isPending}>
          <Link2 className="h-4 w-4" />
          {requestClaim.isPending ? "Mengirim…" : "Kirim permintaan"}
        </Btn>
      </form>
      {claimsQ.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Status permintaan gagal dimuat.
        </p>
      )}
      {claimsQ.data && claimsQ.data.length > 0 && (
        <section className="mt-5 border-t pt-4" aria-label="Riwayat pengajuan penautan anak">
          <SectionTitle eyebrow="Status verifikasi" title="Riwayat Pengajuan" />
          <ul className="mt-2 space-y-3">
          {claimsQ.data.map((claim) => (
            <li key={claim.claim_id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold">{claim.player_name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {claim.football_id} · {claim.category} · {claim.club_name}
                  </p>
                </div>
                {claim.status === "pending" ? (
                  <Pill tone="warning">
                    <Clock3 className="mr-1 h-3.5 w-3.5" /> Menunggu Pemeriksaan Admin SSB {claim.club_name}
                  </Pill>
                ) : claim.status === "approved" ? (
                  <Pill tone="success">
                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Tautan Aktif
                  </Pill>
                ) : (
                  <Pill tone="danger">Permintaan Ditolak</Pill>
                )}
              </div>
              {claim.status === "pending" ? (
                <div className="mt-2 space-y-1">
                  <p className="text-xs text-muted-foreground">
                    Admin SSB Anda sedang mencocokkan data dengan buku induk siswa.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Pengajuan penautan anak {claim.player_name} ({claim.football_id}) sedang ditinjau
                    oleh Admin SSB {claim.club_name}. Kendali privasi, izin scouting, dan media akan
                    aktif otomatis setelah disetujui.
                  </p>
                </div>
              ) : claim.status === "approved" ? (
                <Link to="/parent" className="mt-3 inline-flex text-xs font-bold text-primary underline">
                  Buka Beranda Anak
                </Link>
              ) : (
                <div className="mt-2">
                  <p className="text-xs text-muted-foreground">
                    {claim.review_note || "Data belum dapat diverifikasi. Periksa kembali informasi yang dimasukkan."}
                  </p>
                  <Btn
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() => {
                      setFootballId(claim.football_id);
                      formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Ajukan Ulang
                  </Btn>
                </div>
              )}
            </li>
          ))}
          </ul>
        </section>
      )}
    </Panel>
  );
}

type AccountLinkEligibilityClient = {
  rpc: (
    functionName: string,
    args: Record<string, never>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

function useAccountLinkEligibility(userId: string) {
  return useQuery({
    queryKey: ["account-link-eligibility", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as AccountLinkEligibilityClient).rpc(
        "can_link_account_entities",
        {},
      );
      if (error) throw error;
      return data === true;
    },
  });
}
