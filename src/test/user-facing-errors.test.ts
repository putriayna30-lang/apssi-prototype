import { describe, expect, it } from "vitest";
import {
  accessErrorMessage,
  authCallbackErrorMessage,
  classifyAccessError,
} from "@/lib/user-facing-errors";

describe("user-facing access errors", () => {
  it("recognizes forbidden HTTP and authorization errors", () => {
    expect(classifyAccessError({ status: 403, message: "Forbidden" })).toBe("forbidden");
    expect(classifyAccessError(new Error("permission denied for table profiles"))).toBe("forbidden");
    expect(accessErrorMessage("forbidden")).toContain("403");
  });

  it("recognizes explicit missing-user errors without classifying unrelated missing records", () => {
    expect(classifyAccessError({ code: "user_not_found", message: "User not found" })).toBe("user-not-found");
    expect(classifyAccessError({ status: 401, code: "user_not_found", message: "User not found" })).toBe(
      "user-not-found",
    );
    expect(classifyAccessError(new Error("Akun tidak ditemukan"))).toBe("user-not-found");
    expect(classifyAccessError(new Error("Player not found"))).toBeNull();
    expect(accessErrorMessage("user-not-found")).toContain("buat akun BolaID baru");
  });

  it("recognizes 401 errors and maps expired callback links to recovery guidance", () => {
    expect(classifyAccessError({ status: 401, message: "Unauthorized" })).toBe("unauthorized");
    expect(accessErrorMessage("unauthorized")).toContain("Masuk kembali");
    expect(authCallbackErrorMessage("otp_expired", "Email link is invalid or has expired")).toContain(
      "Minta tautan konfirmasi atau reset yang baru",
    );
    expect(authCallbackErrorMessage("access_denied")).toContain("tidak berhasil");
  });
});