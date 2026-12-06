import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rows: new Map<string, unknown>(), user: null as null | { id: string; user_metadata?: Record<string, unknown> } }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: mocks.from,
    auth: { getUser: vi.fn(async () => ({ data: { user: mocks.user }, error: null })) },
  },
}));

import {
  authCallbackUrl,
  isSafeAuthRedirect,
  resolvePostAuthRedirect,
  resolveSmartRedirect,
  safeAuthRedirect,
} from "@/lib/auth-redirect";

beforeEach(() => {
  mocks.rows.clear();
  mocks.user = null;
  mocks.from.mockImplementation((table: string) => {
    let roleFilter: string | undefined;
    let isClubAdminQuery = false;
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      in: vi.fn(),
      lte: vi.fn(),
      gte: vi.fn(),
      limit: vi.fn(),
      maybeSingle: vi.fn(),
    };
    query.select.mockReturnValue(query);
    query.in.mockImplementation((column: string, values: string[]) => {
      if (table === "club_members" && column === "role") {
        isClubAdminQuery = values.includes("admin");
      }
      return query;
    });
    query.lte.mockReturnValue(query);
    query.gte.mockReturnValue(query);
    query.eq.mockImplementation((column: string, value: string) => {
      if (column === "role") roleFilter = value;
      return query;
    });
    query.limit.mockReturnValue(query);
    query.maybeSingle.mockImplementation(async () => ({
      data:
        table === "club_members" && !isClubAdminQuery
          ? null
          : mocks.rows.get(`${table}:${roleFilter ?? ""}`) ?? mocks.rows.get(table) ?? null,
      error: null,
    }));
    return query;
  });
});

describe("auth callback redirects", () => {
  it("builds the callback on the current origin", () => {
    expect(authCallbackUrl("https://staging.bolaid.example")).toBe(
      "https://staging.bolaid.example/auth/callback",
    );
  });

  it("allows local return paths and rejects external redirect targets", () => {
    expect(safeAuthRedirect("/parent/claim")).toBe("/parent/claim");
    expect(isSafeAuthRedirect("/parent/claim")).toBe(true);
    expect(isSafeAuthRedirect("/\\evil.example")).toBe(false);
    expect(safeAuthRedirect("//evil.example/steal")).toBe("/account");
    expect(safeAuthRedirect("https://evil.example/steal")).toBe("/account");
    expect(safeAuthRedirect(undefined)).toBe("/account");
  });

  it("routes new users to activation before honoring a requested destination", async () => {
    mocks.rows.set("account_onboarding", { completed_at: null });

    await expect(resolvePostAuthRedirect("user-1", "/coach")).resolves.toBe("/activate");
  });

  it("honors safe destinations for active accounts before role verification", async () => {
    mocks.rows.set("account_onboarding", { completed_at: "2026-12-07T00:00:00Z" });

    await expect(resolvePostAuthRedirect("user-1", "/parent/claim")).resolves.toBe("/parent/claim");

    mocks.rows.set("player_links", { id: "parent-link" });
    await expect(resolvePostAuthRedirect("user-1", "/parent/claim")).resolves.toBe("/parent/claim");
    await expect(resolvePostAuthRedirect("user-1", "https://evil.example")).resolves.toBe("/parent");
  });

  it("routes a verified account to its selected role dashboard when it has no active role", async () => {
    mocks.rows.set("account_onboarding", {
      completed_at: "2026-12-07T00:00:00Z",
      selected_intent: "club_admin",
    });

    await expect(resolvePostAuthRedirect("user-1")).resolves.toBe("/ssb");
  });

  it("resolves the highest-priority database role", async () => {
    mocks.rows.set("coach_apssi_profiles", { id: "coach-profile" });

    await expect(resolveSmartRedirect("user-1")).resolves.toBe("/coach");
  });

  it("checks parent links and role assignments before falling back to account", async () => {
    mocks.rows.set("player_links", { id: "parent-link" });
    await expect(resolveSmartRedirect("user-1")).resolves.toBe("/parent");

    mocks.rows.clear();
    mocks.rows.set("club_members", { id: "club-membership" });
    await expect(resolveSmartRedirect("user-1")).resolves.toBe("/ssb");

    mocks.rows.clear();
    mocks.rows.set("referee_licenses", { id: "referee-license" });
    await expect(resolveSmartRedirect("user-1")).resolves.toBe("/referee");

    mocks.rows.clear();
    mocks.rows.set("user_roles:organizer", { id: "organizer-role" });
    await expect(resolveSmartRedirect("user-1")).resolves.toBe("/organizer");

    mocks.rows.clear();
    mocks.rows.set("user_roles:admin", { id: "association-role" });
    await expect(resolveSmartRedirect("user-1")).resolves.toBe("/association");

    mocks.rows.clear();
    await expect(resolveSmartRedirect("user-1")).resolves.toBe("/account");
  });

});
