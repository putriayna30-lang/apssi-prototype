import { beforeEach, describe, expect, it, vi } from "vitest";

const storageMock = vi.hoisted(() => ({ from: vi.fn(), createSignedUrl: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    supabaseUrl: "https://example.supabase.co",
    storage: { from: storageMock.from },
  },
}));

import { getSecureSignedUrl, isStoragePath, sanitizeStoragePath } from "@/lib/storage-security";
import {
  filterAssociationAuditLogs,
  type AssociationAuditLog,
} from "@/lib/association";
import {
  exportAuditLogsToCsv,
  formatAssociationAuditLogsCsv,
} from "@/lib/export-reports";

const auditFixture: AssociationAuditLog = {
  id: "log-1",
  actor_user_id: "user-actor",
  actor_name: "Admin Asosiasi",
  action_type: "verify_payment",
  target_type: "payment",
  target_id: "payment-123",
  target_name: "Pemain A · Iuran U-12",
  notes: "Bukti sesuai",
  metadata: {},
  created_at: "2026-12-06T10:00:00.000Z",
};

describe("private storage security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storageMock.from.mockReturnValue({ createSignedUrl: storageMock.createSignedUrl });
    storageMock.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://example.supabase.co/storage/v1/object/sign/payment-proofs/path?token=abc" },
      error: null,
    });
  });

  it("rejects empty and traversal paths and normalizes leading slashes", () => {
    expect(() => sanitizeStoragePath("")).toThrow("Path dokumen tidak valid.");
    expect(() => sanitizeStoragePath("user/../private.pdf")).toThrow("Path dokumen tidak valid.");
    expect(() => sanitizeStoragePath("%2e%2e/private.pdf")).toThrow("Path dokumen tidak valid.");
    expect(sanitizeStoragePath("//user/invoice/proof.pdf")).toBe("user/invoice/proof.pdf");
  });

  it("requests a 300-second signed URL and accepts a trusted legacy public URL", async () => {
    const signedUrl = await getSecureSignedUrl(
      "payment-proofs",
      "https://example.supabase.co/storage/v1/object/public/payment-proofs/user/invoice/proof.pdf",
    );

    expect(storageMock.from).toHaveBeenCalledWith("payment-proofs");
    expect(storageMock.createSignedUrl).toHaveBeenCalledWith("user/invoice/proof.pdf", 300);
    expect(signedUrl).toContain("/object/sign/");
    expect(isStoragePath("user/invoice/proof.pdf")).toBe(true);
    expect(isStoragePath("https://other.example/proof.pdf")).toBe(false);
  });

  it("formats audit CSV with WIB time, action, actor, and target columns", () => {
    const csv = formatAssociationAuditLogsCsv([auditFixture]);

    expect(csv).toContain('"Waktu (ISO/WIB)","Tipe Aksi","Pelaku","Target ID","Nama Target","Catatan"');
    expect(csv).toContain('"2026-12-06 17:00:00 WIB","Verifikasi Pembayaran","Admin Asosiasi","payment-123","Pemain A · Iuran U-12","Bukti sesuai"');
  });

  it("downloads the audit CSV with the dated association filename", () => {
    const createObjectUrl = vi.fn(() => "blob:audit");
    const revokeObjectUrl = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: createObjectUrl, revokeObjectURL: revokeObjectUrl });
    let downloadName = "";
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadName = this.download;
      });

    exportAuditLogsToCsv([auditFixture]);

    expect(downloadName).toMatch(/^audit-trail-asosiasi-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(createObjectUrl).toHaveBeenCalledWith(expect.any(Blob));
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:audit");
    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("filters payment verification events", () => {
    const otherEvent = { ...auditFixture, id: "log-2", action_type: "verify_club", target_type: "club" };

    expect(filterAssociationAuditLogs([auditFixture, otherEvent], "payment")).toEqual([auditFixture]);
  });
});