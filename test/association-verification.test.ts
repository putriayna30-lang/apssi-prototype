import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({
  auth: { getUser: vi.fn() },
  rpc: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  approveClubVerification,
  assertAssociationAdmin,
  isClubLegalStatus,
  isCoachLicenseStatus,
} from "../src/lib/association";

describe("association verification statuses", () => {
  it("accepts only supported club legal statuses", () => {
    expect(["unverified", "pending", "verified", "rejected"].every(isClubLegalStatus)).toBe(true);
    expect(isClubLegalStatus("approved")).toBe(false);
  });

  it("accepts only supported coach license statuses", () => {
    expect(["pending", "verified", "rejected"].every(isCoachLicenseStatus)).toBe(true);
    expect(isCoachLicenseStatus("unverified")).toBe(false);
  });
});

describe("association review authorization", () => {
  beforeEach(() => vi.clearAllMocks());

  it("allows an association admin", () => {
    expect(() => assertAssociationAdmin(true)).not.toThrow();
  });

  it("rejects non-admin review attempts before calling the review RPC", async () => {
    supabaseMock.auth.getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    supabaseMock.rpc.mockResolvedValue({ data: false, error: null });

    await expect(approveClubVerification("club-1")).rejects.toThrow("admin asosiasi");
    expect(supabaseMock.rpc).toHaveBeenCalledTimes(1);
    expect(supabaseMock.rpc).toHaveBeenCalledWith("has_role", {
      _user_id: "user-1",
      _role: "admin",
    });
  });
});