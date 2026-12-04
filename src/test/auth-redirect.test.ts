import { describe, expect, it } from "vitest";
import { authCallbackUrl, safeAuthRedirect } from "@/lib/auth-redirect";

describe("auth callback redirects", () => {
  it("builds the callback on the current origin", () => {
    expect(authCallbackUrl("https://staging.bolaid.example")).toBe(
      "https://staging.bolaid.example/auth/callback",
    );
  });

  it("allows local return paths and rejects external redirect targets", () => {
    expect(safeAuthRedirect("/parent/claim")).toBe("/parent/claim");
    expect(safeAuthRedirect("//evil.example/steal")).toBe("/account");
    expect(safeAuthRedirect("https://evil.example/steal")).toBe("/account");
    expect(safeAuthRedirect(undefined)).toBe("/account");
  });
});
