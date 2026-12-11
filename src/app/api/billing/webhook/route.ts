import { NextResponse } from "next/server";
import { applySubscription, billingAdminClient, billingConfig, stripeRequest, verifyStripeSignature } from "@/server/billing/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StripeEvent = { id: string; type: string; data: { object: Record<string, unknown> } };

/**
 * Stripe → Inspectalk (D-073). The ONLY place a member's plan changes. The raw body must match Stripe's
 * signature; anything unsigned, stale or unknown changes nothing. Stripe retries on non-2xx, so a failed
 * database write returns 500 and is retried later.
 */
export async function POST(request: Request) {
  const config = billingConfig();
  const admin = billingAdminClient();
  if (!config || !admin) return NextResponse.json({ error: "BILLING_NOT_CONFIGURED" }, { status: 503 });

  const payload = await request.text();
  if (!verifyStripeSignature(payload, request.headers.get("stripe-signature"), config.webhookSecret)) {
    return NextResponse.json({ error: "BAD_SIGNATURE" }, { status: 400 });
  }
  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return NextResponse.json({ error: "BAD_PAYLOAD" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as { subscription?: string; customer?: string; client_reference_id?: string };
        if (session.customer && session.client_reference_id) {
          await admin.from("profiles").update({ stripe_customer_id: session.customer }).eq("id", session.client_reference_id).is("stripe_customer_id", null);
        }
        if (session.subscription) {
          const sub = await stripeRequest<Parameters<typeof applySubscription>[2]>(config, "GET", `/subscriptions/${encodeURIComponent(session.subscription)}`);
          await applySubscription(admin, config, sub);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await applySubscription(admin, config, event.data.object as Parameters<typeof applySubscription>[2], event.type === "customer.subscription.deleted");
        break;
      default:
        break; // Other events are acknowledged and ignored.
    }
  } catch {
    return NextResponse.json({ error: "PROCESSING_FAILED" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
