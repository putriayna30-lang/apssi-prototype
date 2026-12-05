import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  BadgeCheck,
  CalendarDays,
  Clock,
  MapPin,
  TrendingUp,
  Wallet,
  Lock,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Avatar,
  Btn,
  Meter,
  Panel,
  PageHeader,
  Pill,
  SectionTitle,
  Switch,
} from "@/components/kit";
import { children, parentMessages, rupiah } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { ParentLinkClaim } from "@/components/parent-link-claim";
import { initials } from "@/lib/player-record";
import { dispatchNotification } from "@/lib/notifications.service";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getParentScoutContactRequests,
  respondScoutContact,
  updateParentScoutingConsent,
  type ParentScoutContactRequest,
} from "@/lib/scout";
import {
  DemoNotice,
  JourneyPanel,
  RaportPanel,
  RecordStats,
  MatchEvaluationPanel,
  CertificatePanel,
  UpcomingSessions,
  useLinkedPlayers,
  usePlayerRecord,
  useSessionUserId,
} from "@/components/player-record";

const db = supabase;

export const Route = createFileRoute("/parent")({
  head: () => ({
    meta: [
      { title: "Dashboard Orang Tua · BolaID" },
      {
        name: "description",
        content:
          "Pantau jadwal latihan, pertandingan, perkembangan, pembayaran, dan izin data anak Anda.",
      },
      { property: "og:title", content: "Dashboard Orang Tua · BolaID" },
      {
        property: "og:description",
        content: "Bukan hanya berapa gol — lihat bagaimana anak Anda berkembang.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ParentPage,
});

const consentItems = [
  {
    field: "scouting_allowed",
    title: "Izinkan scouting",
    desc: "Akademi & scout terverifikasi dapat menemukan profil anak.",
  },
  {
    field: "media_allowed",
    title: "Foto & media",
    desc: "Foto dan video dapat dibagikan untuk kegiatan sepak bola.",
  },
  {
    field: "medical_share_allowed",
    title: "Data medis",
    desc: "Dibagikan hanya kepada pihak berwenang saat diperlukan.",
  },
] as const;

type ConsentField = (typeof consentItems)[number]["field"];
type Consent = Record<ConsentField, boolean>;
const defaultConsent: Consent = {
  scouting_allowed: false,
  media_allowed: true,
  medical_share_allowed: true,
};

function ParentPage() {
  const uid = useSessionUserId();
  const links = useLinkedPlayers(uid, "parent");
  const kids = links.data ?? [];
  if (uid === undefined || links.isLoading) {
    return <p className="text-sm text-muted-foreground">Memuat data anak…</p>;
  }
  if (links.isError) {
    return (
      <p className="text-sm text-destructive">Data anak gagal dimuat. Coba muat ulang halaman.</p>
    );
  }
  if (kids.length > 0 && uid) return <RealParent kids={kids} parentId={uid} />;
  if (!uid) {
    return (
      <div>
        <DemoNotice signedIn={false} who="anak" />
        <DemoParentPage />
      </div>
    );
  }
  return (
    <div>
      <PageHeader eyebrow="Portal orang tua" title="Belum ada anak tertaut" />
      <ParentLinkClaim userId={uid} />
    </div>
  );
}

function RealParent({
  kids,
  parentId,
}: {
  kids: { id: string; full_name: string; category: string; team: string }[];
  parentId: string;
}) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState(kids[0]!.id);
  const [scoutingConsentConfirmation, setScoutingConsentConfirmation] = useState<boolean | null>(
    null,
  );
  const [responseTarget, setResponseTarget] = useState<{
    request: ParentScoutContactRequest;
    status: "approved" | "rejected";
  } | null>(null);
  const [guardianNotes, setGuardianNotes] = useState("");
  const child = kids.find((item) => item.id === selected) ?? kids[0]!;
  const rec = usePlayerRecord(child.id);
  const consentQ = useQuery({
    queryKey: ["player-consent", child.id],
    queryFn: async () => {
      const { data, error } = await db
        .from("player_consents")
        .select("scouting_allowed, media_allowed, medical_share_allowed")
        .eq("player_id", child.id)
        .maybeSingle();
      if (error) throw error;
      return data ?? defaultConsent;
    },
  });
  const scoutingRequestsQ = useQuery({
    queryKey: ["parent-scout-contact-requests", child.id],
    queryFn: () => getParentScoutContactRequests(child.id),
  });
  useEffect(() => {
    for (const request of scoutingRequestsQ.data ?? []) {
      if (request.status !== "pending") continue;
      void dispatchNotification({
        recipientUserId: parentId,
        type: "NOTIF_SCOUT_CONTACT_REQUEST",
        title: "Permintaan kontak pencari bakat",
        message: `${request.scout_name} meminta kontak wali terkait ${request.purpose}.`,
        actionUrl: "/parent",
        metadata: { source_id: request.request_id },
      }).catch(() => undefined);
    }
  }, [parentId, scoutingRequestsQ.data]);
  const invoicesQ = useQuery({
    queryKey: ["parent-invoices", child.id],
    queryFn: async () => {
      const { data, error } = await db
        .from("invoices")
        .select("id, title, category, amount, due_date, status, notes, created_at")
        .eq("player_id", child.id)
        .neq("status", "cancelled")
        .order("due_date", { ascending: true });
      if (error) throw error;
      return (data ?? []).map((invoice) => ({
        ...invoice,
        amount: Number(invoice.amount),
      })) as any[];
    },
  });
  const confirmPayment = useMutation({
    mutationFn: async (invoice: any) => {
      const { error } = await (db as any).rpc("record_invoice_payment", {
        p_invoice_id: invoice.id,
        p_amount: Number(invoice.amount),
        p_payment_method: "transfer",
        p_payment_date: new Date().toISOString(),
        p_proof_url: null,
        p_notes: "Konfirmasi pembayaran oleh orang tua",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Konfirmasi pembayaran dikirim");
      void queryClient.invalidateQueries({ queryKey: ["parent-invoices", child.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const saveConsent = useMutation({
    mutationFn: async ({ field, value }: { field: ConsentField; value: boolean }) => {
      if (field === "scouting_allowed") {
        await updateParentScoutingConsent(child.id, parentId, value);
      } else {
        const { error } = await db.from("player_consents").upsert(
          {
            player_id: child.id,
            parent_id: parentId,
            [field]: value,
            updated_at: new Date().toISOString(),
          } as { player_id: string; parent_id: string; updated_at: string } & Partial<
            Record<ConsentField, boolean>
          >,
          { onConflict: "player_id" },
        );
        if (error) throw error;
      }
      return { field, value };
    },
    onSuccess: ({ field, value }) => {
      const label = consentItems.find((item) => item.field === field)?.title ?? "Izin";
      toast.success(`${label} ${value ? "diizinkan" : "dimatikan"}`);
      if (field === "scouting_allowed") setScoutingConsentConfirmation(null);
      void queryClient.invalidateQueries({ queryKey: ["player-consent", child.id] });
      void queryClient.invalidateQueries({ queryKey: ["player-consent-audit", child.id] });
    },
    onError: () => toast.error("Izin gagal disimpan. Coba lagi."),
  });
  const respondToScout = useMutation({
    mutationFn: ({
      requestId,
      status,
      note,
    }: {
      requestId: string;
      status: "approved" | "rejected";
      note: string;
    }) => respondScoutContact(requestId, status, note),
    onSuccess: (_result, variables) => {
      setResponseTarget(null);
      setGuardianNotes("");
      toast.success(
        variables.status === "approved"
          ? "Kontak disetujui untuk scout terverifikasi"
          : "Permohonan ditolak",
      );
      void queryClient.invalidateQueries({ queryKey: ["parent-scout-contact-requests", child.id] });
      void queryClient.invalidateQueries({ queryKey: ["scouting-talent-pool"] });
      void queryClient.invalidateQueries({ queryKey: ["scout-contact-requests"] });
    },
    onError: () =>
      toast.error(
        "Respons gagal disimpan. Permohonan mungkin sudah dijawab atau scout tidak lagi terverifikasi.",
      ),
  });
  return (
    <div>
      <PageHeader eyebrow="Portal orang tua" title="Perkembangan anak">
        <Link
          to="/parent/claim"
          className="mt-2 inline-flex text-sm font-semibold text-primary underline"
        >
          Tautkan anak lain
        </Link>
      </PageHeader>
      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {kids.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelected(c.id)}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-full border py-1.5 pl-1.5 pr-4 transition-colors",
              c.id === selected ? "border-pitch bg-pitch text-pitch-foreground" : "bg-card",
            )}
          >
            <Avatar
              initials={initials(c.full_name)}
              tone={c.id === selected ? "signal" : "muted"}
              className="h-8 w-8 text-xs"
            />
            <span className="text-left">
              <span className="block text-sm font-bold leading-tight">{c.full_name}</span>
              <span className="block text-[11px] leading-tight opacity-70">
                {c.category} · {c.team}
              </span>
            </span>
          </button>
        ))}
      </div>
      {rec.data?.player.clubs?.verified && (
        <Pill tone="success" className="mb-4">
          <BadgeCheck className="h-3.5 w-3.5" /> SSB Terverifikasi Asosiasi
        </Pill>
      )}
      <Panel className="mb-4">
        <SectionTitle
          eyebrow="Privasi & persetujuan"
          title={`Kendali data ${child.full_name}`}
          action={<Lock className="h-4 w-4 text-muted-foreground" />}
        />
        {consentQ.isLoading && <p className="text-sm text-muted-foreground">Memuat izin…</p>}
        {consentQ.isError && <p className="text-sm text-destructive">Status izin gagal dimuat.</p>}
        {consentQ.data && (
          <ul className="divide-y">
            {consentItems.map((item) => (
              <li key={item.field} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="text-xs leading-snug text-muted-foreground">{item.desc}</p>
                  {saveConsent.isPending && saveConsent.variables?.field === item.field && (
                    <p role="status" className="mt-1 text-xs text-primary">
                      Menyimpan…
                    </p>
                  )}
                </div>
                <Switch
                  label={item.title}
                  checked={consentQ.data[item.field]}
                  disabled={saveConsent.isPending}
                  onChange={(value) => {
                    if (item.field === "scouting_allowed") setScoutingConsentConfirmation(value);
                    else saveConsent.mutate({ field: item.field, value });
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel className="mb-4">
        <SectionTitle eyebrow="Persetujuan wali" title="Permohonan Pemandu Bakat" />
        {scoutingRequestsQ.isLoading && (
          <p className="text-sm text-muted-foreground">Memuat permohonan…</p>
        )}
        {scoutingRequestsQ.isError && (
          <p className="text-sm text-destructive">Permohonan scouting gagal dimuat.</p>
        )}
        {scoutingRequestsQ.data && (
          <ul className="divide-y">
            {scoutingRequestsQ.data.map((request) => {
              const status =
                request.status === "pending"
                  ? { label: "Menunggu persetujuan", tone: "warning" as const }
                  : request.status === "approved"
                    ? { label: "Disetujui", tone: "success" as const }
                    : { label: "Ditolak", tone: "danger" as const };
              return (
                <li key={request.request_id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{request.scout_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {request.scout_organization}
                        {request.scout_license_number
                          ? ` · Lisensi ${request.scout_license_number}`
                          : ""}
                      </p>
                      <p className="mt-2 text-sm font-semibold">{request.purpose}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Diajukan{" "}
                        {new Date(request.created_at).toLocaleDateString("id-ID", {
                          dateStyle: "medium",
                        })}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {request.scout_verified && <Pill tone="success">Scout terverifikasi</Pill>}
                      <Pill tone={status.tone}>{status.label}</Pill>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm">{request.message}</p>
                  {request.status === "pending" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Btn
                        size="sm"
                        disabled={!request.scout_verified || respondToScout.isPending}
                        onClick={() => {
                          setGuardianNotes("");
                          setResponseTarget({ request, status: "approved" });
                        }}
                      >
                        Setujui Kontak
                      </Btn>
                      <Btn
                        size="sm"
                        variant="outline"
                        disabled={respondToScout.isPending}
                        onClick={() => {
                          setGuardianNotes("");
                          setResponseTarget({ request, status: "rejected" });
                        }}
                      >
                        Tolak
                      </Btn>
                    </div>
                  )}
                </li>
              );
            })}
            {!scoutingRequestsQ.data.length && (
              <li className="py-2 text-sm text-muted-foreground">
                Belum ada permohonan dari pemandu bakat.
              </li>
            )}
          </ul>
        )}
      </Panel>
      <Panel className="mb-4">
        <SectionTitle eyebrow="Keuangan" title="Tagihan anak" />
        {invoicesQ.isLoading && <p className="text-sm text-muted-foreground">Memuat tagihan…</p>}
        {invoicesQ.isError && <p className="text-sm text-destructive">Tagihan gagal dimuat.</p>}
        {invoicesQ.data && (
          <ul className="divide-y">
            {invoicesQ.data.map((invoice: any) => {
              const overdue =
                invoice.status === "pending" &&
                new Date(`${invoice.due_date}T23:59:59`) < new Date();
              return (
                <li key={invoice.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{invoice.title}</p>
                    <p className="text-xs text-muted-foreground">
                      Rp{Number(invoice.amount).toLocaleString("id-ID")} · Jatuh tempo{" "}
                      {new Date(`${invoice.due_date}T00:00:00`).toLocaleDateString("id-ID")}
                    </p>
                    {invoice.category === "denda_kartu" && (
                      <p className="mt-1 text-xs font-semibold text-destructive">
                        Denda Kartu Pertandingan (Wajib lunas sebelum laga berikutnya)
                      </p>
                    )}
                  </div>
                  {invoice.category === "denda_kartu" && invoice.status === "pending" && (
                    <Link
                      to="/payments"
                      search={{ invoiceId: invoice.id }}
                      className="inline-flex h-9 items-center justify-center rounded-lg border px-3 text-xs font-semibold hover:bg-muted"
                    >
                      Bayar Denda
                    </Link>
                  )}
                  {invoice.status === "paid" ? (
                    <Pill tone="success">Lunas</Pill>
                  ) : overdue ? (
                    <>
                      <Pill tone="danger">Jatuh Tempo</Pill>
                      <Btn
                        size="sm"
                        variant="signal"
                        disabled={confirmPayment.isPending}
                        onClick={() => confirmPayment.mutate(invoice)}
                      >
                        Konfirmasi Bayar
                      </Btn>
                    </>
                  ) : (
                    <>
                      <Pill tone="warning">Menunggu Pembayaran</Pill>
                      <Btn
                        size="sm"
                        variant="outline"
                        disabled={confirmPayment.isPending}
                        onClick={() => confirmPayment.mutate(invoice)}
                      >
                        Konfirmasi Bayar
                      </Btn>
                    </>
                  )}
                </li>
              );
            })}
            {!invoicesQ.data.length && (
              <p className="text-sm text-muted-foreground">Tidak ada tagihan aktif.</p>
            )}
          </ul>
        )}
      </Panel>
      {rec.isLoading && <p className="text-sm text-muted-foreground">Memuat data anak…</p>}
      {rec.isError && (
        <p className="text-sm text-destructive">Data perkembangan anak gagal dimuat.</p>
      )}
      {rec.data && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
          <div className="space-y-4">
            <RecordStats rec={rec.data} />
            <MatchEvaluationPanel rec={rec.data} />
            <CertificatePanel rec={rec.data} />
            <RaportPanel rec={rec.data} />
          </div>
          <div className="space-y-4">
            <UpcomingSessions rec={rec.data} />
            <JourneyPanel rec={rec.data} />
          </div>
        </div>
      )}

      <Dialog
        open={scoutingConsentConfirmation !== null}
        onOpenChange={(open) => !open && setScoutingConsentConfirmation(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {scoutingConsentConfirmation ? "Izinkan pemantauan bakat?" : "Matikan izin scouting?"}
            </DialogTitle>
            <DialogDescription>
              {scoutingConsentConfirmation
                ? "Scout terverifikasi hanya dapat melihat profil ringkas dengan inisial dan ID termasking. Nama lengkap serta kontak anak tidak dibagikan. Izin dapat dicabut kapan saja."
                : "Profil anak tidak lagi muncul di pencarian scouting setelah izin dimatikan."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Btn
              type="button"
              variant="outline"
              onClick={() => setScoutingConsentConfirmation(null)}
            >
              Batal
            </Btn>
            <Btn
              type="button"
              disabled={saveConsent.isPending}
              onClick={() => {
                if (scoutingConsentConfirmation !== null) {
                  saveConsent.mutate({
                    field: "scouting_allowed",
                    value: scoutingConsentConfirmation,
                  });
                }
              }}
            >
              {saveConsent.isPending ? "Menyimpan…" : "Konfirmasi pilihan"}
            </Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={responseTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setResponseTarget(null);
            setGuardianNotes("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {responseTarget?.status === "approved"
                ? "Setujui permohonan kontak?"
                : "Tolak permohonan kontak?"}
            </DialogTitle>
            <DialogDescription>
              {responseTarget?.status === "approved"
                ? "Email resmi akun wali akan dibagikan hanya kepada scout yang masih terverifikasi. Kontak anak tidak dibagikan."
                : "Permohonan ditolak dan email akun wali tidak akan dibagikan."}
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm font-semibold">
            {responseTarget?.request.scout_name} · {responseTarget?.request.purpose}
          </p>
          <label className="block text-sm font-semibold" htmlFor="guardian-scout-notes">
            Catatan wali (opsional)
            <textarea
              id="guardian-scout-notes"
              value={guardianNotes}
              maxLength={1000}
              onChange={(event) => setGuardianNotes(event.target.value)}
              placeholder="Catatan umum. Kontak akun wali dibagikan terpisah jika disetujui."
              className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3 text-sm font-normal"
            />
          </label>
          <DialogFooter>
            <Btn type="button" variant="outline" onClick={() => setResponseTarget(null)}>
              Batal
            </Btn>
            <Btn
              type="button"
              variant={responseTarget?.status === "rejected" ? "outline" : "primary"}
              disabled={!responseTarget || respondToScout.isPending}
              onClick={() =>
                responseTarget &&
                respondToScout.mutate({
                  requestId: responseTarget.request.request_id,
                  status: responseTarget.status,
                  note: guardianNotes.trim(),
                })
              }
            >
              {respondToScout.isPending
                ? "Menyimpan…"
                : responseTarget?.status === "approved"
                  ? "Setujui Kontak"
                  : "Tolak Permohonan"}
            </Btn>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DemoParentPage() {
  const [childId, setChildId] = useState<string>("rizky");
  const [paid, setPaid] = useState<Record<string, boolean>>({});
  const child = children.find((c) => c.id === childId) ?? children[0];
  if (!child) return null;
  const isPaid = child.invoice.status === "paid" || paid[child.id];

  return (
    <div>
      <PageHeader eyebrow="Rabu, 11 November" title="Halo, Bu Sari 👋" />

      {/* Child switcher */}
      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {children.map((c) => (
          <button
            key={c.id}
            onClick={() => setChildId(c.id)}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-full border py-1.5 pl-1.5 pr-4 transition-colors",
              c.id === childId ? "border-pitch bg-pitch text-pitch-foreground" : "bg-card",
            )}
          >
            <Avatar
              initials={c.initials}
              tone={c.id === childId ? "signal" : "muted"}
              className="h-8 w-8 text-xs"
            />
            <span className="text-left">
              <span className="block text-sm font-bold leading-tight">{c.name}</span>
              <span
                className={cn(
                  "block text-[11px] leading-tight",
                  c.id === childId ? "text-pitch-foreground/70" : "text-muted-foreground",
                )}
              >
                {c.category} · {c.org}
              </span>
            </span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          {/* Today */}
          <div
            key={child.id}
            className="pitch-stripes rounded-3xl p-5 text-pitch-foreground shadow-lift animate-rise"
          >
            <div className="flex items-center justify-between">
              <Pill tone="signal">Latihan hari ini</Pill>
              <span className="font-mono text-2xl font-bold">{child.training.time}</span>
            </div>
            <p className="mt-4 font-display text-xl font-bold">{child.training.coach}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-pitch-foreground/75">
              <MapPin className="h-4 w-4" /> {child.training.place}
            </p>
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-pitch-foreground/10 p-3">
              <CalendarDays className="h-5 w-5 shrink-0 text-signal" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] uppercase tracking-wider text-pitch-muted">
                  Pertandingan berikutnya
                </p>
                <p className="truncate text-sm font-semibold">vs {child.match.opp}</p>
                <p className="truncate text-xs text-pitch-foreground/70">
                  {child.match.day} · {child.match.time} · {child.match.venue}
                </p>
              </div>
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3">
            <Panel className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Kehadiran
              </p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular">
                {child.attendance}%
              </p>
              <Meter value={child.attendance} className="mt-2" />
            </Panel>
            <Panel className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Skor perkembangan
              </p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular">
                {child.devScore.toFixed(1)}
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-success">
                <TrendingUp className="h-3.5 w-3.5" /> +{child.devTrend} dari kuartal lalu
              </p>
            </Panel>
          </div>

          {/* Payment */}
          <Panel className={cn(!isPaid && "border-warning/40")}>
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                  isPaid ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
                )}
              >
                {isPaid ? <CheckCircle2 className="h-5 w-5" /> : <Wallet className="h-5 w-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{child.invoice.label}</p>
                <p className="text-xs text-muted-foreground">
                  {rupiah(child.invoice.amount)} ·{" "}
                  {isPaid ? "Lunas" : `Jatuh tempo ${child.invoice.due}`}
                </p>
              </div>
              {isPaid ? (
                <Pill tone="success">Lunas</Pill>
              ) : (
                <Btn
                  variant="signal"
                  size="sm"
                  onClick={() => {
                    setPaid((p) => ({ ...p, [child.id]: true }));
                    toast.success("Pembayaran berhasil", {
                      description: `${child.invoice.label} — ${rupiah(child.invoice.amount)}`,
                    });
                  }}
                >
                  Bayar
                </Btn>
              )}
            </div>
          </Panel>

          <Link
            to="/player"
            className="flex items-center justify-between rounded-2xl border bg-card p-4 shadow-card transition-colors hover:bg-muted"
          >
            <span>
              <span className="block text-sm font-bold">Buka Football Passport {child.name}</span>
              <span className="block text-xs text-muted-foreground">
                Journey, perkembangan & sertifikat
              </span>
            </span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </Link>
        </div>

        <div className="space-y-4">
          {/* Messages */}
          <Panel>
            <SectionTitle eyebrow="Komunikasi" title="Pesan terbaru" />
            <ul className="space-y-3">
              {parentMessages.map((m) => (
                <li key={m.text} className="flex gap-3">
                  <Avatar
                    initials={m.from
                      .split(" ")
                      .map((w) => w[0])
                      .join("")
                      .slice(0, 2)}
                    tone="muted"
                    className="h-9 w-9 text-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-sm font-bold">{m.from}</p>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{m.time}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{m.role}</p>
                    <p className="mt-1 text-sm leading-snug">{m.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel>
            <SectionTitle eyebrow="Privasi & persetujuan" title="Kelola izin anak" />
            <p className="text-sm text-muted-foreground">
              Mode contoh tidak menyimpan izin. Tautkan anak ke akun ini untuk mengelola persetujuan
              nyata.
            </p>
            <Link
              to="/parent/consent"
              className="mt-3 inline-block text-sm font-semibold underline"
            >
              Buka pengaturan izin
            </Link>
          </Panel>

          <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" /> Diperbarui 2 menit lalu
          </p>
        </div>
      </div>
    </div>
  );
}
