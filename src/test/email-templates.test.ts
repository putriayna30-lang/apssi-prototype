import { describe, expect, it } from "vitest";
import {
  renderKtaStatusEmail,
  renderParentClaimApprovedEmail,
  renderSsbInvoiceEmail,
  supabaseConfirmSignupTemplate,
  supabaseResetPasswordTemplate,
} from "@/lib/email-templates";

describe("APSSI BolaID email templates", () => {
  it("keeps Supabase confirmation URLs and branded action labels intact", () => {
    expect(supabaseConfirmSignupTemplate).toContain("{{ .ConfirmationURL }}");
    expect(supabaseConfirmSignupTemplate).toContain("Konfirmasi Email Saya");
    expect(supabaseResetPasswordTemplate).toContain("{{ .ConfirmationURL }}");
    expect(supabaseResetPasswordTemplate).toContain("60 menit");
  });

  it("escapes user-provided content in transactional email HTML", () => {
    const message = renderKtaStatusEmail({
      coachName: "<Coach>",
      status: "rejected",
      registrationNumber: "KTA-123",
      rejectionReason: "<script>alert(1)</script>",
      nextSteps: "Hubungi pengurus",
    });

    expect(message.html).toContain("&lt;Coach&gt;");
    expect(message.html).toContain("&lt;script&gt;");
    expect(message.html).not.toContain("<script>");
  });

  it("includes parent-link and itemized invoice details", () => {
    const parentEmail = renderParentClaimApprovedEmail({
      guardianName: "Wali Pemain",
      childName: "Pemain Bola",
      clubName: "SSB Garuda",
    });
    const invoiceEmail = renderSsbInvoiceEmail({
      invoiceNumber: "INV-2026-001",
      amount: 150000,
      items: [
        { description: "Iuran latihan", amount: 100000 },
        { description: "Turnamen", amount: 50000 },
      ],
      paymentStatus: "unpaid",
    });

    expect(parentEmail.html).toContain("SSB Garuda");
    expect(parentEmail.text).toContain("terhubung");
    expect(invoiceEmail.html).toContain("INV-2026-001");
    expect(invoiceEmail.text).toContain("Iuran latihan");
  });
});
