import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDollarSign, ReceiptText, Save } from "lucide-react";
import { toast } from "sonner";
import { Btn, Panel, Pill, SectionTitle, Stat, Switch } from "@/components/kit";
import { disciplineSupabase } from "@/integrations/supabase/discipline.types";
import {
  buildTournamentRulesPayload,
  fetchTournamentRules,
  upsertTournamentRules,
  type PaymentDeadlineType,
  type TournamentRules,
} from "@/lib/tournament-rules";
import { formatRupiah } from "@/lib/finance";

type TournamentRulesFormValues = Omit<TournamentRules, "id">;

type FineInvoice = {
  id: string;
  invoice_no: string | null;
  title: string;
  amount: number;
  status: string;
  created_at: string;
  player_id: string;
  club_id: string;
  match_id: string | null;
  playerName: string;
  footballId: string;
  clubName: string;
  matchLabel: string;
  paidAmount: number;
  paidAt: string | null;
  paymentMethod: string | null;
};

type FineInvoiceSummary = {
  issuedAmount: number;
  issuedCount: number;
  paidAmount: number;
  pendingAmount: number;
};

const deadlineOptions: { value: PaymentDeadlineType; label: string }[] = [
  { value: "before_next_match", label: "Sebelum laga berikutnya" },
  { value: "within_24h", label: "Maksimal 24 jam pasca pertandingan" },
  { value: "before_knockout", label: "Sebelum babak gugur dimulai" },
  { value: "none", label: "Tanpa blokir line-up (hanya catatan)" },
];

function valuesFromRules(rules: TournamentRules): TournamentRulesFormValues {
  const { id: _id, ...values } = rules;
  return values;
}

function currencyInput(value: number, onChange: (value: number) => void, label: string) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <div className="mt-1 flex h-10 items-center rounded-lg border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
        <span className="mr-2 text-sm text-muted-foreground">Rp</span>
        <input
          aria-label={label}
          type="number"
          min="0"
          step="1000"
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
      </div>
      <span className="mt-1 block text-xs text-muted-foreground">{formatRupiah(value)}</span>
    </label>
  );
}

