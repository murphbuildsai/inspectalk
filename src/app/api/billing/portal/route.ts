import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site";
import { requireUser } from "@/server/auth";
import { billingAdminClient, billingConfig, customerExists, stripeRequest } from "@/server/billing/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** POST: a link to Stripe's billing portal (change plan, card, invoices, cancel) for the caller's own customer (D-073). */
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;
  const config = billingConfig();
  const admin = billingAdminClient();
  if (!config || !admin) return NextResponse.json({ error: "BILLING_NOT_CONFIGURED" }, { status: 503, headers: NO_STORE });
  const { data } = await admin.from("profiles").select("stripe_customer_id").eq("id", auth.user.id).maybeSingle<{ stripe_customer_id: string | null }>();
  if (!data?.stripe_customer_id) return NextResponse.json({ error: "NO_BILLING_ACCOUNT" }, { status: 404, headers: NO_STORE });
  try {
    // A customer saved under another Stripe mode or account (e.g. a test-mode purchase made before going live)
    // can't open the portal. Say so plainly; choosing a plan again replaces it (see the checkout route).
    if (!(await customerExists(config, data.stripe_customer_id))) {
      return NextResponse.json({ error: "BILLING_ACCOUNT_MISSING" }, { status: 409, headers: NO_STORE });
    }
    const session = await stripeRequest<{ url: string }>(config, "POST", "/billing_portal/sessions", {
      customer: data.stripe_customer_id,
      return_url: `${SITE_URL}/`,
    });
    return NextResponse.json({ url: session.url }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "PORTAL_FAILED" }, { status: 502, headers: NO_STORE });
  }
}
