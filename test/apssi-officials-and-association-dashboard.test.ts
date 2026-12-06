import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({
  auth: { getUser: vi.fn() },
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  assertUpsertOfficialInput,
  issueApssiEventCertificates,
  upsertApssiOfficial,
  type UpsertOfficialInput,
} from "@/lib/apssi";
import { fetchUpcomingApssiEvents } from "@/lib/apssi-events";
import {
  fetchActiveTournamentsMonitoring,
  fetchVerifiedClubsDirectory,
} from "@/lib/association";

function createQueryBuilder(data: unknown, count?: number) {
  const builder: Record<string, any> = {};
  for (const method of ["select", "eq", "in", "or", "order", "gte"]) {
    builder[method] = vi.fn(() => builder);
  }
  builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve({ data, error: null, count }).then(resolve, reject);
  return builder;
}

describe("APSSI official management and CPD issuance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMock.auth.getUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    supabaseMock.rpc.mockResolvedValue({ data: true, error: null });
  });

  it("rejects an invalid official position before calling the mutation RPC", async () => {
    const invalidInput = {
      chapterId: "chapter-1",
      userId: "user-1",
      position: "commissioner" as UpsertOfficialInput["position"],
      skNumber: "SK/001",
      tenureStart: "2026-01-01",
      tenureEnd: "2028-01-01",
    };

    expect(() => assertUpsertOfficialInput(invalidInput)).toThrow("Posisi jabatan tidak valid");
    await expect(upsertApssiOfficial(invalidInput)).rejects.toThrow("Posisi jabatan tidak valid");
    expect(supabaseMock.rpc).not.toHaveBeenCalled();
  });

  it("returns the issued CPD certificate count from the database RPC", async () => {
    supabaseMock.rpc.mockResolvedValue({ data: { event_id: "event-1", issued_count: 14 }, error: null });

    await expect(issueApssiEventCertificates("event-1")).resolves.toBe(14);
    expect(supabaseMock.rpc).toHaveBeenCalledWith("issue_event_certificates", { p_event_id: "event-1" });
  });

  it("rejects malformed certificate issuance responses", async () => {
    supabaseMock.rpc.mockResolvedValue({ data: { issued_count: "many" }, error: null });
    await expect(issueApssiEventCertificates("event-1")).rejects.toThrow("Respons penerbitan sertifikat tidak valid");
  });
});

describe("association dashboard data filters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMock.auth.getUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    supabaseMock.rpc.mockResolvedValue({ data: true, error: null });
  });

  it("loads submitted sanctions and open or ongoing tournaments", async () => {
    const tournamentBuilder = createQueryBuilder([{ id: "tournament-1", status: "ongoing" }]);
    supabaseMock.from.mockReturnValue(tournamentBuilder);

    await expect(fetchActiveTournamentsMonitoring()).resolves.toEqual([
      { id: "tournament-1", status: "ongoing" },
    ]);
    expect(tournamentBuilder.or).toHaveBeenCalledWith(
      "sanction_status.eq.submitted,status.in.(open_registration,ongoing)",
    );
  });

  it("returns only verified clubs with directory contact fields", async () => {
    const verifiedClub = {
      id: "club-1",
      name: "SSB Makassar",
      city: "Makassar",
      registration_number: "PSSI-001",
      contact_name: "Admin SSB",
      contact_phone: "0800000000",
      logo_url: null,
      legal_status: "verified",
    };
    supabaseMock.rpc.mockImplementation(async (functionName: string) =>
      functionName === "has_role"
        ? { data: true, error: null }
        : { data: [verifiedClub], error: null },
    );

    await expect(fetchVerifiedClubsDirectory()).resolves.toEqual([verifiedClub]);
    expect(supabaseMock.rpc).toHaveBeenCalledWith("get_verified_clubs_directory");
  });
});

describe("APSSI completed event certificate access", () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps completed events visible after their end date", async () => {
    const eventBuilder = createQueryBuilder([{ id: "event-completed", status: "completed" }]);
    supabaseMock.from.mockReturnValue(eventBuilder);

    await expect(fetchUpcomingApssiEvents()).resolves.toEqual([
      { id: "event-completed", status: "completed" },
    ]);
    expect(eventBuilder.or).toHaveBeenCalledWith(
      expect.stringMatching(/^status\.eq\.completed,end_date\.gte\./),
    );
  });
});
