import { describe, expect, it } from "vitest";
import { activeTab, getMobileTabs, resolveRole, roleById } from "@/lib/roles";

describe("mobile bottom navigation", () => {
  it("uses elevated center actions for SSB and Organizer", () => {
    const ssb = getMobileTabs(roleById("ssb"));
    expect(ssb.isElevated).toBe(true);
    expect(ssb.center?.shortLabel).toBe("Absen");
    expect(ssb.left.map((tab) => tab.shortLabel)).toEqual(["Beranda", "Roster"]);
    expect(ssb.right.map((tab) => tab.shortLabel)).toEqual(["Latihan"]);

    const organizer = getMobileTabs(roleById("organizer"));
    expect(organizer.isElevated).toBe(true);
    expect(organizer.center?.shortLabel).toBe("Check-in");
    expect(organizer.left.map((tab) => tab.shortLabel)).toEqual(["Kelola", "Bagan"]);
    expect(organizer.right.map((tab) => tab.shortLabel)).toEqual(["Hasil"]);
  });

  it("limits each mobile bar to five items and keeps Coach flat", () => {
    for (const roleId of ["coach", "ssb", "organizer", "apssi_officer"] as const) {
      const role = roleById(roleId);
      const mobile = getMobileTabs(role);
      const itemCount = mobile.left.length + mobile.right.length + Number(!!mobile.center) + Number(mobile.showMore);
      expect(itemCount).toBeLessThanOrEqual(5);
      if (role.tabs.length > 4) expect(mobile.showMore).toBe(true);
    }

    const coach = getMobileTabs(roleById("coach"));
    expect(coach.isElevated).toBe(false);
    expect([...coach.left, ...coach.right].map((tab) => tab.shortLabel)).toEqual([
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
      expect(mobile.left.length + mobile.right.length).toBeLessThanOrEqual(4);
      expect(mobile.showMore).toBe(role.tabs.length > 4);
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
