import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { billingConfig, customerExists, formEncode, planForPrice, profileUpdateFor, verifyStripeSignature } = await import("@/server/billing/stripe");

const env = { STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_test", STRIPE_PRICE_SOLO: "price_solo", STRIPE_PRICE_PRO: "price_pro", STRIPE_PRICE_INSPECTOR: "price_inspector" };
const config = billingConfig(env)!;

function sign(payload: string, t: number, secret = "whsec_test") {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex")}`;
}

describe("Stripe billing helpers (D-073)", () => {
  it("is off unless every key and price is set", () => {
    expect(billingConfig({ ...env, STRIPE_PRICE_PRO: "" })).toBeNull();
    expect(billingConfig({ ...env, STRIPE_PRICE_INSPECTOR: "" })).toBeNull();
    expect(config.prices).toEqual({ solo: "price_solo", pro: "price_pro", inspector: "price_inspector" });
  });

  it("verifies Stripe signatures and rejects tampering, wrong secrets and stale timestamps", () => {
    const body = JSON.stringify({ id: "evt_1", type: "customer.subscription.updated" });
    const now = 1_800_000_000;
    expect(verifyStripeSignature(body, sign(body, now), "whsec_test", now)).toBe(true);
    expect(verifyStripeSignature(body + " ", sign(body, now), "whsec_test", now)).toBe(false);
    expect(verifyStripeSignature(body, sign(body, now, "whsec_other"), "whsec_test", now)).toBe(false);
    expect(verifyStripeSignature(body, sign(body, now - 301), "whsec_test", now)).toBe(false);
    expect(verifyStripeSignature(body, null, "whsec_test", now)).toBe(false);
    expect(verifyStripeSignature(body, "t=abc,v1=zz", "whsec_test", now)).toBe(false);
  });

  it("maps our prices to plans and ignores others", () => {
    expect(planForPrice(config, "price_pro")).toBe("pro");
    expect(planForPrice(config, "price_solo")).toBe("solo");
    expect(planForPrice(config, "price_inspector")).toBe("inspector");
    expect(planForPrice(config, "price_someone_else")).toBeNull();
  });

  it("turns a subscription into a profile update, including the newer item-level billing period", () => {
    const sub = { id: "sub_1", status: "active", customer: "cus_1", items: { data: [{ price: { id: "price_pro" }, current_period_start: 1_800_000_000, current_period_end: 1_802_592_000 }] } };
    expect(profileUpdateFor(config, sub)).toMatchObject({ plan: "pro", subscription_status: "active", stripe_customer_id: "cus_1", current_period_start: new Date(1_800_000_000_000).toISOString() });
    expect(profileUpdateFor(config, { ...sub, status: "past_due" })?.plan).toBe("pro");
    expect(profileUpdateFor(config, { ...sub, status: "unpaid" })?.plan).toBe("free");
    expect(profileUpdateFor(config, sub, true)).toMatchObject({ plan: "free", subscription_status: "canceled" });
    expect(profileUpdateFor(config, { ...sub, items: { data: [{ price: { id: "price_other" } }] } })).toBeNull();
  });

  it("form-encodes nested Stripe parameters", () => {
    expect(formEncode({ mode: "subscription", line_items: [{ price: "price_pro", quantity: 1 }], subscription_data: { metadata: { user_id: "u1" } } })).toBe(
      "mode=subscription&line_items%5B0%5D%5Bprice%5D=price_pro&line_items%5B0%5D%5Bquantity%5D=1&subscription_data%5Bmetadata%5D%5Buser_id%5D=u1",
    );
  });

  it("tells a usable saved customer from one missing for this key or deleted", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    try {
      fetchMock.mockResolvedValueOnce(Response.json({ id: "cus_1" }));
      expect(await customerExists(config, "cus_1")).toBe(true);
      fetchMock.mockResolvedValueOnce(Response.json({ id: "cus_1", deleted: true }));
      expect(await customerExists(config, "cus_1")).toBe(false);
      fetchMock.mockResolvedValueOnce(Response.json({ error: { code: "resource_missing" } }, { status: 404 }));
      expect(await customerExists(config, "cus_test")).toBe(false);
      fetchMock.mockResolvedValueOnce(Response.json({ error: { type: "api_error" } }, { status: 500 }));
      await expect(customerExists(config, "cus_1")).rejects.toThrow("Stripe request failed");
      expect(fetchMock.mock.calls[0]![0]).toBe("https://api.stripe.com/v1/customers/cus_1");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
