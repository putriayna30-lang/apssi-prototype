import { describe, expect, it } from "vitest";
import { isDashboardRoute, isPublicRoute } from "@/components/app-shell";

describe("app shell route groups", () => {
  it("keeps public, auth, and informational routes outside dashboard navigation", () => {
    for (const pathname of [
      "/",
      "/auth",
      "/auth/callback",
      "/auth/recovery",
      "/verify/kta",
      "/schedule",
      "/tournament",
      "/tournament/fixtures",
      "/match/123",
    ]) {
      expect(isPublicRoute(pathname), pathname).toBe(true);
      expect(isDashboardRoute(pathname), pathname).toBe(false);
    }
  });

  it("uses role navigation only for dashboard routes", () => {
    for (const pathname of [
      "/ssb",
      "/ssb/training",
      "/coach/assessment",
      "/parent/consent",
      "/player",
      "/organizer/draw",
      "/referee/profile",
      "/apssi",
      "/association/verification",
      "/scout/watchlist",
      "/payments",
      "/opportunities",
    ]) {
      expect(isDashboardRoute(pathname), pathname).toBe(true);
      expect(isPublicRoute(pathname), pathname).toBe(false);
    }
    expect(isDashboardRoute("/account")).toBe(false);
    expect(isDashboardRoute("/notifications")).toBe(false);
  });
});