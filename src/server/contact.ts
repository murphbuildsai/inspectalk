import "server-only";
import { z } from "zod";
import { CONTACT_TOPICS, SUPPORT_EMAIL } from "@/lib/site-pages";

/**
 * Contact form delivery (D-091). Each inquiry is emailed to the support inbox through Resend's HTTP API
 * (no SDK). RESEND_API_KEY is server-only and never logged. Until both RESEND_API_KEY and CONTACT_FROM_EMAIL are
 * set, the Contact page shows the plain email button instead of the form.
 */

/** Submissions faster than this after the form loaded are treated as bots. */
export const MIN_FILL_MS = 3_000;

export const contactSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(200),
  topic: z.enum(CONTACT_TOPICS),
  message: z.string().trim().min(10).max(5_000),
  /** Hidden spam trap: people never see it, bots fill it in. */
  website: z.string().max(500).optional().default(""),
  /** Date.now() when the form was shown. */
  startedAt: z.number().int().nonnegative(),
});

export type ContactInput = z.infer<typeof contactSchema>;

export function contactFormEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.RESEND_API_KEY?.trim() && env.CONTACT_FROM_EMAIL?.trim());
}

/** True when the submission looks automated: the trap was filled or the form was sent too fast. */
export function looksLikeSpam(input: ContactInput, now = Date.now()): boolean {
  return input.website.trim() !== "" || now - input.startedAt < MIN_FILL_MS;
}

/** One line, no control characters, so a visitor's text can't add mail headers. */
function oneLine(value: string): string {
  return value.replace(/[\r\n\t\u0000-\u001f\u007f]+/g, " ").trim();
}

export function contactEmail(input: ContactInput, from: string) {
  const name = oneLine(input.name);
  return {
    from,
    to: [SUPPORT_EMAIL],
    reply_to: oneLine(input.email),
    subject: `[Inspectalk contact] ${input.topic} from ${name}`.slice(0, 200),
    text: [
      `Topic: ${input.topic}`,
      `Name: ${name}`,
      `Email: ${oneLine(input.email)}`,
      "",
      input.message,
      "",
      "Sent from the contact form on inspectalk.app. Reply to this email to answer the sender.",
    ].join("\n"),
  };
}

export async function sendContactEmail(
  input: ContactInput,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<"sent" | "not_configured" | "failed"> {
  const key = env.RESEND_API_KEY?.trim();
  const from = env.CONTACT_FROM_EMAIL?.trim();
  if (!key || !from) return "not_configured";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(contactEmail(input, from)),
      signal: controller.signal,
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timeout);
  }
}

/** Best effort, per server instance: at most LIMIT messages per window from one address. */
const WINDOW_MS = 10 * 60_000;
const LIMIT = 5;
const recent = new Map<string, number[]>();

export function allowContact(ip: string, now = Date.now()): boolean {
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= LIMIT) {
    recent.set(ip, hits);
    return false;
  }
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5_000) recent.clear();
  return true;
}
