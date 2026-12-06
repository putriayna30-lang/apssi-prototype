import { supabase } from "@/integrations/supabase/client";

export type InvoiceSummaryInput = {
  status: InvoiceStatus;
  amount: number;
};

export type InvoiceStatus = "pending" | "paid" | "cancelled";

export function parseInvoiceStatus(status: string): InvoiceStatus {
  if (status === "pending" || status === "paid" || status === "cancelled") return status;
  throw new Error(`Status invoice tidak dikenal: ${status}`);
}

export type PaymentMethod = "transfer" | "cash" | "qris";

export type ParentInvoice = {
  id: string;
  player_id: string;
  club_id: string;
  title: string;
  category: string;
  amount: number;
  due_date: string;
  status: InvoiceStatus;
  notes: string | null;
  created_at: string;
  player: {
    id: string;
    full_name: string;
    team: string;
    clubs: { name: string } | null;
  } | null;
};

export type InvoicePayment = {
  id: string;
  invoice_id: string;
  amount: number;
  payment_date: string;
  payment_method: PaymentMethod;
  proof_url: string | null;
  notes: string | null;
};

export function calculateInvoiceSummary(invoices: InvoiceSummaryInput[]) {
  const active = invoices.filter((invoice) => invoice.status !== "cancelled");
  const total = active.reduce((sum, invoice) => sum + invoice.amount, 0);
  const paid = active
    .filter((invoice) => invoice.status === "paid")
    .reduce((sum, invoice) => sum + invoice.amount, 0);
  const pending = active
    .filter((invoice) => invoice.status === "pending")
    .reduce((sum, invoice) => sum + invoice.amount, 0);

  return {
    total,
    paid,
    pending,
    percentage: total === 0 ? 0 : Math.round((paid / total) * 100),
  };
}

export function filterInvoicesByPlayer<T extends { player_id: string }>(
  invoices: T[],
  playerId: string,
) {
  return invoices.filter((invoice) => invoice.player_id === playerId);
}

export function filterInvoicesByLinkedPlayers<T extends { player_id: string }>(
  invoices: T[],
  playerIds: string[],
) {
  const linkedPlayerIds = new Set(playerIds);
  return invoices.filter((invoice) => linkedPlayerIds.has(invoice.player_id));
}

export function calculatePaymentOverview(
  invoices: Pick<ParentInvoice, "status" | "amount" | "due_date">[],
) {
  const pendingInvoices = invoices.filter((invoice) => invoice.status === "pending");
  const nearestDueDate =
    pendingInvoices
      .map((invoice) => invoice.due_date)
      .filter((date) => !Number.isNaN(Date.parse(`${date}T00:00:00`)))
      .sort()[0] ?? null;

  return {
    pendingTotal: pendingInvoices.reduce((total, invoice) => total + invoice.amount, 0),
    nearestDueDate,
  };
}

export function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function generatePaymentReference(now = new Date()) {
  const date = now.toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `BID-${date}-${suffix}`;
}

export function validatePaymentInput(amount: number, method: string) {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Nominal pembayaran harus lebih dari nol.");
  }
  if (!(["transfer", "cash", "qris"] as string[]).includes(method)) {
    throw new Error("Metode pembayaran tidak valid.");
  }
}

export async function fetchParentInvoices(userId: string): Promise<ParentInvoice[]> {
  if (!userId.trim()) throw new Error("Akun orang tua tidak tersedia.");

  const { data: links, error: linksError } = await supabase
    .from("player_links")
    .select("player_id")
    .eq("user_id", userId)
    .eq("relation", "parent");
  if (linksError) throw linksError;

  const playerIds = [...new Set((links ?? []).map((link) => link.player_id))];
  if (playerIds.length === 0) return [];

  const { data, error } = await supabase
    .from("invoices")
    .select(
      "id, player_id, club_id, title, category, amount, due_date, status, notes, created_at, player:players(id, full_name, team, clubs(name))",
    )
    .in("player_id", playerIds)
    .in("status", ["pending", "paid"])
    .order("due_date", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((invoice) => ({
    ...invoice,
    amount: Number(invoice.amount),
    status: parseInvoiceStatus(invoice.status),
  })) as ParentInvoice[];
}

export async function fetchInvoicePayments(invoiceId: string): Promise<InvoicePayment[]> {
  const { data, error } = await supabase
    .from("invoice_payments")
    .select("id, invoice_id, amount, payment_date, payment_method, proof_url, notes")
    .eq("invoice_id", invoiceId)
    .order("payment_date", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((payment) => ({
    ...payment,
    amount: Number(payment.amount),
    payment_method: payment.payment_method as PaymentMethod,
  }));
}

export async function submitInvoicePayment(
  params: {
    invoiceId: string;
    amount: number;
    method: PaymentMethod;
    proofUrl?: string;
    notes?: string;
  },
  client: typeof supabase = supabase,
) {
  validatePaymentInput(params.amount, params.method);
  if (!params.invoiceId.trim()) throw new Error("Tagihan tidak valid.");

  const rpcClient = client as unknown as {
    rpc: (
      functionName: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await rpcClient.rpc("record_invoice_payment", {
    p_invoice_id: params.invoiceId,
    p_amount: params.amount,
    p_payment_method: params.method,
    p_payment_date: new Date().toISOString(),
    p_proof_url: params.proofUrl ?? null,
    p_notes: params.notes?.trim() || null,
  });
  if (error) throw new Error(error.message);
  if (typeof data !== "string") throw new Error("Pembayaran tidak mengembalikan nomor transaksi.");
  return data;
}
