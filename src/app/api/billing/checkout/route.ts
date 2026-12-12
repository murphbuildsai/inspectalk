import { NextResponse } from "next/server";
import { z } from "zod";
import { SITE_URL } from "@/lib/site";
import { requireUser } from "@/server/auth";
import { getMyAccess } from "@/server/access";
import { billingAdminClient, billingConfig, customerExists, stripeRequest } from "@/server/billing/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const BodySchema = z.object({ plan: z.enum(["solo", "pro", "inspector"]) }).strict();

/**
 * POST { plan }: a Stripe Checkout link for a monthly subscription (D-073). Members only. The plan itself
 * changes only when Stripe's signed webhook confirms the payment, never from this request.
 */
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;
  const { supabase, user } = auth;
  const config = billingConfig();
  const admin = billingAdminClient();
  if (!config || !admin) return NextResponse.json({ error: "BILLING_NOT_CONFIGURED" }, { status: 503, headers: NO_STORE });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400, headers: NO_STORE });

  const access = await getMyAccess(supabase);
  if (!access || access.tier === "guest" || access.tier === "demo" || !user.email) {
    return NextResponse.json({ error: "MEMBER_ACCOUNT_REQUIRED" }, { status: 403, headers: NO_STORE });
  }
  const subscribed = access.tier === "solo" || access.tier === "pro" || access.tier === "inspector";

  try {
    const { data: profile } = await admin.from("profiles").select("stripe_customer_id").eq("id", user.id).maybeSingle<{ stripe_customer_id: string | null }>();
    const saved = profile?.stripe_customer_id ?? null;
    // A saved customer from another Stripe mode or account (e.g. a test-mode purchase made before going live)
    // doesn't exist for this key, so it can't be billed or managed. Replace it instead of failing forever.
    const savedUsable = saved ? await customerExists(config, saved) : false;
    if (subscribed && (savedUsable || !saved)) {
      // Already subscribed: plan changes and cancellations happen in the billing portal.
      return NextResponse.json({ error: "ALREADY_SUBSCRIBED" }, { status: 409, headers: NO_STORE });
    }
    let customer = savedUsable ? saved : null;
    if (!customer) {
      const created = await stripeRequest<{ id: string }>(config, "POST", "/customers", { email: user.email, metadata: { user_id: user.id } });
      customer = created.id;
      const { error } = await admin.from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
      if (error) throw new Error("PROFILE_UPDATE_FAILED");
    }
    const session = await stripeRequest<{ url: string }>(config, "POST", "/checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: user.id,
      line_items: [{ price: config.prices[parsed.data.plan], quantity: 1 }],
      subscription_data: { metadata: { user_id: user.id } },
      allow_promotion_codes: true,
      success_url: `${SITE_URL}/?billing=success`,
      cancel_url: `${SITE_URL}/pricing?billing=cancelled`,
    });
    return NextResponse.json({ url: session.url }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "CHECKOUT_FAILED" }, { status: 502, headers: NO_STORE });
  }
}
