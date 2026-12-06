import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendWhatsappOtpMessage } from "@/lib/waba.server";

const metaResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("Meta WhatsApp Cloud API client", () => {
  beforeEach(() => {
    vi.stubEnv("META_WABA_PHONE_NUMBER_ID", "1234567890");
    vi.stubEnv("META_WABA_ACCESS_TOKEN", "test-access-token");
    vi.stubEnv("META_WABA_OTP_TEMPLATE_NAME", "apssi_auth_otp");
    vi.stubEnv("META_WABA_OTP_TEMPLATE_LANG", "id");
    vi.stubEnv("META_WABA_ENVIRONMENT", "production");
    vi.stubEnv("META_WABA_ALLOW_TEXT_FALLBACK", "false");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(metaResponse(200, { messages: [{ id: "wamid.test" }] })),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends an authentication template with body and copy-code button values", async () => {
    await sendWhatsappOtpMessage({ recipientDigits: "6281234567890", otpCode: "123456" });

    const request = vi.mocked(fetch).mock.calls[0];
    expect(request?.[0]).toBe("https://graph.facebook.com/v21.0/1234567890/messages");
    const payload = JSON.parse(String(request?.[1]?.body));
    expect(payload.template.name).toBe("apssi_auth_otp");
    expect(payload.template.components[0].parameters[0].text).toBe("123456");
    expect(payload.template.components[1].parameters[0].text).toBe("123456");
    expect(request?.[1]?.headers).toMatchObject({ Authorization: "Bearer test-access-token" });
  });

  it("uses plain-text fallback only when explicitly enabled in sandbox", async () => {
    vi.stubEnv("META_WABA_ENVIRONMENT", "sandbox");
    vi.stubEnv("META_WABA_ALLOW_TEXT_FALLBACK", "true");
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        metaResponse(400, { error: { code: 132001, message: "Template unavailable" } }),
      )
      .mockResolvedValueOnce(metaResponse(200, { messages: [{ id: "wamid.fallback" }] }));

    await sendWhatsappOtpMessage({ recipientDigits: "6281234567890", otpCode: "123456" });

    const fallbackPayload = JSON.parse(String(vi.mocked(fetch).mock.calls[1]?.[1]?.body));
    expect(fallbackPayload.type).toBe("text");
    expect(fallbackPayload.text.body).toContain("123456");
  });

  it("never falls back to plain text in production", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      metaResponse(400, { error: { code: 132001, message: "Template unavailable" } }),
    );

    await expect(
      sendWhatsappOtpMessage({ recipientDigits: "6281234567890", otpCode: "123456" }),
    ).rejects.toThrow("Template unavailable");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
