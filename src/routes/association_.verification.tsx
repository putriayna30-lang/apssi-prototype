import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, Segmented, Stat } from "@/components/kit";
import {
  approveClubVerification,
  approveCoachLicense,
  fetchVerificationQueue,
  rejectClubVerification,
  rejectCoachLicense,
} from "@/lib/association";
import { supabase } from "@/integrations/supabase/client";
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
  component: VerificationPage,
});

type Queue = Awaited<ReturnType<typeof fetchVerificationQueue>>;
type VerificationItem =
  | { kind: "club"; record: Queue["clubs"][number] }
  | { kind: "license"; record: Queue["licenses"][number] };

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

function VerificationPage() {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<"all" | "club" | "license">("all");
  const [rejecting, setRejecting] = useState<VerificationItem | null>(null);
  const [reason, setReason] = useState("");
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
      return status === "verified"
        ? approveCoachLicense(item.record.id)
        : rejectCoachLicense(item.record.id, rejectionReason ?? "");
    },
    onSuccess: (_data, variables) => {
      const title = variables.item.kind === "club"
        ? variables.item.record.name
        : variables.item.record.coach_name;
      toast.success(variables.status === "verified" ? `${title} disetujui` : `${title} ditolak`);
      setRejecting(null);
      setReason("");
      void queryClient.invalidateQueries({ queryKey: ["association-verification-queue"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Verifikasi gagal disimpan."),
  });

  const queue = queueQ.data;
  const items: VerificationItem[] = [
    ...(queue?.clubs ?? []).map((record) => ({ kind: "club" as const, record })),
    ...(queue?.licenses ?? []).map((record) => ({ kind: "license" as const, record })),
  ];
  const shown = items.filter((item) => kind === "all" || item.kind === kind);
  const clubCount = queue?.clubs.length ?? 0;
  const licenseCount = queue?.licenses.length ?? 0;
  const isAdmin = adminQ.data === true;

  return (
    <div>
      <PageHeader eyebrow="Askot PSSI Makassar" title="Verifikasi & Lisensi" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Verifikasi SSB" value={isAdmin ? clubCount : "—"} />
        <Stat label="Lisensi pelatih" value={isAdmin ? licenseCount : "—"} />
        <Stat label="Total antrean" value={isAdmin ? items.length : "—"} sub="perlu ditinjau" />
        <Stat label="Akses" value={isAdmin ? "Regulator" : "Terbatas"} />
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
        <Segmented
          className="sm:flex-1"
          value={kind}
          onChange={setKind}
          options={[
            { value: "all", label: `Semua (${items.length})` },
            { value: "club", label: `SSB (${clubCount})` },
            { value: "license", label: `Lisensi Pelatih (${licenseCount})` },
          ]}
        />
      </div>

      <Panel className="mt-4 p-0 sm:p-0">
        {queueQ.isLoading ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Memuat antrean verifikasi…</p>
        ) : queueQ.isError ? (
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
                  <Pill tone="pitch">{item.kind === "club" ? "SSB" : "Lisensi Pelatih"}</Pill>
                  <div className="min-w-0 flex-1">
                    {item.kind === "club" ? (
                      <>
                        <p className="text-sm font-semibold">{item.record.name}</p>
                        <p className="text-xs text-muted-foreground">{item.record.city || "Kota belum dicantumkan"}</p>
                        <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                          <div><dt className="inline text-muted-foreground">No. registrasi: </dt><dd className="inline">{item.record.registration_number || "Belum dicantumkan"}</dd></div>
                          <div><dt className="inline text-muted-foreground">Diajukan: </dt><dd className="inline">{formatDate(item.record.created_at)}</dd></div>
                        </dl>
                        {item.record.document_url && (
                          <a href={item.record.document_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary underline">
                            Buka dokumen <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold">{item.record.coach_name}</p>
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
                    )}
                  </div>
                  <Pill tone="warning">Menunggu</Pill>
                </div>
                <div className="flex justify-end gap-2">
                  <Btn size="sm" variant="outline" disabled={review.isPending} onClick={() => { setReason(""); setRejecting(item); }}>
                    <X className="h-3.5 w-3.5" /> Tolak
                  </Btn>
                  <Btn size="sm" disabled={review.isPending} onClick={() => review.mutate({ item, status: "verified" })}>
                    <Check className="h-3.5 w-3.5" /> Setujui
                  </Btn>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
        </>
      )}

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
    </div>
  );
}