export function TournamentRulesForm({ tournamentId }: { tournamentId: string }) {
  const queryClient = useQueryClient();
  const rulesQ = useQuery({
    queryKey: ["tournament-rules", tournamentId],
    queryFn: () => fetchTournamentRules(tournamentId),
    enabled: !!tournamentId,
  });
  const [form, setForm] = useState<TournamentRulesFormValues | null>(null);
  const [savedValues, setSavedValues] = useState<TournamentRulesFormValues | null>(null);

  useEffect(() => {
    if (!rulesQ.data) return;
    const values = valuesFromRules(rulesQ.data);
    setForm(values);
    setSavedValues(values);
  }, [rulesQ.data]);

  const saveRules = useMutation({
    mutationFn: async (values: TournamentRulesFormValues) =>
      upsertTournamentRules(buildTournamentRulesPayload(values)),
    onSuccess: async (result) => {
      const values = valuesFromRules(result);
      setForm(values);
      setSavedValues(values);
      await queryClient.invalidateQueries({ queryKey: ["tournament-rules", tournamentId] });
      toast.success("Regulasi turnamen tersimpan");
    },
    onError: (error: Error) => toast.error(error.message || "Regulasi gagal disimpan."),
  });

  if (rulesQ.isError) {
    return (
      <p className="text-sm text-destructive">Regulasi gagal dimuat. Coba muat ulang halaman.</p>
    );
  }
  if (rulesQ.isLoading || !form || !savedValues) {
    return <p className="text-sm text-muted-foreground">Memuat regulasi turnamen…</p>;
  }

  const dirty = JSON.stringify(form) !== JSON.stringify(savedValues);
  const updateText = (key: keyof TournamentRulesFormValues, value: string | null) =>
    setForm((current) => current && { ...current, [key]: value });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    saveRules.mutate({ ...form, tournament_id: tournamentId });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Panel>
        <SectionTitle eyebrow="01 · Disiplin" title="Nominal denda kartu" />
        <div className="grid gap-4 sm:grid-cols-3">
          {currencyInput(
            form.yellow_card_fine,
            (value) => setForm({ ...form, yellow_card_fine: value }),
            "Kartu kuning",
          )}
          {currencyInput(
            form.red_card_fine,
            (value) => setForm({ ...form, red_card_fine: value }),
            "Kartu merah langsung",
          )}
          {currencyInput(
            form.two_yellow_fine,
            (value) => setForm({ ...form, two_yellow_fine: value }),
            "Akumulasi dua kartu kuning",
          )}
        </div>
      </Panel>

      <Panel>
        <SectionTitle eyebrow="02 · Kebijakan" title="Suspensi & tenggat pembayaran" />
        <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">Kunci line-up jika denda belum lunas</p>
            <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
              Pelatih tidak dapat mendaftarkan pemain ke DSP laga selama denda kartu berstatus
              tertunggak.
            </p>
          </div>
          <Switch
            checked={form.enforce_fine_suspension}
            onChange={(value) => setForm({ ...form, enforce_fine_suspension: value })}
            label="Kunci line-up untuk denda kartu belum lunas"
          />
        </div>
        <label className="mt-4 block text-sm font-medium" htmlFor="fine-deadline-type">
          Tenggat pembayaran
          <select
            id="fine-deadline-type"
            value={form.payment_deadline_type}
            onChange={(event) =>
              setForm({ ...form, payment_deadline_type: event.target.value as PaymentDeadlineType })
            }
            className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm sm:max-w-lg"
          >
            {deadlineOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </Panel>

      <Panel>
        <SectionTitle eyebrow="03 · Pertandingan" title="Durasi babak" />
        <label className="block max-w-xs text-sm font-medium" htmlFor="half-duration">
          Durasi setiap babak (menit)
          <input
            id="half-duration"
            type="number"
            min="1"
            max="120"
            step="1"
            value={form.half_duration_minutes}
            onChange={(event) =>
              setForm({ ...form, half_duration_minutes: Number(event.target.value) })
            }
            className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm"
          />
        </label>
      </Panel>

      <Panel>
        <SectionTitle eyebrow="04 · Pembayaran" title="Informasi rekening panitia" />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium" htmlFor="rules-bank-name">
            Nama bank
            <input
              id="rules-bank-name"
              value={form.bank_name ?? ""}
              onChange={(event) => updateText("bank_name", event.target.value || null)}
              placeholder="BCA, BRI, Mandiri, BNI…"
              className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm"
            />
          </label>
          <label className="text-sm font-medium" htmlFor="rules-account-number">
            Nomor rekening panitia
            <input
              id="rules-account-number"
              value={form.bank_account_number ?? ""}
              onChange={(event) => updateText("bank_account_number", event.target.value || null)}
              inputMode="numeric"
              className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm"
            />
          </label>
          <label className="text-sm font-medium" htmlFor="rules-account-holder">
            Atas nama
            <input
              id="rules-account-holder"
              value={form.bank_account_holder ?? ""}
              onChange={(event) => updateText("bank_account_holder", event.target.value || null)}
              className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm"
            />
          </label>
          <label className="text-sm font-medium" htmlFor="rules-qris-url">
            URL gambar QRIS (opsional)
            <input
              id="rules-qris-url"
              type="url"
              value={form.qris_image_url ?? ""}
              onChange={(event) => updateText("qris_image_url", event.target.value || null)}
              placeholder="https://…"
              className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm"
            />
          </label>
          <label className="text-sm font-medium sm:col-span-2" htmlFor="rules-contact-whatsapp">
            WhatsApp konfirmasi panitia
            <input
              id="rules-contact-whatsapp"
              type="tel"
              value={form.contact_whatsapp ?? ""}
              onChange={(event) => updateText("contact_whatsapp", event.target.value || null)}
              placeholder="62xxx atau 08xxx"
              pattern="(?:\\+62|62|0)\\d{7,15}"
              className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm sm:max-w-lg"
            />
          </label>
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {dirty ? "Ada perubahan yang belum disimpan." : "Semua perubahan sudah tersimpan."}
        </p>
        <Btn type="submit" disabled={!dirty || saveRules.isPending}>
          <Save className="h-4 w-4" />
          {saveRules.isPending ? "Menyimpan…" : "Simpan Perubahan Regulasi"}
        </Btn>
      </div>
    </form>
  );
}

