import { describe, expect, it } from "vitest";
import { resolveRole, roleById } from "@/lib/roles";

describe("role-aware navigation", () => {
  it("keeps the current role on shared pages like Notifikasi and Akun", () => {
    expect(resolveRole("coach", "/notifications")).toBe("coach");
    expect(resolveRole("referee", "/account")).toBe("referee");
  });

  it("keeps the active role when the URL owner is not verified", () => {
    expect(resolveRole("coach", "/parent/consent", undefined, ["coach"])).toBe("coach");
  });

  it("switches only to a verified owner role", () => {
    expect(resolveRole("coach", "/parent/consent", undefined, ["coach", "parent"])).toBe("parent");
    expect(
      resolveRole("parent", "/association/verification", undefined, ["parent", "association"]),
    ).toBe("association");
    expect(
      resolveRole("association", "/apssi", "chapters", ["association", "apssi_officer"]),
    ).toBe("apssi_officer");
  });

  it("points each specialist role to its current workflow", () => {
    expect(roleById("coach").tabs.map((tab) => tab.to)).toContain("/coach/match-lineup");
    expect(roleById("coach").tabs.map((tab) => tab.to)).toContain("/coach/report");
    expect(roleById("scout").tabs.map((tab) => tab.to)).toEqual([
      "/scout",
      "/scout/watchlist",
      "/tournament",
    ]);
    expect(
      roleById("association")
        .tabs.slice(0, 2)
        .map((tab) => tab.to),
    ).toEqual(["/association/verification", "/association"]);
    expect(roleById("association").owns).toEqual(["/association", "/association/verification"]);
    expect(roleById("apssi_officer").label).toBe("Pengurus APSSI");
    expect(roleById("apssi_officer").tabs.map((tab) => tab.search?.section)).toEqual([
      "chapters",
      "kta",
      "coaches",
      "discipline",
      "officials",
      "letters",
      "events",
      "intelligence",
    ]);
  });

  it("preserves the selected role on the legacy opportunities route", () => {
    expect(resolveRole("coach", "/opportunities")).toBe("coach");
    expect(resolveRole("scout", "/opportunities")).toBe("scout");
    expect(resolveRole("parent", "/opportunities")).toBe("parent");
  });
});
