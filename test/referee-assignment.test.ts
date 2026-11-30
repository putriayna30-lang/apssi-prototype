import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  assignMatchReferee,
  confirmMatchAssignment,
  fetchAccreditedReferees,
  submitMatchRefereeReport,
  validateMatchRefereeReport,
} from "../src/lib/referee";

describe("referee assignment and match reports", () => {
  beforeEach(() => vi.clearAllMocks());

  it("assigns a referee with a verified, current license through the RPC", async () => {
    supabaseMock.rpc.mockResolvedValue({ error: null });

    await expect(assignMatchReferee("match-1", "referee-1")).resolves.toBeUndefined();
    expect(supabaseMock.rpc).toHaveBeenCalledWith("assign_match_referee", {
      p_match_id: "match-1",
      p_referee_user_id: "referee-1",
    });
  });

  it("supports cancelling a referee assignment", async () => {
    supabaseMock.rpc.mockResolvedValue({ error: null });

    await expect(assignMatchReferee("match-1", null)).resolves.toBeUndefined();
    expect(supabaseMock.rpc).toHaveBeenCalledWith("assign_match_referee", {
      p_match_id: "match-1",
      p_referee_user_id: null,
    });
  });

  it("supports replacing an existing referee assignment", async () => {
    supabaseMock.rpc.mockResolvedValue({ error: null });

    await assignMatchReferee("match-1", "referee-2");
    expect(supabaseMock.rpc).toHaveBeenCalledWith("assign_match_referee", {
      p_match_id: "match-1",
      p_referee_user_id: "referee-2",
    });
  });

  it("propagates the RPC rejection when the referee has no verified license", async () => {
    const error = new Error("Wasit belum terakreditasi asosiasi atau lisensi telah kedaluwarsa");
    supabaseMock.rpc.mockResolvedValue({ error });

    await expect(assignMatchReferee("match-1", "referee-unverified")).rejects.toBe(error);
  });

  it("propagates the RPC rejection when the referee has an active disciplinary sanction", async () => {
    const error = new Error("Wasit sedang dalam masa sanksi Komdis dan tidak dapat ditugaskan");
    supabaseMock.rpc.mockResolvedValue({ error });

    await expect(assignMatchReferee("match-1", "referee-sanctioned")).rejects.toBe(error);
  });

  it("confirms a referee assignment through the RPC", async () => {
    supabaseMock.rpc.mockResolvedValue({ error: null });

    await expect(confirmMatchAssignment("match-1")).resolves.toBeUndefined();
    expect(supabaseMock.rpc).toHaveBeenCalledWith("confirm_match_assignment", {
      p_match_id: "match-1",
    });
  });

  it("submits referee notes and an incident report through the RPC", async () => {
    supabaseMock.rpc.mockResolvedValue({ error: null });

    await expect(
      submitMatchRefereeReport("match-1", "  Catatan wasit  ", "  Insiden  "),
    ).resolves.toBeUndefined();
    expect(supabaseMock.rpc).toHaveBeenCalledWith("submit_match_referee_report", {
      p_match_id: "match-1",
      p_referee_notes: "Catatan wasit",
      p_incident_report: "Insiden",
    });
  });

  it("rejects an empty official report without calling the RPC", async () => {
    await expect(submitMatchRefereeReport("match-1", "  ", "\n", "completed")).rejects.toThrow(
      "Isi catatan wasit atau laporan insiden",
    );
    expect(supabaseMock.rpc).not.toHaveBeenCalled();
  });

  it("rejects report submission before the match is completed", async () => {
    await expect(
      submitMatchRefereeReport("match-1", "Catatan", "", "in_progress"),
    ).rejects.toThrow("hanya dapat dikirim setelah pertandingan selesai");
    expect(supabaseMock.rpc).not.toHaveBeenCalled();
    expect(() => validateMatchRefereeReport("Catatan", "", "scheduled")).toThrow(
      "hanya dapat dikirim setelah pertandingan selesai",
    );
  });

  it("fetches current accredited licenses and joins display names from profiles", async () => {
    const licenseQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      or: vi.fn(),
      order: vi.fn(),
    };
    const profileQuery = { select: vi.fn(), in: vi.fn() };
    licenseQuery.select.mockReturnValue(licenseQuery);
    licenseQuery.eq.mockReturnValue(licenseQuery);
    licenseQuery.or.mockReturnValue(licenseQuery);
    licenseQuery.order.mockResolvedValue({
      data: [
        {
          referee_user_id: "referee-1",
          referee_name: "Nama dari lisensi",
          referee_id_code: "REF-001",
          license_level: "C2_PROVINCIAL",
          expiry_date: "2027-12-31",
        },
      ],
      error: null,
    });
    profileQuery.select.mockReturnValue(profileQuery);
    profileQuery.in.mockResolvedValue({
      data: [{ id: "referee-1", display_name: "Nama Profil" }],
      error: null,
    });
    supabaseMock.from.mockImplementation((table: string) =>
      table === "referee_licenses" ? licenseQuery : profileQuery,
    );

    await expect(fetchAccreditedReferees()).resolves.toEqual([
      {
        userId: "referee-1",
        name: "Nama Profil",
        licenseLevel: "C2_PROVINCIAL",
        registrationCode: "REF-001",
        expiryDate: "2027-12-31",
      },
    ]);
    expect(licenseQuery.eq).toHaveBeenCalledWith("status", "verified");
    expect(licenseQuery.or).toHaveBeenCalledWith(expect.stringMatching(/^expiry_date\.is\.null,expiry_date\.gte\.\d{4}-\d{2}-\d{2}$/));
    expect(profileQuery.in).toHaveBeenCalledWith("id", ["referee-1"]);
  });
});