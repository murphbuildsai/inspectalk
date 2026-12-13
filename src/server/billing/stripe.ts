import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Stripe billing without the Stripe SDK (D-073): a few form-encoded REST calls and the documented webhook
 * signature check (HMAC-SHA256 over "timestamp.payload"). Server-only; keys come from server env vars.
 */

export type PaidPlan = "solo" | "pro" | "inspector";

export type BillingConfig = { secretKey: string; webhookSecret: string; prices: Record<PaidPlan, string> };

export function billingConfig(env: Record<string, string | undefined> = process.env): BillingConfig | null {
  const secretKey = env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim();
  const solo = env.STRIPE_PRICE_SOLO?.trim();
  const pro = env.STRIPE_PRICE_PRO?.trim();
  const inspector = env.STRIPE_PRICE_INSPECTOR?.trim();
  if (!secretKey || !webhookSecret || !solo || !pro || !inspector) return null;
  return { secretKey, webhookSecret, prices: { solo, pro, inspector } };
}

export function planForPrice(config: BillingConfig, priceId: string | null | undefined): PaidPlan | null {
  if (!priceId) return null;
  if (priceId === config.prices.inspector) return "inspector";
  if (priceId === config.prices.pro) return "pro";
  if (priceId === config.prices.solo) return "solo";
  return null;
}

/** Stripe's nested form encoding: { a: { b: 1 } } → "a[b]=1"; arrays use [0], [1]. */
export function formEncode(params: Record<string, unknown>, prefix = ""): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (typeof value === "object") {
      const nested = Array.isArray(value) ? Object.fromEntries(value.map((v, i) => [String(i), v])) : (value as Record<string, unknown>);
      const encoded = formEncode(nested, name);
      if (encoded) parts.push(encoded);
    } else {
      parts.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.join("&");
}

export class StripeError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(`Stripe request failed (${status} ${code})`);
  }
}

export async function stripeRequest<T>(config: BillingConfig, method: "GET" | "POST" | "DELETE", path: string, params: Record<string, unknown> = {}): Promise<T> {
  const query = method === "POST" ? "" : formEncode(params);
  const res = await fetch(`https://api.stripe.com/v1${path}${query ? `?${query}` : ""}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.secretKey}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: method === "POST" ? formEncode(params) : undefined,
  });
  const body = (await res.json().catch(() => null)) as (T & { error?: { code?: string; type?: string } }) | null;
  if (!res.ok || !body) throw new StripeError(res.status, body?.error?.code ?? body?.error?.type ?? "unknown");
  return body;
}

/**
 * Whether a saved Stripe customer can be used with the current key. A customer saved under another Stripe
 * account or mode (for example a test-mode id after switching to live keys) comes back as resource_missing;
 * a customer deleted in Stripe comes back with deleted: true. Other failures are thrown, not guessed at.
 */
export async function customerExists(config: BillingConfig, customerId: string): Promise<boolean> {
  try {
    const customer = await stripeRequest<{ id: string; deleted?: boolean }>(config, "GET", `/customers/${encodeURIComponent(customerId)}`);
    return customer.deleted !== true;
  } catch (error) {
    if (error instanceof StripeError && error.code === "resource_missing") return false;
    throw error;
  }
}

/**
 * Verifies a Stripe-Signature header ("t=…,v1=…[,v1=…]") against the raw body. Rejects anything older than
 * `toleranceSeconds` (replays) and compares in constant time.
 */
export function verifyStripeSignature(payload: string, header: string | null, secret: string, nowSeconds = Math.floor(Date.now() / 1000), toleranceSeconds = 300): boolean {
  if (!header) return false;
  let timestamp: number | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [k, v] = part.split("=", 2);
    if (k === "t" && v && /^\d+$/.test(v)) timestamp = Number(v);
    if (k === "v1" && v && /^[0-9a-f]{64}$/.test(v)) signatures.push(v);
  }
  if (timestamp === null || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${timestamp}.${payload}`, "utf8").digest("hex"), "hex");
  return signatures.some((s) => {
    const candidate = Buffer.from(s, "hex");
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  });
}

/**
 * Service-role Supabase client, used ONLY by the billing routes to write plan and billing fields that members
 * can't change themselves (the profiles guard trigger lets only the service role through).
 */
export function billingAdminClient(env: Record<string, string | undefined> = process.env): SupabaseClient | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

type StripeSubscription = {
  id: string;
  status: string;
  latest_invoice?: string | { id?: string } | null;
  customer: string;
  metadata?: Record<string, string>;
  current_period_start?: number;
  current_period_end?: number;
  items?: { data?: { price?: { id?: string }; current_period_start?: number; current_period_end?: number }[] };
};

