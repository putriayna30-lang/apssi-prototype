import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, CheckCircle2, ExternalLink, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Avatar, Btn, Meter, PageHeader, Panel, Pill, SectionTitle, Stat } from "@/components/kit";
import { rupiah, ssb, ssbFinance, teams } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { calculateInvoiceSummary } from "@/lib/finance";
import { dispatchNotification } from "@/lib/notifications.service";

export const Route = createFileRoute("/ssb_/finance")({
  head: () => ({
    meta: [
      { title: "Keuangan SSB Garuda Muda · BolaID" },
      {
        name: "description",
        content: "Pantau tagihan iuran, tingkat pembayaran, dan tunggakan pemain SSB.",
      },
      { property: "og:title", content: "Keuangan SSB · BolaID" },
      {
        property: "og:description",
        content: "Iuran, invoice, dan pengingat pembayaran otomatis untuk SSB.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RealFinancePage,
});

const shortRp = (n: number) =>
  `Rp${(n / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
// Demo collection rate per team
const teamRate = [96, 91, 88, 82, 79, 85, 74, 90, 93];

function FinancePage() {
  const [reminded, setReminded] = useState<Set<string>>(new Set());
  const pct = Math.round((ssbFinance.collected / ssbFinance.billed) * 100);
  const maxM = Math.max(...ssbFinance.months.map((m) => m.v));

  return (
    <div>
      <PageHeader eyebrow={`${ssb.name} · November 2026`} title="Keuangan" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ditagihkan" value={shortRp(ssbFinance.billed)} sub="186 pemain" />
        <Stat
          label="Terkumpul"
          value={shortRp(ssbFinance.collected)}
          sub={<Meter value={pct} className="mt-1" />}
        />
        <Stat label="Tingkat bayar" value={`${pct}%`} sub="Target 90%" />
        <Stat label="Menunggak" value={ssbFinance.overdue} sub="pemain > 7 hari" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          <Panel>
            <SectionTitle eyebrow="6 bulan terakhir" title="Tingkat pembayaran" />
            <div className="flex h-40 items-end gap-2 sm:gap-3">
              {ssbFinance.months.map((m, i) => (
                <div key={m.m} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="font-mono text-[10px] font-bold">{m.v}%</span>
                  <div
                    className={cn(
                      "w-full rounded-t-lg",
                      i === ssbFinance.months.length - 1 ? "bg-signal" : "bg-primary",
                    )}
                    style={{ height: `${(m.v / maxM) * 100}%` }}
                  />
                  <span className="text-[11px] text-muted-foreground">{m.m}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              November masih berjalan — jatuh tempo 15 Nov.
            </p>
          </Panel>

          <Panel>
            <SectionTitle eyebrow="Per tim" title="Pembayaran iuran" />
            <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {teams.map((t, i) => (
                <li key={t.name}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-bold">{t.name}</span>
                    <span className="font-mono">{teamRate[i]}%</span>
                  </div>
                  <Meter
                    value={teamRate[i] ?? 0}
                    tone={(teamRate[i] ?? 0) < 80 ? "warning" : "primary"}
                  />
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel>
            <SectionTitle
              eyebrow="Perlu tindakan"
              title="Tunggakan"
              action={
                <Btn
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setReminded(new Set(ssbFinance.overdueList.map((o) => o.name)));
                    toast.success("Pengingat dikirim ke semua wali", {
                      description: "Lewat notifikasi aplikasi & WhatsApp",
                    });
                  }}
                >
                  Ingatkan semua
                </Btn>
              }
            />
            <ul className="divide-y">
              {ssbFinance.overdueList.map((o) => {
                const done = reminded.has(o.name);
                return (
                  <li key={o.name} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <Avatar
                      initials={o.name
                        .split(" ")
                        .map((w) => w[0])
                        .join("")
                        .slice(0, 2)}
                      tone="muted"
                      className="h-9 w-9 text-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{o.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {o.team} · {rupiah(o.amount)} ·{" "}
                        <span className={cn(o.days > 30 && "font-bold text-destructive")}>
                          {o.days} hari
                        </span>
                      </p>
                    </div>
                    {done ? (
                      <Pill tone="success">
                        <CheckCircle2 className="h-3 w-3" /> Terkirim
                      </Pill>
                    ) : (
                      <Btn
                        size="sm"
                        variant="ghost"
                        aria-label={`Ingatkan wali ${o.name}`}
                        onClick={() => {
                          setReminded((s) => new Set(s).add(o.name));
                          toast(`Pengingat dikirim ke wali ${o.name}`);
                        }}
                      >
                        <BellRing className="h-4 w-4" />
                      </Btn>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel className="bg-secondary">
            <div className="flex items-start gap-3">
              <Sparkles className="h-5 w-5 shrink-0 text-primary" />
              <div>
                <p className="text-sm font-bold text-secondary-foreground">
                  Paket Growth · Rp499rb/bulan
                </p>
                <p className="mt-0.5 text-xs text-secondary-foreground/70">
                  Hingga 250 pemain, pembayaran online, dan laporan perkembangan. Founding SSB:
                  gratis 6 bulan.
                </p>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function RealFinancePage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [invoiceFilter, setInvoiceFilter] = useState<"all" | "spp" | "denda_kartu" | "tournament">("all");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("spp");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [playerId, setPlayerId] = useState("");
  const [message, setMessage] = useState("");

  const membershipsQ = useQuery({
    queryKey: ["finance-memberships"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sesi staf belum masuk");
      const { data, error } = await supabase
        .from("club_members")
        .select("club_id, role, club:clubs(id, name)")
        .eq("user_id", user.id);
      if (error) throw error;
      return (data ?? []).filter((row: any) => ["admin", "owner", "staff"].includes(row.role));
    },
  });

  const clubId = membershipsQ.data?.[0]?.club_id as string | undefined;
  const clubName = (membershipsQ.data?.[0] as any)?.club?.name as string | undefined;

  const playersQ = useQuery({
    queryKey: ["finance-players", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("players")
        .select("id, full_name, football_id")
        .eq("club_id", clubId!)
        .order("full_name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const invoicesQ = useQuery({
    queryKey: ["finance-invoices", clubId],
    enabled: !!clubId,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("id, club_id, player_id, title, category, amount, due_date, status, notes, created_at, player:players(full_name, football_id)")
        .eq("club_id", clubId!)
        .order("due_date", { ascending: true });
      if (error) throw error;
      return (data ?? []).map((invoice: any) => ({ ...invoice, amount: Number(invoice.amount) })) as any[];
    },
  });
  const invoiceIds = invoicesQ.data?.map((invoice: any) => invoice.id);
  const paymentsQ = useQuery({
    queryKey: ["finance-payments", clubId, invoiceIds],
    enabled: !!clubId && invoicesQ.data !== undefined,
    queryFn: async () => {
      if (!invoiceIds?.length) return [];
      const { data, error } = await supabase
        .from("invoice_payments")
        .select("id, invoice_id, amount, payment_date, proof_url, notes, verified_by")
        .in("invoice_id", invoiceIds)
        .is("verified_by", null)
        .order("payment_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const createInvoice = useMutation({
    mutationFn: async (event: FormEvent) => {
      event.preventDefault();
      if (!clubId || !playerId || !title.trim() || !dueDate || Number(amount) <= 0) {
        throw new Error("Lengkapi pemain, judul, nominal, dan jatuh tempo");
      }
      const { error } = await supabase.from("invoices").insert({
        club_id: clubId,
        player_id: playerId,
        title: title.trim(),
        category,
        amount: Number(amount),
        due_date: dueDate,
        status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMessage("Tagihan berhasil dibuat");
      setShowForm(false);
      setTitle(""); setAmount(""); setDueDate(""); setPlayerId("");
      qc.invalidateQueries({ queryKey: ["finance-invoices", clubId] });
    },
    onError: (error: Error) => setMessage(error.message),
  });

  const recordPayment = useMutation({
    mutationFn: async (invoice: any) => {
      const { error } = await (supabase as any).rpc("record_invoice_payment", {
        p_invoice_id: invoice.id,
        p_amount: Number(invoice.amount),
        p_payment_method: "transfer",
        p_payment_date: new Date().toISOString(),
        p_proof_url: null,
        p_notes: "Ditetapkan lunas oleh staf SSB",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMessage("Pembayaran dicatat dan invoice diperbarui");
      qc.invalidateQueries({ queryKey: ["finance-invoices", clubId] });
    },
    onError: (error: Error) => setMessage(error.message),
  });
  const verifyPayment = useMutation({
    mutationFn: async (paymentId: string) => {
      const { error } = await supabase.rpc("verify_invoice_payment", {
        p_payment_id: paymentId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pembayaran diverifikasi");
      setMessage("Pembayaran disahkan dan status tagihan diperbarui");
      void qc.invalidateQueries({ queryKey: ["finance-payments", clubId] });
      void qc.invalidateQueries({ queryKey: ["finance-invoices", clubId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const warnFine = useMutation({
    mutationFn: async (invoice: any) => {
      const { data, error } = await (supabase as any).rpc("get_fine_notification_recipients", {
        p_invoice_id: invoice.id,
      });
      if (error) throw error;
      const recipients = (data ?? []) as { recipient_user_id: string }[];
      if (!recipients.length) throw new Error("Tidak ada wali tertaut untuk menerima peringatan.");
      await Promise.all(recipients.map(({ recipient_user_id }) => dispatchNotification({
        recipientUserId: recipient_user_id,
        type: "NOTIF_FINE_DUE_WARNING",
        title: "Denda kartu segera jatuh tempo",
        message: `${invoice.title} jatuh tempo ${new Date(`${invoice.due_date}T00:00:00`).toLocaleDateString("id-ID")}.`,
        actionUrl: "/payments",
        metadata: { source_id: invoice.id },
      })));
      return recipients.length;
    },
    onSuccess: (recipientCount) => toast.success(`Peringatan dikirim ke ${recipientCount} wali.`),
    onError: (error: Error) => toast.error(error.message),
  });

  if (membershipsQ.isLoading) return <p className="text-sm text-muted-foreground">Memuat akses keuangan…</p>;
  if (!membershipsQ.data?.length) return <Panel><SectionTitle eyebrow="Keuangan SSB" title="Akses staf belum aktif" /><p className="text-sm text-muted-foreground">Akun tidak terdaftar sebagai admin, owner, atau staf klub.</p></Panel>;

  const invoices = invoicesQ.data ?? [];
  const filteredInvoices = invoiceFilter === "all"
    ? invoices
    : invoices.filter((invoice: any) => invoice.category === invoiceFilter);
  const summary = calculateInvoiceSummary(invoices);
  const formatRp = (value: number) => `Rp${value.toLocaleString("id-ID")}`;

  return (
    <div>
      <PageHeader eyebrow={clubName ?? "SSB"} title="Keuangan">
        <Btn className="mt-3" onClick={() => setShowForm((value) => !value)}>Buat Tagihan Baru</Btn>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ditagihkan" value={formatRp(summary.total)} sub={`${invoices.filter((row: any) => row.status !== "cancelled").length} tagihan aktif`} />
        <Stat label="Terkumpul" value={formatRp(summary.paid)} sub={<Meter value={summary.percentage} className="mt-1" />} />
        <Stat label="Tunggakan" value={formatRp(summary.pending)} sub="belum lunas" />
        <Stat label="Tingkat bayar" value={`${summary.percentage}%`} sub="Pembayaran aktif" />
      </div>

      {showForm && (
        <Panel className="mt-4">
          <SectionTitle eyebrow="Invoice" title="Buat tagihan baru" />
          <form onSubmit={(event) => createInvoice.mutate(event)} className="mt-3 grid gap-3 sm:grid-cols-2">
            <select aria-label="Pemain" value={playerId} onChange={(event) => setPlayerId(event.target.value)} className="h-10 rounded-lg border bg-background px-3"><option value="">Pilih pemain</option>{playersQ.data?.map((player) => <option key={player.id} value={player.id}>{player.full_name} · {player.football_id}</option>)}</select>
            <select aria-label="Jenis tagihan" value={category} onChange={(event) => setCategory(event.target.value)} className="h-10 rounded-lg border bg-background px-3"><option value="spp">SPP</option><option value="tournament">Turnamen</option><option value="kit">Seragam</option><option value="registration">Pendaftaran</option><option value="other">Lainnya</option></select>
            <input aria-label="Judul" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Contoh: Iuran SPP November 2026" className="h-10 rounded-lg border bg-background px-3" />
            <input aria-label="Nominal" type="number" min="0" step="1000" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Nominal rupiah" className="h-10 rounded-lg border bg-background px-3" />
            <input aria-label="Jatuh tempo" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="h-10 rounded-lg border bg-background px-3" />
            <Btn type="submit" disabled={createInvoice.isPending}>{createInvoice.isPending ? "Menyimpan…" : "Simpan Tagihan"}</Btn>
          </form>
        </Panel>
      )}

      {message && <Pill tone="warning" className="mt-4">{message}</Pill>}

      <Panel className="mt-4">
        <SectionTitle eyebrow="Menunggu pemeriksaan" title="Verifikasi pembayaran" />
        {paymentsQ.isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat pembayaran…</p>
        ) : paymentsQ.isError ? (
          <p className="text-sm text-destructive">Pembayaran gagal dimuat.</p>
        ) : !paymentsQ.data?.length ? (
          <p className="text-sm text-muted-foreground">Tidak ada pembayaran yang menunggu verifikasi.</p>
        ) : (
          <ul className="divide-y">
            {paymentsQ.data.map((payment) => {
              const invoice = invoices.find((row: any) => row.id === payment.invoice_id);
              return (
                <li key={payment.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{invoice?.title ?? "Tagihan"}</p>
                    <p className="text-xs text-muted-foreground">
                      {invoice?.player?.full_name ?? "Pemain"} · {formatRp(Number(payment.amount))} · {new Date(payment.payment_date).toLocaleDateString("id-ID")}
                    </p>
                    {payment.notes && <p className="mt-1 text-xs text-muted-foreground">{payment.notes}</p>}
                  </div>
                  {payment.proof_url && (
                    <a href={payment.proof_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline">
                      Bukti bayar <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <Btn
                    size="sm"
                    variant="outline"
                    disabled={verifyPayment.isPending}
                    onClick={() => verifyPayment.mutate(payment.id)}
                  >
                    {verifyPayment.isPending ? "Memverifikasi…" : "Verifikasi Pembayaran"}
                  </Btn>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel className="mt-4">
        <SectionTitle eyebrow="Daftar" title="Tagihan pemain" />
        <div role="group" aria-label="Filter kategori invoice" className="mb-3 flex flex-wrap gap-2">
          {([
            ["all", "Semua"],
            ["spp", "SPP"],
            ["denda_kartu", "Denda Kartu"],
            ["tournament", "Turnamen"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={invoiceFilter === value}
              onClick={() => setInvoiceFilter(value)}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${invoiceFilter === value ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <ul className="divide-y">
          {filteredInvoices.map((invoice: any) => (
            <li key={invoice.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{invoice.title}</p>
                <p className="text-xs text-muted-foreground">{invoice.player?.full_name} · Jatuh tempo {new Date(`${invoice.due_date}T00:00:00`).toLocaleDateString("id-ID")}</p>
                {invoice.category === "denda_kartu" && (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <Pill tone="signal">Denda Kartu Turnamen</Pill>
                    {invoice.status === "pending" && (
                      <span className="text-xs font-semibold text-destructive">
                        Berdampak pada susunan pemain (DSP)
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="text-right"><p className="text-sm font-bold">{formatRp(invoice.amount)}</p><Pill tone={invoice.status === "paid" ? "success" : invoice.status === "cancelled" ? "neutral" : "warning"}>{invoice.status === "paid" ? "Lunas" : invoice.status === "cancelled" ? "Dibatalkan" : "Menunggu"}</Pill></div>
              {invoice.category === "denda_kartu" && invoice.status === "pending" && (() => {
                const dueDate = new Date(`${invoice.due_date}T00:00:00`);
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const daysUntilDue = Math.ceil((dueDate.getTime() - today.getTime()) / 86_400_000);
                return daysUntilDue >= 0 && daysUntilDue <= 7 ? (
                  <Btn size="sm" variant="outline" disabled={warnFine.isPending} onClick={() => warnFine.mutate(invoice)}>
                    {warnFine.isPending ? "Mengirim…" : "Kirim peringatan"}
                  </Btn>
                ) : null;
              })()}
              {invoice.status === "pending" && <Btn size="sm" variant="outline" disabled={recordPayment.isPending} onClick={() => recordPayment.mutate(invoice)}>Catat Pembayaran</Btn>}
            </li>
          ))}
          {!filteredInvoices.length && <p className="text-sm text-muted-foreground">{invoices.length ? "Tidak ada tagihan pada kategori ini." : "Belum ada tagihan untuk klub ini."}</p>}
        </ul>
      </Panel>
    </div>
  );
}
