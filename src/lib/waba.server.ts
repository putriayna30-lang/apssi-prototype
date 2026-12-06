type MetaApiError = {
  code?: number;
  error_subcode?: number;
  message?: string;
  fbtrace_id?: string;
};

type MetaApiResponse = {
  error?: MetaApiError;
  messages?: Array<{ id?: string }>;
};

export class WabaApiError extends Error {
  constructor(
    message: string,
    readonly metaCode?: number,
    readonly metaSubcode?: number,
  ) {
    super(message);
    this.name = "WabaApiError";
  }
}

function requiredConfig(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing WABA environment variable: ${name}`);
  return value;
}

function getWabaConfig() {
  const phoneNumberId = requiredConfig("META_WABA_PHONE_NUMBER_ID");
  const accessToken = requiredConfig("META_WABA_ACCESS_TOKEN");
  const templateName = requiredConfig("META_WABA_OTP_TEMPLATE_NAME");
  const language = process.env["META_WABA_OTP_TEMPLATE_LANG"]?.trim() || "id";
  if (!/^\d+$/.test(phoneNumberId) || !/^[a-z0-9_]+$/i.test(templateName)) {
    throw new Error("WABA phone number ID or template name has an invalid format.");
  }
  return { phoneNumberId, accessToken, templateName, language };
}

async function postMessage(
  phoneNumberId: string,
  accessToken: string,
  payload: Record<string, unknown>,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new WabaApiError("Tidak dapat terhubung ke WhatsApp Business API.");
  }

  const result = (await response.json().catch(() => ({}))) as MetaApiResponse;
  if (!response.ok || result.error) {
    const metaError = result.error;
    console.error("[waba] message rejected", {
      status: response.status,
      code: metaError?.code,
      subcode: metaError?.error_subcode,
      traceId: metaError?.fbtrace_id,
      message: metaError?.message,
    });
    throw new WabaApiError(
      metaError?.message || "WhatsApp Business API menolak pengiriman pesan.",
      metaError?.code,
      metaError?.error_subcode,
    );
  }
}

export async function sendWhatsappOtpMessage(input: {
  recipientDigits: string;
  otpCode: string;
}): Promise<void> {
  if (!/^62\d{8,12}$/.test(input.recipientDigits)) {
    throw new Error("Nomor penerima WhatsApp tidak valid.");
  }
  if (!/^\d{6}$/.test(input.otpCode)) throw new Error("Kode OTP harus terdiri dari 6 digit.");

  const { phoneNumberId, accessToken, templateName, language } = getWabaConfig();
  const templatePayload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: input.recipientDigits,
    type: "template",
    template: {
      name: templateName,
      language: { code: language },
      components: [
        { type: "body", parameters: [{ type: "text", text: input.otpCode }] },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: input.otpCode }],
        },
      ],
    },
  };

  try {
    await postMessage(phoneNumberId, accessToken, templatePayload);
    console.info("[waba] OTP template accepted by Meta.");
  } catch (error) {
    const isTemplateUnavailable =
      error instanceof WabaApiError && [132001, 132005, 132015].includes(error.metaCode ?? -1);
    const isDevelopment = ["development", "sandbox"].includes(
      process.env["META_WABA_ENVIRONMENT"]?.toLowerCase() ?? "",
    );
    const fallbackEnabled = process.env["META_WABA_ALLOW_TEXT_FALLBACK"] === "true";
    if (!isTemplateUnavailable || !isDevelopment || !fallbackEnabled) throw error;

    await postMessage(phoneNumberId, accessToken, {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: input.recipientDigits,
      type: "text",
      text: {
        preview_url: false,
        body: `Kode verifikasi APSSI BolaID Anda: ${input.otpCode}. Berlaku selama 5 menit. Jangan bagikan kode ini.`,
      },
    });
    console.warn("[waba] Used explicitly enabled development text fallback.");
  }
}
