import { NextResponse } from "next/server";
import { resolveAgentId } from "@/server/napster/agent-config";
import { getSessionGuard, liveSessionsEnabled } from "@/server/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Non-sensitive readiness flags for the test UI. Never returns secrets or IDs. */
export async function GET() {
  const key = process.env.NAPSTER_API_KEY?.trim();
  const stats = getSessionGuard().stats;
  return NextResponse.json(
    {
      liveSessionsEnabled: liveSessionsEnabled(),
      apiKeyConfigured: Boolean(key && !key.startsWith("replace-with")),
      agentConfigured: Boolean(await resolveAgentId()),
      sessionsCreatedThisProcess: stats.created,
      sessionCap: stats.cap,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