async function fetchTournamentFineInvoices(tournamentId: string): Promise<FineInvoice[]> {
  const { data: rows, error } = await disciplineSupabase
    .from("invoices")
    .select("id, invoice_no, title, amount, status, created_at, player_id, club_id, match_id")
    .eq("tournament_id", tournamentId)
    .eq("category", "denda_kartu")
    .order("created_at", { ascending: false });
  if (error) throw error;

  const invoices = rows ?? [];
  if (!invoices.length) return [];

  const playerIds = [...new Set(invoices.map((invoice) => invoice.player_id))];
  const clubIds = [...new Set(invoices.map((invoice) => invoice.club_id))];
  const matchIds = [
    ...new Set(invoices.flatMap((invoice) => (invoice.match_id ? [invoice.match_id] : []))),
  ];
  const invoiceIds = invoices.map((invoice) => invoice.id);
  const [players, clubs, matches, payments] = await Promise.all([
    disciplineSupabase.from("players").select("id, full_name, football_id").in("id", playerIds),
    disciplineSupabase.from("clubs").select("id, name").in("id", clubIds),
    matchIds.length
      ? disciplineSupabase
          .from("matches")
          .select("id, tournament_name, home_team, away_team")
          .in("id", matchIds)
      : Promise.resolve({ data: [], error: null }),
    disciplineSupabase
      .from("invoice_payments")
      .select("invoice_id, amount, payment_date, payment_method")
      .in("invoice_id", invoiceIds)
      .order("payment_date", { ascending: false }),
  ]);
  for (const result of [players, clubs, matches, payments]) {
    if (result.error) throw result.error;
  }

  const playerById = new Map((players.data ?? []).map((player) => [player.id, player]));
  const clubById = new Map((clubs.data ?? []).map((club) => [club.id, club]));
  const matchById = new Map((matches.data ?? []).map((match) => [match.id, match]));
  const paymentByInvoice = new Map<
    string,
    { amount: number; payment_date: string; payment_method: string }[]
  >();
  for (const payment of payments.data ?? []) {
    const history = paymentByInvoice.get(payment.invoice_id) ?? [];
    history.push({ ...payment, amount: Number(payment.amount) });
    paymentByInvoice.set(payment.invoice_id, history);
  }

  return invoices.map((invoice) => {
    const player = playerById.get(invoice.player_id);
    const match = invoice.match_id ? matchById.get(invoice.match_id) : null;
    const history = paymentByInvoice.get(invoice.id) ?? [];
    const paidAmount = history.reduce((total, payment) => total + payment.amount, 0);
    const latestPayment = history[0];
    return {
      ...invoice,
      amount: Number(invoice.amount),
      playerName: player?.full_name ?? "Pemain tidak ditemukan",
      footballId: player?.football_id ?? "—",
      clubName: clubById.get(invoice.club_id)?.name ?? "Klub tidak ditemukan",
      matchLabel: match ? `${match.home_team} vs ${match.away_team}` : "Laga tidak tersedia",
      paidAmount,
      paidAt: latestPayment?.payment_date ?? null,
      paymentMethod: latestPayment?.payment_method ?? null,
    };
  });
}

