export type InvoiceSummaryInput = {
  status: "pending" | "paid" | "cancelled";
  amount: number;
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

export function filterInvoicesByPlayer<T extends { player_id: string }>(invoices: T[], playerId: string) {
  return invoices.filter((invoice) => invoice.player_id === playerId);
}
