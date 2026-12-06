import { describe, expect, it, vi } from "vitest";
import { supabase } from "../src/integrations/supabase/client";
import {
  calculateInvoiceSummary,
  calculatePaymentOverview,
  filterInvoicesByLinkedPlayers,
  parseInvoiceStatus,
  submitInvoicePayment,
  validatePaymentInput,
} from "../src/lib/finance";

describe("finance portal helpers", () => {
  it("menghitung total tagihan aktif dan jatuh tempo terdekat", () => {
    expect(
      calculatePaymentOverview([
        { status: "pending", amount: 150_000, due_date: "2026-12-15" },
        { status: "pending", amount: 250_000, due_date: "2026-12-05" },
        { status: "paid", amount: 90_000, due_date: "2026-12-01" },
      ]),
    ).toEqual({ pendingTotal: 400_000, nearestDueDate: "2026-12-05" });
  });

  it("membatasi invoice ke pemain yang tertaut", () => {
    const invoices = [
      { id: "inv-1", player_id: "player-1" },
      { id: "inv-2", player_id: "player-2" },
    ];

    expect(
      filterInvoicesByLinkedPlayers(invoices, ["player-2"]).map((invoice) => invoice.id),
    ).toEqual(["inv-2"]);
  });

  it("menolak nominal nol dan metode yang tidak dikenal", () => {
    expect(() => validatePaymentInput(0, "transfer")).toThrow("lebih dari nol");
    expect(() => validatePaymentInput(100_000, "ewallet")).toThrow("tidak valid");
    expect(() => validatePaymentInput(100_000, "qris")).not.toThrow();
  });

  it("membatasi status invoice ke nilai yang didukung", () => {
    expect(["pending", "paid", "cancelled"].map(parseInvoiceStatus)).toEqual([
      "pending",
      "paid",
      "cancelled",
    ]);
    expect(() => parseInvoiceStatus("refunded")).toThrow("Status invoice tidak dikenal");
  });

  it("memanggil RPC pencatatan pembayaran dengan parameter yang benar", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "payment-1", error: null });
    const client = { rpc } as unknown as typeof supabase;

    await expect(
      submitInvoicePayment(
        {
          invoiceId: "invoice-1",
          amount: 150_000,
          method: "transfer",
          proofUrl: "https://example.test/proof.png",
          notes: "Referensi bank 12345",
        },
        client,
      ),
    ).resolves.toBe("payment-1");

    expect(rpc).toHaveBeenCalledWith(
      "record_invoice_payment",
      expect.objectContaining({
        p_invoice_id: "invoice-1",
        p_amount: 150_000,
        p_payment_method: "transfer",
        p_proof_url: "https://example.test/proof.png",
        p_notes: "Referensi bank 12345",
      }),
    );
  });

  it("menghitung invoice lunas setelah status tersinkron oleh database", () => {
    expect(calculateInvoiceSummary([{ status: "paid", amount: 150_000 }])).toEqual({
      total: 150_000,
      paid: 150_000,
      pending: 0,
      percentage: 100,
    });
  });
});