function summarizeFineInvoices(invoices: FineInvoice[]): FineInvoiceSummary {
  const current = invoices.filter((invoice) => invoice.status !== "cancelled");
  return {
    issuedAmount: current.reduce((total, invoice) => total + invoice.amount, 0),
    issuedCount: current.length,
    paidAmount: current
      .filter((invoice) => invoice.status === "paid")
      .reduce((total, invoice) => total + invoice.amount, 0),
    pendingAmount: current
      .filter((invoice) => invoice.status === "pending")
      .reduce((total, invoice) => total + invoice.amount, 0),
  };
}

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export function TournamentFinesManager({ tournamentId }: { tournamentId: string }) {
  const queryClient = useQueryClient();
  const finesQ = useQuery({
    queryKey: ["tournament-fines", tournamentId],
    queryFn: () => fetchTournamentFineInvoices(tournamentId),
    enabled: !!tournamentId,
    refetchInterval: 15_000,
  });
  const recordCash = useMutation({
    mutationFn: async (invoiceId: string) => {
      const { error } = await disciplineSupabase.rpc("record_tournament_fine_cash_payment", {
        p_invoice_id: invoiceId,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tournament-fines", tournamentId] }),
        queryClient.invalidateQueries({ queryKey: ["payments-invoices"] }),
        queryClient.invalidateQueries({ queryKey: ["payment-history"] }),
        queryClient.invalidateQueries({ queryKey: ["parent-invoices"] }),
      ]);
      toast.success("Pembayaran tunai diverifikasi dan dicatat");
    },
    onError: (error: Error) => toast.error(error.message || "Pembayaran tunai gagal dicatat."),
  });

  if (finesQ.isLoading)
    return <p className="text-sm text-muted-foreground">Memuat rekap denda kartu…</p>;
  if (finesQ.isError)
    return (
      <p className="text-sm text-destructive">Rekap denda gagal dimuat. Coba muat ulang halaman.</p>
    );

  const invoices = finesQ.data ?? [];
  const summary = summarizeFineInvoices(invoices);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat
          label="Denda diterbitkan"
          value={formatRupiah(summary.issuedAmount)}
          sub={`${summary.issuedCount} kasus`}
        />
        <Stat
          label="Denda lunas"
          value={formatRupiah(summary.paidAmount)}
          sub="Pembayaran tercatat"
        />
        <Stat
          label="Tertunggak"
          value={formatRupiah(summary.pendingAmount)}
          sub="Menunggu pelunasan"
        />
      </div>

      <Panel className="p-0 sm:p-0">
        <div className="p-4 pb-3 sm:p-5">
          <SectionTitle eyebrow="Rekap turnamen" title="Riwayat denda kartu" />
        </div>
        {!invoices.length ? (
          <div className="border-t px-5 py-10 text-center">
            <ReceiptText className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-2 text-sm font-semibold">Belum ada denda kartu</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tagihan denda akan muncul setelah panitia mencatat kartu pada pertandingan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border-t">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice / Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Pemain</th>
                  <th className="px-4 py-3 font-semibold">Klub / SSB</th>
                  <th className="px-4 py-3 font-semibold">Pertandingan</th>
                  <th className="px-4 py-3 text-right font-semibold">Nominal</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-semibold">
                        {invoice.invoice_no ?? invoice.id.slice(0, 8).toUpperCase()}
                      </p>
                      <p className="mt-1 text-xs">{invoice.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {shortDate(invoice.created_at)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{invoice.playerName}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {invoice.footballId}
                      </p>
                    </td>
                    <td className="px-4 py-3">{invoice.clubName}</td>
                    <td className="px-4 py-3">{invoice.matchLabel}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      {formatRupiah(invoice.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <Pill
                        tone={
                          invoice.status === "paid"
                            ? "success"
                            : invoice.status === "pending"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {invoice.status === "paid"
                          ? "Lunas"
                          : invoice.status === "pending"
                            ? "Tertunggak"
                            : "Dibatalkan"}
                      </Pill>
                      {invoice.status === "paid" && invoice.paidAt && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {shortDate(invoice.paidAt)} ·{" "}
                          {invoice.paymentMethod === "cash"
                            ? "Tunai"
                            : (invoice.paymentMethod ?? "Pembayaran")}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {invoice.status === "pending" ? (
                        <Btn
                          size="sm"
                          variant="outline"
                          disabled={recordCash.isPending}
                          onClick={() => recordCash.mutate(invoice.id)}
                        >
                          <CircleDollarSign className="h-4 w-4" /> Tandai lunas tunai
                        </Btn>
                      ) : invoice.status === "paid" ? (
                        <Pill tone="success">
                          <CheckCircle2 className="h-3 w-3" /> Terverifikasi
                        </Pill>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
