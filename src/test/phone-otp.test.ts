import { describe, expect, it } from "vitest";
import {
  generateSecureOtp,
  hashOtp,
  normalizeIndonesianPhone,
  verifyOtpHash,
} from "@/lib/phone-otp.server";

describe("Indonesian WhatsApp OTP utilities", () => {
  it.each([
    ["0812-3456-7890", "+6281234567890", "6281234567890"],
    ["+62 812 3456 7890", "+6281234567890", "6281234567890"],
    ["6281234567890", "+6281234567890", "6281234567890"],
    ["0062 812 3456 7890", "+6281234567890", "6281234567890"],
  ])("normalizes %s to E.164 and Meta recipient digits", (input, e164, digits) => {
    expect(normalizeIndonesianPhone(input)).toEqual({ e164, digits });
  });

  it.each(["", "021-555-0101", "+1 202 555 0199", "0812", "0812-1234-56789012", "62abc"])(
    "rejects invalid Indonesian mobile number %s",
    (input) => expect(normalizeIndonesianPhone(input)).toBeNull(),
  );

  it("generates a six-digit OTP and verifies its HMAC in constant-time helper", () => {
    const code = generateSecureOtp();
    const hash = hashOtp("+6281234567890", code, "test-secret");

    expect(code).toMatch(/^\d{6}$/);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyOtpHash("+6281234567890", code, hash, "test-secret")).toBe(true);
    expect(verifyOtpHash("+6281234567890", "000000", hash, "test-secret")).toBe(false);
  });
});
