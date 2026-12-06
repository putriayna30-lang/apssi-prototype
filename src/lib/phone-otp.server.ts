import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

export type OtpPurpose = "auth" | "phone_verification" | "password_reset";

export type NormalizedIndonesianPhone = {
  e164: string;
  digits: string;
};

export type OtpAttempt = {
  id: string;
  hash: string;
  attempts: number;
  maxAttempts: number;
  userId: string | null;
  locked: boolean;
};

let adminClient: ReturnType<typeof createClient> | undefined;

const reservationSchema = z.object({
  allowed: z.boolean(),
  retry_after_seconds: z.number().int().nonnegative(),
  expires_at: z.string().nullable(),
});

const otpAttemptSchema = z.object({
  otp_id: z.string().uuid(),
  stored_hash: z.string().regex(/^[a-f0-9]{64}$/),
  attempt_count: z.number().int().nonnegative(),
  attempt_limit: z.number().int().positive(),
  stored_user_id: z.string().uuid().nullable(),
  is_locked: z.boolean(),
});

type OtpRpcResponse = { data: unknown; error: unknown };

async function callOtpRpc(name: string, args: Record<string, unknown>): Promise<OtpRpcResponse> {
  const client = getPhoneOtpAdminClient();
  const rpc = client.rpc as unknown as (
    this: typeof client,
    functionName: string,
    parameters: Record<string, unknown>,
  ) => Promise<OtpRpcResponse>;
  return rpc.call(client, name, args);
}

export function normalizeIndonesianPhone(input: string): NormalizedIndonesianPhone | null {
  const raw = input.trim();
  if (!raw || !/^[+\d\s().-]+$/.test(raw)) return null;

  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) {
    if (!digits.startsWith("62")) return null;
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
    if (!digits.startsWith("62")) return null;
  } else if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (!digits.startsWith("62")) {
    digits = `62${digits}`;
  }

  if (digits.length < 10 || digits.length > 14 || !/^628[1-9]\d{6,10}$/.test(digits)) {
    return null;
  }

  return { e164: `+${digits}`, digits };
}

export function generateSecureOtp(length = 6): string {
  if (!Number.isInteger(length) || length < 4 || length > 9) {
    throw new RangeError("OTP length must be an integer between 4 and 9.");
  }
  const minimum = 10 ** (length - 1);
  const maximumExclusive = 10 ** length;
  return randomInt(minimum, maximumExclusive).toString();
}

export function hashOtp(phone: string, otp: string, salt: string): string {
  return createHmac("sha256", salt).update(`${phone}:${otp}`).digest("hex");
}

export function verifyOtpHash(
  phone: string,
  otp: string,
  expectedHash: string,
  salt: string,
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(expectedHash)) return false;
  const actual = Buffer.from(hashOtp(phone, otp, salt), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function getOtpSecret(): string {
  const secret = process.env["WHATSAPP_OTP_SECRET"];
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("WHATSAPP_OTP_SECRET must contain at least 32 bytes.");
  }
  return secret;
}

export function getPhoneOtpAdminClient() {
  if (adminClient) return adminClient;
  const url = process.env["SUPABASE_URL"];
  const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !serviceRoleKey) {
    throw new Error("Server Supabase credentials are not configured.");
  }

  adminClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return adminClient;
}

export async function getUserIdFromAccessToken(accessToken: string | null): Promise<string | null> {
  if (!accessToken) return null;
  const { data, error } = await getPhoneOtpAdminClient().auth.getUser(accessToken);
  return error ? null : (data.user?.id ?? null);
}

export async function reservePhoneOtp(input: {
  phone: string;
  otpHash: string;
  purpose: OtpPurpose;
  userId: string | null;
}): Promise<{ allowed: boolean; retryAfterSeconds: number; expiresAt: string | null }> {
  const { data, error } = await callOtpRpc("reserve_phone_otp_request", {
    _phone: input.phone,
    _otp_hash: input.otpHash,
    _purpose: input.purpose,
    _user_id: input.userId,
  });
  if (error) throw new Error("Permintaan OTP tidak dapat diproses.");

  const row = reservationSchema.safeParse(Array.isArray(data) ? data[0] : data);
  if (!row.success) throw new Error("Respons pembatas OTP tidak valid.");
  return {
    allowed: row.data.allowed,
    retryAfterSeconds: row.data.retry_after_seconds,
    expiresAt: row.data.expires_at,
  };
}

export async function consumePhoneOtpAttempt(input: {
  phone: string;
  purpose: OtpPurpose;
  userId: string | null;
}): Promise<OtpAttempt | null> {
  const { data, error } = await callOtpRpc("consume_phone_otp_attempt", {
    _phone: input.phone,
    _purpose: input.purpose,
    _user_id: input.userId,
  });
  if (error) throw new Error("Verifikasi OTP tidak dapat diproses.");

  const row = otpAttemptSchema.safeParse(Array.isArray(data) ? data[0] : data);
  if (!row.success) return null;
  return {
    id: row.data.otp_id,
    hash: row.data.stored_hash,
    attempts: row.data.attempt_count,
    maxAttempts: row.data.attempt_limit,
    userId: row.data.stored_user_id,
    locked: row.data.is_locked,
  };
}

export async function completePhoneOtp(input: {
  id: string;
  phone: string;
  purpose: OtpPurpose;
  userId: string | null;
}): Promise<boolean> {
  const { data, error } = await callOtpRpc("complete_phone_otp", {
    _otp_id: input.id,
    _phone: input.phone,
    _purpose: input.purpose,
    _user_id: input.userId,
  });
  if (error) throw new Error("OTP tidak dapat diselesaikan.");
  return data === true;
}

export async function findVerifiedPhoneOwner(phone: string): Promise<string | null> {
  const result = await getPhoneOtpAdminClient()
    .from("profiles")
    .select("id")
    .eq("phone_number", phone)
    .not("phone_verified_at", "is", null)
    .maybeSingle();
  const { data, error } = result as unknown as {
    data: { id: string } | null;
    error: unknown;
  };
  if (error) throw new Error("Data verifikasi nomor tidak dapat dibaca.");
  return data?.id ?? null;
}

export async function assertPhoneAvailableToUser(phone: string, userId: string): Promise<void> {
  const admin = getPhoneOtpAdminClient();
  const [profileResult, existingResult] = await Promise.all([
    admin.from("profiles").select("id").eq("id", userId).maybeSingle(),
    admin
      .from("profiles")
      .select("id")
      .eq("phone_number", phone)
      .not("phone_verified_at", "is", null)
      .limit(1)
      .maybeSingle(),
  ]);
  const { data: profile, error: profileError } = profileResult as unknown as {
    data: { id: string } | null;
    error: unknown;
  };
  const { data: existing, error: existingError } = existingResult as unknown as {
    data: { id: string } | null;
    error: unknown;
  };
  if (profileError || existingError || !profile) {
    throw new Error("Profil akun tidak dapat diverifikasi.");
  }
  if (existing && existing.id !== userId) {
    throw new Error("Nomor WhatsApp sudah tertaut ke akun lain.");
  }
}

export async function getEmailForUser(userId: string): Promise<string | null> {
  const { data, error } = await getPhoneOtpAdminClient().auth.admin.getUserById(userId);
  if (error) return null;
  return data.user.email ?? null;
}
