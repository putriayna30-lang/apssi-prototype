import { describe, expect, it } from "vitest";
import { calculateInvoiceSummary, filterInvoicesByPlayer } from "../src/lib/finance";

describe("calculateInvoiceSummary", () => {
  it("menghitung total, lunas, tunggakan, dan persentase", () => {
    expect(calculateInvoiceSummary([
      { status: "pending", amount: 150_000 },
      { status: "paid", amount: 100_000 },
      { status: "cancelled", amount: 999_000 },
    ])).toEqual({ total: 250_000, paid: 100_000, pending: 150_000, percentage: 40 });
  });

  it("mengembalikan nol secara deterministik untuk daftar kosong", () => {
    expect(calculateInvoiceSummary([])).toEqual({ total: 0, paid: 0, pending: 0, percentage: 0 });
  });

  it("menjadikan tagihan cancelled tidak terhitung sebagai tunggakan", () => {
    expect(calculateInvoiceSummary([
      { status: "cancelled", amount: 250_000 },
    ])).toEqual({ total: 0, paid: 0, pending: 0, percentage: 0 });
  });
});

describe("filterInvoicesByPlayer", () => {
  it("memfilter hanya invoice milik pemain yang dipilih", () => {
    const result = filterInvoicesByPlayer([
      { id: "1", player_id: "p1", title: "SPP" },
      { id: "2", player_id: "p2", title: "SPP" },
    ], "p1");

    expect(result.map((invoice) => invoice.id)).toEqual(["1"]);
  });
});
