import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const requestInputSchema = z.object({
  phone: z.string().trim().min(1).max(40),
  purpose: z.enum(["auth", "phone_verification"]),
});

const verifyInputSchema = z.object({
  phone: z.string().trim().min(1).max(40),
  code: z.string().regex(/^\d{6}$/),
  purpose: z.enum(["auth", "phone_verification"]),
});

async function getCurrentUserId(): Promise<string | null> {
  const { getRequest } = await import("@tanstack/react-start/server");
  const authorization = getRequest().headers.get("authorization");
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;
  const { getUserIdFromAccessToken } = await import("@/lib/phone-otp.server");
  return getUserIdFromAccessToken(accessToken);
}

export const requestWhatsappOtpFn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => requestInputSchema.parse(data))
  .handler(async ({ data }) => {
    const [phoneOtp, waba] = await Promise.all([
      import("@/lib/phone-otp.server"),
      import("@/lib/waba.server"),
    ]);
    const normalized = phoneOtp.normalizeIndonesianPhone(data.phone);
    if (!normalized) {
      return { success: false as const, message: "Format nomor WhatsApp tidak valid." };
    }

    const userId = data.purpose === "phone_verification" ? await getCurrentUserId() : null;
    if (data.purpose === "phone_verification" && !userId) {
      return { success: false as const, message: "Masuk untuk memverifikasi nomor WhatsApp." };
    }
    if (userId) await phoneOtp.assertPhoneAvailableToUser(normalized.e164, userId);

    const loginOwner =
      data.purpose === "auth" ? await phoneOtp.findVerifiedPhoneOwner(normalized.e164) : null;
    const code = phoneOtp.generateSecureOtp();
    const otpHash = phoneOtp.hashOtp(normalized.e164, code, phoneOtp.getOtpSecret());
    const reservation = await phoneOtp.reservePhoneOtp({
      phone: normalized.e164,
      otpHash,
      purpose: data.purpose,
      userId,
    });
    if (!reservation.allowed) {
      return {
        success: false as const,
        cooldownSeconds: reservation.retryAfterSeconds,
        message:
          reservation.retryAfterSeconds >= 60
            ? "Batas permintaan OTP tercapai. Coba lagi setelah beberapa saat."
            : "Tunggu sebelum meminta kode OTP baru.",
      };
    }
    if (!reservation.expiresAt) throw new Error("Waktu kedaluwarsa OTP tidak tersedia.");

    try {
      if (data.purpose === "phone_verification" || loginOwner) {
        await waba.sendWhatsappOtpMessage({ recipientDigits: normalized.digits, otpCode: code });
      }
    } catch (error) {
      if (data.purpose === "phone_verification") {
        console.error("[phone-otp] WhatsApp delivery failed.");
        throw new Error("Kode OTP tidak dapat dikirim. Coba lagi setelah masa tunggu berakhir.");
      }
      console.error(
        "[phone-otp] Login OTP delivery failed.",
        error instanceof Error ? error.name : "unknown",
      );
    }

    return {
      success: true as const,
      cooldownSeconds: 60,
      expiresAt: reservation.expiresAt,
    };
  });

export const verifyWhatsappOtpFn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => verifyInputSchema.parse(data))
  .handler(async ({ data }) => {
    const phoneOtp = await import("@/lib/phone-otp.server");
    const normalized = phoneOtp.normalizeIndonesianPhone(data.phone);
    if (!normalized) {
      return { success: false as const, message: "Kode OTP tidak valid atau kedaluwarsa." };
    }

    const userId = data.purpose === "phone_verification" ? await getCurrentUserId() : null;
    if (data.purpose === "phone_verification" && !userId) {
      return { success: false as const, message: "Masuk untuk memverifikasi nomor WhatsApp." };
    }

    const attempt = await phoneOtp.consumePhoneOtpAttempt({
      phone: normalized.e164,
      purpose: data.purpose,
      userId,
    });
    if (!attempt) {
      return { success: false as const, message: "Kode OTP tidak valid atau kedaluwarsa." };
    }
    if (attempt.locked) {
      return {
        success: false as const,
        message: "Terlalu banyak percobaan salah. Minta kode baru.",
      };
    }
    if (
      !phoneOtp.verifyOtpHash(normalized.e164, data.code, attempt.hash, phoneOtp.getOtpSecret())
    ) {
      return { success: false as const, message: "Kode OTP tidak valid atau kedaluwarsa." };
    }

    const completed = await phoneOtp.completePhoneOtp({
      id: attempt.id,
      phone: normalized.e164,
      purpose: data.purpose,
      userId,
    });
    if (!completed) {
      return { success: false as const, message: "Kode OTP tidak valid atau kedaluwarsa." };
    }

    if (data.purpose === "phone_verification") {
      return { success: true as const, message: "Nomor WhatsApp berhasil diverifikasi." };
    }

    const ownerId = await phoneOtp.findVerifiedPhoneOwner(normalized.e164);
    const email = ownerId ? await phoneOtp.getEmailForUser(ownerId) : null;
    if (!ownerId || !email) {
      return { success: false as const, message: "Kode OTP tidak valid atau kedaluwarsa." };
    }

    const redirectTo = process.env["WHATSAPP_AUTH_REDIRECT_URL"] || process.env["APP_URL"];
    if (!redirectTo) throw new Error("WHATSAPP_AUTH_REDIRECT_URL is not configured.");
    const redirectUrl = new URL(redirectTo);
    if (redirectUrl.protocol !== "https:" && redirectUrl.hostname !== "localhost") {
      throw new Error("WhatsApp auth redirect URL must use HTTPS.");
    }

    const admin = phoneOtp.getPhoneOtpAdminClient();
    const { data: link, error } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: { redirectTo: redirectUrl.toString() },
    });
    if (error || !link.properties.action_link) {
      console.error("[phone-otp] Supabase magic link creation failed.");
      throw new Error("Login tidak dapat diselesaikan. Minta kode OTP baru.");
    }

    return {
      success: true as const,
      message: "Nomor WhatsApp berhasil diverifikasi.",
      actionLink: link.properties.action_link,
    };
  });
