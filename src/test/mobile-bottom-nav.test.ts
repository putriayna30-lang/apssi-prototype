import { describe, expect, it } from "vitest";
import { activeTab, getMobileTabs, resolveRole, roleById } from "@/lib/roles";

describe("mobile bottom navigation", () => {
  it("limits Coach, SSB, Organizer, and APSSI to 4 primary tabs plus More", () => {
    for (const roleId of ["coach", "ssb", "organizer", "apssi_officer"] as const) {
      const role = roleById(roleId);
      const mobile = getMobileTabs(role);
      expect(mobile.primary.length).toBeLessThanOrEqual(4);
      if (role.tabs.length > 4) {
        expect(mobile.showMore).toBe(true);
        expect(mobile.primary.length + 1).toBeLessThanOrEqual(5);
      }
    }

    expect(getMobileTabs(roleById("coach")).primary.map((tab) => tab.shortLabel)).toEqual([
      "Beranda",
      "Laga",
      "Nilai",
      "Materi",
    ]);
  });

  it("keeps direct navigation for roles with 4 tabs or fewer", () => {
    for (const roleId of ["parent", "player", "referee", "scout", "association"] as const) {
      const role = roleById(roleId);
      const mobile = getMobileTabs(role);
      expect(mobile.primary.length).toBeLessThanOrEqual(5);
      expect(mobile.showMore).toBe(false);
    }
  });

  it("keeps activeTab and resolveRole valid after navigation from secondary drawer routes", () => {
    const coach = roleById("coach");
    const coachCommunity = coach.tabs.find((tab) => tab.to === "/coach/community");
    expect(coachCommunity?.shortLabel).toBe("Komunitas");
    expect(activeTab(coach.tabs, "/coach/community")?.to).toBe("/coach/community");
    expect(resolveRole("coach", "/coach/community")).toBe("coach");

    const apssi = roleById("apssi_officer");
    expect(activeTab(apssi.tabs, "/apssi", "intelligence")?.search?.section).toBe("intelligence");
    expect(resolveRole("apssi_officer", "/apssi", "intelligence")).toBe("apssi_officer");
  });
});
