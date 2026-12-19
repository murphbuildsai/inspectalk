import { afterEach, describe, expect, it, vi } from "vitest";
import { allowContact, contactEmail, contactFormEnabled, contactSchema, looksLikeSpam, MIN_FILL_MS, sendContactEmail } from "@/server/contact";
import { POST } from "@/app/api/contact/route";

const env = { RESEND_API_KEY: "re_test_placeholder", CONTACT_FROM_EMAIL: "Inspectalk <contact@inspectalk.app>" };
const valid = { name: "Dana", email: "dana@example.com", topic: "Support", message: "The report PDF will not download.", website: "", startedAt: 1_000 };

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function post(body: unknown, ip = "203.0.113.1", headers: Record<string, string> = { "x-sitescribe-client": "sitescribe-web" }) {
  return POST(new Request("http://localhost/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

describe("contact form input", () => {
  it("accepts a normal message and rejects bad ones", () => {
    expect(contactSchema.safeParse(valid).success).toBe(true);
    expect(contactSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...valid, message: "hi" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...valid, topic: "Other" }).success).toBe(false);
  });

  it("treats a filled spam trap or a too-fast submission as spam", () => {
    const input = contactSchema.parse(valid);
    expect(looksLikeSpam(input, input.startedAt + MIN_FILL_MS + 1)).toBe(false);
    expect(looksLikeSpam({ ...input, website: "https://spam.example" }, input.startedAt + 60_000)).toBe(true);
    expect(looksLikeSpam(input, input.startedAt + 500)).toBe(true);
  });

  it("sends to the support inbox with the visitor as reply-to and no header injection", () => {
    const mail = contactEmail(contactSchema.parse({ ...valid, name: "Dana\r\nBcc: x@evil.example" }), env.CONTACT_FROM_EMAIL);
    expect(mail.to).toEqual(["support@inspectalk.app"]);
    expect(mail.reply_to).toBe("dana@example.com");
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.text).toContain("The report PDF will not download.");
  });

  it("is enabled only when both settings are present", () => {
    expect(contactFormEnabled(env)).toBe(true);
    expect(contactFormEnabled({ RESEND_API_KEY: "x" })).toBe(false);
    expect(contactFormEnabled({})).toBe(false);
  });

  it("limits one address to five messages per window", () => {
    for (let i = 0; i < 5; i++) expect(allowContact("198.51.100.9", 0)).toBe(true);
    expect(allowContact("198.51.100.9", 1)).toBe(false);
  });
});

describe("sendContactEmail (Resend mocked)", () => {
  it("posts to Resend with the key and reports the result", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await sendContactEmail(contactSchema.parse(valid), env, fetchImpl as unknown as typeof fetch)).toBe("sent");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test_placeholder");
    expect(await sendContactEmail(contactSchema.parse(valid), {}, fetchImpl as unknown as typeof fetch)).toBe("not_configured");
    const failing = vi.fn(async () => new Response("{}", { status: 422 }));
    expect(await sendContactEmail(contactSchema.parse(valid), env, failing as unknown as typeof fetch)).toBe("failed");
  });
});

describe("POST /api/contact (Resend mocked)", () => {
  it("rejects callers without the client header", async () => {
    expect((await post(valid, "203.0.113.2", {})).status).toBe(403);
  });

  it("rejects bad input", async () => {
    expect((await post("{", "203.0.113.3")).status).toBe(400);
    expect((await post({ ...valid, email: "x" }, "203.0.113.3")).status).toBe(400);
  });

  it("answers bots like people but sends nothing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    const res = await post({ ...valid, website: "spam", startedAt: Date.now() - 60_000 }, "203.0.113.4");
    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a real-looking message and says when delivery isn't set up", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    expect((await post({ ...valid, startedAt: Date.now() - 60_000 }, "203.0.113.5")).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("CONTACT_FROM_EMAIL", "");
    expect((await post({ ...valid, startedAt: Date.now() - 60_000 }, "203.0.113.6")).status).toBe(503);
  });
});
