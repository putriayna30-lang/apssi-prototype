#!/usr/bin/env bun
import process from "node:process";
import { renderSignupConfirmationPreview } from "../src/lib/email-templates";
import { sendTransactionalEmail, verifySmtpConnection } from "../src/lib/mailer.server";

const recipient = process.argv[2];
const requiredVariables = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_SECURE",
  "SMTP_USER",
  "SMTP_PASS",
  "SMTP_FROM_NAME",
  "SMTP_FROM_EMAIL",
];

if (!recipient) {
  console.error("Usage: bun run scripts/test-smtp.ts <email-tujuan>");
  process.exitCode = 1;
} else {
  const missing = requiredVariables.filter((name) => !process.env[name]?.trim());
  if (missing.length) {
    console.error(`Missing required .env value(s): ${missing.join(", ")}`);
    process.exitCode = 1;
  } else {
    const verification = await verifySmtpConnection();
    console.info(verification.message);

    if (!verification.ok) {
      process.exitCode = 1;
    } else {
      try {
        const appUrl = process.env["APP_URL"] || "https://apssi.id";
        const preview = renderSignupConfirmationPreview(new URL("/auth", appUrl).toString());
        const result = await sendTransactionalEmail({ to: recipient, ...preview });
        console.info(`Test email sent successfully (message ID: ${result.messageId}).`);
      } catch (error) {
        console.error(error instanceof Error ? error.message : "Unable to send test email.");
        process.exitCode = 1;
      }
    }
  }
}
