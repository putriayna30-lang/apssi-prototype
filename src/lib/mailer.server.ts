import nodemailer, { type Transporter } from "nodemailer";
import { z } from "zod";

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  dkim?: { domainName: string; keySelector: string; privateKey: string };
};

let transporter: Transporter | undefined;
let transporterConfig: SmtpConfig | undefined;

const requiredValue = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing SMTP environment variable: ${name}`);
  return value;
};

function readSmtpConfig(): SmtpConfig {
  const host = requiredValue("SMTP_HOST");
  const port = Number(requiredValue("SMTP_PORT"));
  const secureValue = requiredValue("SMTP_SECURE").toLowerCase();
  const user = requiredValue("SMTP_USER");
  const pass = requiredValue("SMTP_PASS");
  const fromName = requiredValue("SMTP_FROM_NAME");
  const fromEmail = z.string().email().parse(requiredValue("SMTP_FROM_EMAIL"));

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid port number.");
  }
  if (secureValue !== "true" && secureValue !== "false") {
    throw new Error("SMTP_SECURE must be either true or false.");
  }
  if ((port === 465 && secureValue !== "true") || (port === 587 && secureValue !== "false")) {
    throw new Error("Use SMTP_SECURE=true for port 465 and SMTP_SECURE=false for port 587.");
  }

  const dkimDomain = process.env["SMTP_DKIM_DOMAIN"]?.trim();
  const dkimSelector = process.env["SMTP_DKIM_SELECTOR"]?.trim();
  const dkimPrivateKey = process.env["SMTP_DKIM_PRIVATE_KEY"]?.replace(/\\n/g, "\n");
  const hasAnyDkimValue = dkimDomain || dkimSelector || dkimPrivateKey;
  if (hasAnyDkimValue && !(dkimDomain && dkimSelector && dkimPrivateKey)) {
    throw new Error(
      "Configure SMTP_DKIM_DOMAIN, SMTP_DKIM_SELECTOR, and SMTP_DKIM_PRIVATE_KEY together.",
    );
  }

  return {
    host,
    port,
    secure: secureValue === "true",
    user,
    pass,
    fromName,
    fromEmail,
    ...(dkimDomain && dkimSelector && dkimPrivateKey
      ? { dkim: { domainName: dkimDomain, keySelector: dkimSelector, privateKey: dkimPrivateKey } }
      : {}),
  };
}

function getTransporter(config: SmtpConfig) {
  if (
    !transporter ||
    transporterConfig?.host !== config.host ||
    transporterConfig?.port !== config.port ||
    transporterConfig?.user !== config.user
  ) {
    transporterConfig = config;
    transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      requireTLS: !config.secure,
      auth: { user: config.user, pass: config.pass },
      tls: { minVersion: "TLSv1.2" },
      ...(config.dkim ? { dkim: config.dkim } : {}),
    });
  }
  return transporter;
}

function safeDiagnostic(error: unknown, password: string) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replaceAll(password, "[redacted]");
}

export async function verifySmtpConnection(): Promise<{ ok: boolean; message: string }> {
  let config: SmtpConfig | undefined;
  try {
    config = readSmtpConfig();
    await getTransporter(config).verify();
    return { ok: true, message: `SMTP connection verified (${config.host}:${config.port}).` };
  } catch (error) {
    const message = config
      ? safeDiagnostic(error, config.pass)
      : error instanceof Error
        ? error.message
        : "SMTP configuration is invalid.";
    console.error("[transactional-email] SMTP verification failed:", message);
    return { ok: false, message: `SMTP connection failed: ${message}` };
  }
}

const emailAddressSchema = z.string().trim().email().max(254);

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ messageId: string }> {
  const to = emailAddressSchema.parse(input.to);
  const config = readSmtpConfig();
  try {
    const result = await getTransporter(config).sendMail({
      from: { name: config.fromName, address: config.fromEmail },
      to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      headers: { "X-Auto-Response-Suppress": "All" },
    });
    console.info("[transactional-email] sent", { messageId: result.messageId });
    return { messageId: result.messageId };
  } catch (error) {
    console.error("[transactional-email] send failed:", safeDiagnostic(error, config.pass));
    throw new Error("Email gagal dikirim. Periksa konfigurasi SMTP dan log server.");
  }
}
