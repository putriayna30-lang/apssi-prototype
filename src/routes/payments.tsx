import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, Landmark, QrCode, Receipt, Upload, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Segmented } from "@/components/kit";
import { parentInvoices, paymentHistory } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useLinkedPlayers, useSessionUserId } from "@/components/player-record";
import {
  calculatePaymentOverview,
  fetchInvoicePayments,
  fetchParentInvoices,
  formatRupiah,
  generatePaymentReference,
  submitInvoicePayment,
  type ParentInvoice,
  type PaymentMethod,
} from "@/lib/finance";

export const Route = createFileRoute("/payments")({
  validateSearch: (search: Record<string, unknown>) => ({
    invoiceId: typeof search["invoiceId"] === "string" ? search["invoiceId"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Tagihan & Pembayaran · BolaID" },
      {
        name: "description",
        content:
          "Bayar iuran SSB dan biaya turnamen anak lewat QRIS, virtual account, atau e-wallet.",
      },
      { property: "og:title", content: "Tagihan & Pembayaran · BolaID" },
      { property: "og:description", content: "Semua tagihan sepak bola anak dalam satu tempat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PaymentsPage,
});

const db = supabase;
const methods: { id: PaymentMethod; label: string; icon: typeof QrCode }[] = [
  { id: "qris", label: "QRIS", icon: QrCode },
  { id: "transfer", label: "Transfer / VA", icon: Landmark },
];
const bankOptions = ["BCA", "Mandiri", "BRI"] as const;
const categoryLabels: Record<string, string> = {
  spp: "SPP",
  tournament: "Turnamen",
  kit: "Perlengkapan",
  registration: "Pendaftaran",
  denda_kartu: "Denda kartu",
  other: "Lainnya",
};

const previewInvoices: ParentInvoice[] = parentInvoices.map((invoice, index) => ({
  id: invoice.id,
  player_id: `demo-player-${invoice.child}`,
  club_id: "demo-club",
  title: invoice.label,
  category: index === 1 ? "tournament" : "spp",
  amount: invoice.amount,
  due_date: invoice.due === "30 Nov" ? "2026-11-30" : "2026-11-15",
  status: invoice.status === "paid" ? "paid" : "pending",
  notes: null,
  created_at: "2026-11-01T00:00:00.000Z",
  player: {
    id: `demo-player-${invoice.child}`,
    full_name: invoice.child,
    team: index === 2 ? "U8" : "U10",
    clubs: { name: "SSB Garuda Muda" },
  },
}));
const emptyInvoices: ParentInvoice[] = [];

const dateLabel = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const paymentMethodLabel = (value: string) =>
  value === "qris" ? "QRIS" : value === "transfer" ? "Transfer bank" : "Tunai";

function PaymentsPage() {
  const search = Route.useSearch();
  const userId = useSessionUserId();
  const linkedPlayers = useLinkedPlayers(userId, "parent");
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"active" | "history">("active");
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("qris");
  const [bank, setBank] = useState<(typeof bankOptions)[number]>("BCA");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofUrlInput, setProofUrlInput] = useState("");
  const [bankReference, setBankReference] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [receipt, setReceipt] = useState<{ invoice: ParentInvoice; reference: string } | null>(
    null,
  );

  const childList = linkedPlayers.data ?? [];
  const isPreview =
    userId === null ||
    (userId !== undefined &&
      !linkedPlayers.isLoading &&
      !linkedPlayers.isError &&
      childList.length === 0);

  const invoicesQ = useQuery({
    queryKey: ["payments-invoices", userId],
    enabled: !!userId && childList.length > 0,
    queryFn: () => fetchParentInvoices(userId!),
  });
  const invoices = isPreview ? previewInvoices : (invoicesQ.data ?? emptyInvoices);
  const activeInvoices = invoices.filter((invoice) => invoice.status === "pending");
  const paidInvoices = invoices.filter((invoice) => invoice.status === "paid");
  const paidInvoiceIds = paidInvoices.map((invoice) => invoice.id);
  const paymentHistoryQ = useQuery({
    queryKey: ["payment-history", paidInvoiceIds],
    enabled: !!userId && !isPreview && paidInvoiceIds.length > 0,
    queryFn: async () =>
      Promise.all(
        paidInvoices.map(async (invoice) => ({
          invoice,
          payments: await fetchInvoicePayments(invoice.id),
        })),
      ),
  });
  const overview = calculatePaymentOverview(activeInvoices);
  const selectedInvoice = invoices.find((invoice) => invoice.id === openInvoiceId) ?? null;

  useEffect(() => {
    if (isPreview || !search.invoiceId) return;
    const invoice = invoices.find((item) => item.id === search.invoiceId);
    if (!invoice || invoice.status !== "pending") return;
    setTab("active");
    setMethod("qris");
    setOpenInvoiceId(invoice.id);
  }, [invoices, isPreview, search.invoiceId]);

  const paymentMutation = useMutation({
    mutationFn: async () => {
      if (!userId || isPreview || !selectedInvoice) {
        throw new Error("Masuk dan hubungkan profil anak untuk mengirim pembayaran.");
      }

      let proofUrl = proofUrlInput.trim() || undefined;
      if (proofFile) {
        if (proofFile.size > 5 * 1024 * 1024) {
          throw new Error("Ukuran bukti pembayaran maksimal 5 MB.");
        }
        if (!proofFile.type.startsWith("image/") && proofFile.type !== "application/pdf") {
          throw new Error("Bukti pembayaran harus berupa gambar atau PDF.");
        }
        const safeName = proofFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${userId}/${selectedInvoice.id}/${crypto.randomUUID()}-${safeName}`;
        const { error } = await db.storage.from("payment-proofs").upload(path, proofFile, {
          cacheControl: "3600",
          upsert: false,
          contentType: proofFile.type,
        });
        if (error) throw error;
        proofUrl = db.storage.from("payment-proofs").getPublicUrl(path).data.publicUrl;
      }

      if (method === "transfer" && !proofUrl && !bankReference.trim()) {
        throw new Error("Tambahkan bukti transfer atau nomor referensi bank.");
      }

      const notes = [
        paymentNote.trim(),
        bankReference.trim() ? `Referensi bank: ${bankReference.trim()}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const paymentId = await submitInvoicePayment({
        invoiceId: selectedInvoice.id,
        amount: selectedInvoice.amount,
        method,
        ...(proofUrl ? { proofUrl } : {}),
        notes,
      });
      return { invoice: selectedInvoice, paymentId };
    },
    onSuccess: async ({ invoice }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["payments-invoices"] }),
        queryClient.invalidateQueries({ queryKey: ["payment-history"] }),
        queryClient.invalidateQueries({ queryKey: ["parent-invoices"] }),
        queryClient.invalidateQueries({ queryKey: ["finance-invoices"] }),
      ]);
      setReceipt({ invoice, reference: generatePaymentReference() });
      setOpenInvoiceId(null);
      setProofFile(null);
      setProofUrlInput("");
      setBankReference("");
      setPaymentNote("");
      toast.success("Konfirmasi pembayaran tercatat", {
        description: `${invoice.title} · ${formatRupiah(invoice.amount)}`,
      });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (userId === undefined || (userId && linkedPlayers.isLoading)) {
    return <p className="text-sm text-muted-foreground">Memuat tagihan…</p>;
  }
  if (linkedPlayers.isError) {
    return (
      <p className="text-sm text-destructive">Data anak gagal dimuat. Coba muat ulang halaman.</p>
    );
  }
  if (!isPreview && invoicesQ.isLoading) {
    return <p className="text-sm text-muted-foreground">Memuat tagihan…</p>;
  }
  if (!isPreview && invoicesQ.isError) {
    return (
      <p className="text-sm text-destructive">Tagihan gagal dimuat. Coba muat ulang halaman.</p>
    );
  }

  const historyRows = isPreview
    ? paymentHistory.map((payment, index) => ({
        id: `preview-payment-${index}`,
        label: payment.label,
        playerName: payment.label.split(" · ").at(-1) ?? "Pemain",
        clubName: "SSB Garuda Muda",
        amount: payment.amount,
        paymentDate: payment.date,
        method: payment.method,
      }))
    : (paymentHistoryQ.data ?? []).flatMap(({ invoice, payments }) =>
        payments.map((payment) => ({
          id: payment.id,
          label: invoice.title,
          playerName: invoice.player?.full_name ?? "Pemain",
          clubName: invoice.player?.clubs?.name ?? invoice.player?.team ?? "SSB",
          amount: payment.amount,
          paymentDate: new Date(payment.payment_date).toLocaleDateString("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
          method: paymentMethodLabel(payment.payment_method),
        })),
      );

  return (
    <div className="max-w-3xl">
      {isPreview && (
        <div className="mb-4 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
          <p className="font-semibold">Mode Contoh (Preview)</p>
          <p className="mt-1 text-muted-foreground">
            {userId
              ? "Akun ini belum terhubung ke profil anak. Data di bawah hanya ilustrasi."
              : "Masuk dan hubungkan profil anak untuk melihat tagihan sebenarnya. "}
            {!userId && (
              <Link
                to="/auth"
                search={{ redirect: "/payments" }}
                className="font-semibold underline"
              >
                Masuk
              </Link>
            )}
          </p>
        </div>
      )}
      <PageHeader
        eyebrow={isPreview ? "Portal pembayaran" : "Portal orang tua"}
        title="Tagihan & Pembayaran"
      />

      <div className="pitch-stripes mb-5 rounded-3xl p-5 text-pitch-foreground shadow-lift">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-pitch-muted">
          Total belum dibayar
        </p>
        <p className="mt-1 font-display text-4xl font-extrabold tabular">
          {formatRupiah(overview.pendingTotal)}
        </p>
        <p className="mt-1 text-sm text-pitch-foreground/75">
          {overview.pendingTotal === 0
            ? "Tidak ada tagihan aktif."
            : overview.nearestDueDate
              ? `Jatuh tempo terdekat ${dateLabel(overview.nearestDueDate)}`
              : "Belum ada tanggal jatuh tempo."}
        </p>
      </div>

      <Segmented
        className="mb-4 max-w-sm"
        value={tab}
        onChange={setTab}
        options={[
          { value: "active", label: `Tagihan Aktif (${activeInvoices.length})` },
          { value: "history", label: "Riwayat Pembayaran" },
        ]}
      />

      {tab === "active" ? (
        <section>
          <SectionTitle eyebrow="Belum lunas" title="Tagihan aktif" />
          {activeInvoices.length ? (
            <ul className="space-y-3">
              {activeInvoices.map((invoice) => (
                <li key={invoice.id}>
                  <Panel className="border-warning/40">
                    <div className="flex items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
                        <Receipt className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold leading-snug">{invoice.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span>{invoice.player?.full_name ?? "Pemain"}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {invoice.player?.clubs?.name ?? invoice.player?.team ?? "SSB"}
                          </span>
                          <Pill>{categoryLabels[invoice.category] ?? invoice.category}</Pill>
                        </div>
                        <p className="mt-2 font-display text-lg font-bold tabular">
                          {formatRupiah(invoice.amount)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Jatuh tempo {dateLabel(invoice.due_date)} · {invoice.id}
                        </p>
                      </div>
                      <Pill tone="warning">Menunggu</Pill>
                    </div>
                    <Btn
                      className="mt-3 w-full"
                      variant="signal"
                      onClick={() => {
                        setMethod("qris");
                        setOpenInvoiceId(invoice.id);
                      }}
                    >
                      Bayar sekarang
                    </Btn>
                  </Panel>
                </li>
              ))}
            </ul>
          ) : (
            <Panel>
              <p className="text-sm text-muted-foreground">Tidak ada tagihan yang belum lunas.</p>
            </Panel>
          )}
        </section>
      ) : (
        <Panel>
          <SectionTitle eyebrow="Transaksi" title="Riwayat pembayaran" />
          {paymentHistoryQ.isLoading && !isPreview ? (
            <p className="text-sm text-muted-foreground">Memuat riwayat pembayaran…</p>
          ) : paymentHistoryQ.isError ? (
            <p className="text-sm text-destructive">Riwayat pembayaran gagal dimuat.</p>
          ) : historyRows.length ? (
            <ul className="divide-y">
              {historyRows.map((payment) => (
                <li
                  key={payment.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{payment.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {payment.playerName} · {payment.clubName} · {payment.paymentDate} ·{" "}
                      {payment.method}
                    </p>
                  </div>
                  <p className="shrink-0 font-mono text-sm font-bold tabular">
                    {formatRupiah(payment.amount)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Belum ada transaksi pembayaran.</p>
          )}
        </Panel>
      )}

      {openInvoiceId && selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-background/80 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-dialog-title"
            className="my-auto w-full max-w-xl rounded-2xl border bg-card p-5 shadow-lift sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Konfirmasi tagihan
                </p>
                <h2 id="payment-dialog-title" className="mt-1 text-lg font-bold">
                  {selectedInvoice.title}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedInvoice.player?.full_name} ·{" "}
                  {selectedInvoice.player?.clubs?.name ?? selectedInvoice.player?.team}
                </p>
              </div>
              <Btn
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Tutup formulir pembayaran"
                onClick={() => setOpenInvoiceId(null)}
              >
                <X className="h-4 w-4" />
              </Btn>
            </div>

            <div className="mt-4 flex items-center justify-between border-y py-3">
              <span className="text-sm text-muted-foreground">Total pembayaran</span>
              <span className="font-display text-xl font-bold tabular">
                {formatRupiah(selectedInvoice.amount)}
              </span>
            </div>

            {isPreview ? (
              <div className="mt-4 rounded-xl border bg-muted/40 p-4 text-sm">
                <p className="font-semibold">Pratinjau pembayaran</p>
                <p className="mt-1 text-muted-foreground">
                  Masuk dan hubungkan profil anak untuk mengirim pembayaran sebenarnya.
                </p>
                <Link
                  to="/auth"
                  search={{ redirect: "/payments" }}
                  className="mt-3 inline-block font-semibold underline"
                >
                  Masuk ke BolaID
                </Link>
              </div>
            ) : (
              <>
                <p className="mb-2 mt-4 text-xs font-semibold text-muted-foreground">
                  Metode pembayaran
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {methods.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMethod(id)}
                      aria-pressed={method === id}
                      className={cn(
                        "flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold transition-colors",
                        method === id ? "border-primary bg-secondary" : "bg-card hover:bg-muted",
                      )}
                    >
                      <Icon className="h-4 w-4" /> {label}
                    </button>
                  ))}
                </div>

                {method === "qris" ? (
                  <div className="mt-4 grid gap-4 rounded-xl border bg-muted/30 p-4 sm:grid-cols-[200px_1fr] sm:items-center">
                    <div className="mx-auto rounded-lg bg-card p-2">
                      <QRCodeSVG
                        value={JSON.stringify({
                          app: "BolaID",
                          invoice: selectedInvoice.id,
                          club: selectedInvoice.player?.clubs?.name ?? selectedInvoice.player?.team,
                          amount: selectedInvoice.amount,
                        })}
                        size={180}
                        level="M"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">QR detail tagihan</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        QR ini berisi referensi, SSB, dan nominal. Gateway QRIS belum terhubung,
                        jadi kode ini bukan instruksi pembayaran bank.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border bg-muted/30 p-4">
                    <label className="text-xs font-semibold" htmlFor="payment-bank">
                      Bank tujuan
                    </label>
                    <select
                      id="payment-bank"
                      value={bank}
                      onChange={(event) =>
                        setBank(event.target.value as (typeof bankOptions)[number])
                      }
                      className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm"
                    >
                      {bankOptions.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                    <p className="mt-3 text-sm font-semibold">
                      Nomor rekening / VA {bank} belum dikonfigurasi
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Hubungi pengurus SSB untuk rekening resmi sebelum transfer. Jangan gunakan
                      nomor rekening dari sumber lain.
                    </p>
                    <Btn
                      type="button"
                      size="sm"
                      variant="outline"
                      className="mt-3"
                      onClick={async () => {
                        await navigator.clipboard.writeText(selectedInvoice.id);
                        toast.success("Referensi tagihan disalin");
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" /> Salin referensi tagihan
                    </Btn>
                  </div>
                )}

                <div className="mt-4 grid gap-3">
                  <label className="text-xs font-semibold" htmlFor="payment-proof-file">
                    Bukti transfer (gambar/PDF, maksimal 5 MB)
                  </label>
                  <input
                    id="payment-proof-file"
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(event) => setProofFile(event.target.files?.[0] ?? null)}
                    className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-muted file:px-3 file:py-2 file:text-xs file:font-semibold"
                  />
                  <label className="text-xs font-semibold" htmlFor="payment-proof-url">
                    Atau URL bukti / referensi bank
                  </label>
                  <input
                    id="payment-proof-url"
                    type="url"
                    value={proofUrlInput}
                    onChange={(event) => setProofUrlInput(event.target.value)}
                    placeholder="https://…"
                    className="h-10 rounded-lg border bg-background px-3 text-sm"
                  />
                  <p className="-mt-2 text-xs text-muted-foreground">
                    Bukti yang diunggah disimpan pada bucket publik. Hindari gambar yang memuat
                    informasi rekening atau data pribadi yang tidak diperlukan.
                  </p>
                  {method === "transfer" && (
                    <>
                      <label className="text-xs font-semibold" htmlFor="payment-reference">
                        Nomor referensi bank
                      </label>
                      <input
                        id="payment-reference"
                        value={bankReference}
                        onChange={(event) => setBankReference(event.target.value)}
                        placeholder="Opsional jika bukti sudah ditambahkan"
                        className="h-10 rounded-lg border bg-background px-3 text-sm"
                      />
                    </>
                  )}
                  <label className="text-xs font-semibold" htmlFor="payment-note">
                    Catatan pembayaran (opsional)
                  </label>
                  <textarea
                    id="payment-note"
                    rows={2}
                    value={paymentNote}
                    onChange={(event) => setPaymentNote(event.target.value)}
                    placeholder="Contoh: Iuran SPP November"
                    className="resize-y rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>

                <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
                  <Btn
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setOpenInvoiceId(null)}
                  >
                    Batal
                  </Btn>
                  <Btn
                    type="button"
                    className="flex-1"
                    disabled={paymentMutation.isPending}
                    onClick={() => paymentMutation.mutate()}
                  >
                    <Upload className="h-4 w-4" />
                    {paymentMutation.isPending ? "Mengirim…" : "Kirim Konfirmasi Pembayaran"}
                  </Btn>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {receipt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <Panel className="w-full max-w-md animate-rise">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-success-soft text-success">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Digital Receipt
                  </p>
                  <h2 className="text-lg font-bold">Pembayaran tercatat</h2>
                </div>
              </div>
              <Btn
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Tutup kuitansi"
                onClick={() => setReceipt(null)}
              >
                <X className="h-4 w-4" />
              </Btn>
            </div>
            <div className="mt-4 space-y-2 border-y py-4 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Tagihan</span>
                <span className="text-right font-semibold">{receipt.invoice.title}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Pemain</span>
                <span>{receipt.invoice.player?.full_name}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Nominal</span>
                <span className="font-bold">{formatRupiah(receipt.invoice.amount)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Referensi</span>
                <span className="font-mono text-xs">{receipt.reference}</span>
              </div>
            </div>
            <div className="mt-4 flex justify-between">
              <Pill tone="success">
                <CheckCircle2 className="h-3 w-3" /> Lunas
              </Pill>
              <Btn type="button" size="sm" onClick={() => setReceipt(null)}>
                Selesai
              </Btn>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
