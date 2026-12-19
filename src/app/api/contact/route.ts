import { NextResponse } from "next/server";
import { checkRequest } from "@/server/request-guard";
import { allowContact, contactSchema, looksLikeSpam, sendContactEmail } from "@/server/contact";

export const dynamic = "force-dynamic";

/** Public contact form (D-091): emails the inquiry to the support inbox. */
export async function POST(request: Request) {
  const check = checkRequest(request.headers, request.url);
  if (!check.ok) return NextResponse.json({ error: check.code }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  }
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });

  // Bots get the same answer as people, so the trap isn't revealed; nothing is sent.
  if (looksLikeSpam(parsed.data)) return NextResponse.json({ ok: true });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allowContact(ip)) return NextResponse.json({ error: "TOO_MANY_MESSAGES" }, { status: 429 });

  const result = await sendContactEmail(parsed.data);
  if (result === "sent") return NextResponse.json({ ok: true });
  return NextResponse.json({ error: result === "not_configured" ? "NOT_CONFIGURED" : "SEND_FAILED" }, { status: 503 });
}
