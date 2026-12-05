import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCoachLicenseSubmission,
  validateCoachKtaIdentity,
} from "@/lib/coach-lifecycle";

const database = vi.hoisted(() => ({
  from: vi.fn(),
  filters: [] as Array<[string, string]>,
}));

vi.mock("@/integrations/supabase/discipline.types", () => ({
  disciplineSupabase: { from: database.from },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: vi.fn() } },
}));

import { fetchCoachApssiProfiles } from "@/lib/apssi";

beforeEach(() => {
  database.filters.length = 0;
  database.from.mockImplementation((table: string) => {
    const query = {
      select: vi.fn(),
      in: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
    };
    query.select.mockReturnValue(query);
    query.in.mockReturnValue(query);
    query.eq.mockImplementation((column: string, value: string) => {
      database.filters.push([column, value]);
      return query;
    });
    query.order.mockImplementation(async () => ({
      data:
        table === "coach_apssi_profiles"
          ? [{ id: "profile-1", coach_user_id: "coach-1", full_name: "Coach" }]
          : [{ coach_user_id: "coach-1", license_level: "PSSI_D", status: "verified" }],
      error: null,
    }));
    return query;
  });
});

describe("coach lifecycle validation", () => {
  it("creates license submissions with pending status", () => {
    expect(
      buildCoachLicenseSubmission({
        coachUserId: "coach-1",
        coachName: "Coach Example",
        licenseLevel: "PSSI_D",
        licenseNumber: " PSSI-D-2024-0012 ",
        issuedYear: 2024,
      }),
    ).toMatchObject({
      coach_user_id: "coach-1",
      coach_name: "Coach Example",
      license_number: "PSSI-D-2024-0012",
      status: "pending",
    });
  });

  it("requires a 16-digit NIK and a valid non-future birth date", () => {
    expect(validateCoachKtaIdentity({ nik: "1234", birthDate: "2000-01-01" })).toMatch(/16 angka/);
    expect(validateCoachKtaIdentity({ nik: "1234567890123456", birthDate: "" })).toMatch(
      /Tanggal lahir/,
    );
    expect(
      validateCoachKtaIdentity({ nik: "1234567890123456", birthDate: "2000-01-01" }),
    ).toBeNull();
  });

  it("filters the license query to verified records", async () => {
    await fetchCoachApssiProfiles();
    expect(database.filters).toContainEqual(["status", "verified"]);
  });
});
