import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({
  auth: { getUser: vi.fn() },
  rpc: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  approveTournamentSanction,
  isRefereeIdCodeValid,
  rejectRefereeLicense,
  rejectTournamentSanction,
} from "../src/lib/association";

describe("sanction and referee input validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMock.auth.getUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    supabaseMock.rpc.mockResolvedValue({ data: true, error: null });
  });

  it("requires a non-empty sanction number for approval", async () => {
    await expect(approveTournamentSanction("tournament-1", " ")).rejects.toThrow(
      "Nomor SK perizinan wajib diisi",
    );
    expect(supabaseMock.rpc).not.toHaveBeenCalledWith(
      "review_tournament_sanction",
      expect.anything(),
    );
  });

  it("requires a reason when a tournament sanction is rejected", async () => {
    await expect(rejectTournamentSanction("tournament-1", " ")).rejects.toThrow(
      "Alasan penolakan wajib diisi",
    );
  });

  it("requires a reason when a referee license is rejected", async () => {
    await expect(rejectRefereeLicense("license-1", "\t")).rejects.toThrow(
      "Alasan penolakan wajib diisi",
    );
  });

  it("validates referee ID codes in the existing hyphenated ID format", () => {
    expect(isRefereeIdCodeValid("RF-IDN-0442")).toBe(true);
    expect(isRefereeIdCodeValid("RF-IDN-0442/")).toBe(false);
    expect(isRefereeIdCodeValid("rf-idn-0442")).toBe(false);
  });
});

describe("tournament sanction authorization", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects approval by a non-admin before calling the sanction RPC", async () => {
    supabaseMock.auth.getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    supabaseMock.rpc.mockResolvedValue({ data: false, error: null });

    await expect(
      approveTournamentSanction("tournament-1", "REK-PSSI-MKS/2026/XI/088"),
    ).rejects.toThrow("admin asosiasi");
    expect(supabaseMock.rpc).toHaveBeenCalledTimes(1);
    expect(supabaseMock.rpc).toHaveBeenCalledWith("has_role", {
      _user_id: "user-1",
      _role: "admin",
    });
  });
});