/** Statuses that still give access; anything else returns the member to the (expired) free plan. */
const ACTIVE = new Set(["active", "trialing", "past_due"]);

/** The profile update for a subscription, or null if it isn't one of our prices. Pure, for tests. */
export function profileUpdateFor(config: BillingConfig, sub: StripeSubscription, deleted = false) {
  const item = sub.items?.data?.[0];
  const plan = planForPrice(config, item?.price?.id);
  if (!plan) return null;
  // Newer API versions moved the period onto the subscription item.
  const start = sub.current_period_start ?? item?.current_period_start;
  const end = sub.current_period_end ?? item?.current_period_end;
  const stillActive = !deleted && ACTIVE.has(sub.status);
  return {
    plan: stillActive ? plan : ("free" as const),
    subscription_status: deleted ? "canceled" : sub.status,
    stripe_customer_id: sub.customer,
    current_period_start: start ? new Date(start * 1000).toISOString() : null,
    current_period_end: end ? new Date(end * 1000).toISOString() : null,
  };
}

export async function applySubscription(admin: SupabaseClient, config: BillingConfig, sub: StripeSubscription, deleted = false): Promise<"updated" | "ignored" | "no_profile"> {
  const update = profileUpdateFor(config, sub, deleted);
  if (!update) return "ignored";
  const userId = sub.metadata?.user_id;
  const query = admin.from("profiles").update(update);
  const { data, error } = await (userId ? query.eq("id", userId) : query.eq("stripe_customer_id", sub.customer)).select("id");
  if (error) throw new Error("BILLING_UPDATE_FAILED");
  return data && data.length > 0 ? "updated" : "no_profile";
}

type StripeCharge = {
  id: string;
  refunded?: boolean;
  invoice?: string | { id?: string } | null;
  payment_intent?: string | { id?: string } | null;
};

type StripeInvoice = {
  id: string;
  subscription?: string | { id?: string } | null;
  parent?: { type?: string; subscription_details?: { subscription?: string | { id?: string } | null } | null } | null;
};

function idOf(value: string | { id?: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : (value.id ?? null);
}

/**
 * The invoice a charge paid. Older Stripe API versions put it on the charge; since 2025-03-31.basil it is
 * found through the Invoice Payments list by payment intent. A charge with no invoice (a one-off payment)
 * returns null.
 */
async function invoiceForCharge(config: BillingConfig, charge: StripeCharge): Promise<string | null> {
  const direct = idOf(charge.invoice);
  if (direct) return direct;
  const paymentIntent = idOf(charge.payment_intent);
  if (!paymentIntent) return null;
  try {
    const list = await stripeRequest<{ data?: { invoice?: string | { id?: string } | null }[] }>(config, "GET", "/invoice_payments", {
      payment: { type: "payment_intent", payment_intent: paymentIntent },
      limit: 1,
    });
    return idOf(list.data?.[0]?.invoice);
  } catch (error) {
    // An account on an API version without Invoice Payments answers 400/404: nothing to find, don't retry forever.
    if (error instanceof StripeError && (error.status === 400 || error.status === 404)) return null;
    throw error;
  }
}

/**
 * D-088: a FULL refund of the payment for a subscription's current period ends that subscription now.
 * Partial refunds, one-off charges and refunds of older periods change nothing. Returns the cancelled
 * subscription (status canceled) for the profile update, or null when nothing should change.
 */
export async function endSubscriptionForRefund(config: BillingConfig, charge: StripeCharge): Promise<StripeSubscription | null> {
  if (charge.refunded !== true) return null; // Stripe sets refunded only when the whole amount is refunded.
  const invoiceId = await invoiceForCharge(config, charge);
  if (!invoiceId) return null;
  const invoice = await stripeRequest<StripeInvoice>(config, "GET", `/invoices/${encodeURIComponent(invoiceId)}`);
  // Since basil the subscription is under parent.subscription_details; older versions have invoice.subscription.
  const subscriptionId = idOf(invoice.parent?.subscription_details?.subscription) ?? idOf(invoice.subscription);
  if (!subscriptionId) return null;
  const sub = await stripeRequest<StripeSubscription>(config, "GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`);
  if (idOf(sub.latest_invoice) !== invoiceId) return null; // An older period's payment: leave the current one alone.
  if (sub.status === "canceled" || sub.status === "incomplete_expired") return sub;
  return stripeRequest<StripeSubscription>(config, "DELETE", `/subscriptions/${encodeURIComponent(subscriptionId)}`);
}
