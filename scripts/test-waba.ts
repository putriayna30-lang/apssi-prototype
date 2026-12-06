#!/usr/bin/env bun
import process from "node:process";
import { generateSecureOtp, normalizeIndonesianPhone } from "../src/lib/phone-otp.server";
import { sendWhatsappOtpMessage } from "../src/lib/waba.server";

const input = process.argv[2];
if (!input) {
  console.error("Usage: bun run scripts/test-waba.ts <nomor_wa_tujuan>");
  process.exitCode = 1;
} else {
  const phone = normalizeIndonesianPhone(input);
  if (!phone) {
    console.error("Nomor WhatsApp Indonesia tidak valid.");
    process.exitCode = 1;
  } else {
    try {
      const code = generateSecureOtp();
      console.info(`Nomor valid (${phone.e164}); generated a six-digit test OTP.`);
      await sendWhatsappOtpMessage({ recipientDigits: phone.digits, otpCode: code });
      console.info("Meta accepted the WhatsApp test message. The OTP was not printed.");
    } catch (error) {
      console.error(error instanceof Error ? error.message : "WABA test send failed.");
      process.exitCode = 1;
    }
  }
}
