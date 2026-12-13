import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { adminMock } = vi.hoisted(() => ({ adminMock: vi.fn() }));
vi.mock("@/server/billing/stripe", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/billing/stripe")>();
  return {
    ...real,
    billingAdminClient: adminMock,
    billingConfig: () => ({ secretKey: "sk_live_x", webhookSecret: "whsec_x", prices: { solo: "price_solo", pro: "price_pro", inspector: "price_inspector" } }),
  };
});
const { endSubscriptionForRefund } = await import("@/server/billing/stripe");
const { POST: webhook } = await import("@/app/api/billing/webhook/route");

const config = { secretKey: "sk_live_x", webhookSecret: "whsec_x", prices: { solo: "price_solo", pro: "price_pro", inspector: "price_inspector" } as const };
const fetchMock = vi.fn();
const updates: { values: Record<string, unknown>; match: [string, unknown] }[] = [];

function fakeAdmin() {
  return {
    from: () => ({
      update: (values: Record<string, unknown>) => ({
        eq: (column: string, value: unknown) => ({
          select: async () => { updates.push({ values, match: [column, value] }); return { data: [{ id: "user-1" }], error: null }; },
        }),
      }),
    }),
  };
}

const json = (body: unknown, status = 200) => Response.json(body, { status });
const sub = (status: string, latest = "in_1") => ({
  id: "sub_1", status, customer: "cus_1", latest_invoice: latest, metadata: { user_id: "user-1" },
  items: { data: [{ price: { id: "price_solo" }, current_period_start: 1_800_000_000, current_period_end: 1_802_592_000 }] },
});
const basilInvoice = { id: "in_1", parent: { type: "subscription_details", subscription_details: { subscription: "sub_1" } } };
function stripeCalls() { return fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? "GET"} ${String(url).replace("https://api.stripe.com/v1", "")}`); }

beforeEach(() => {
  updates.length = 0;
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  adminMock.mockReset().mockImplementation(fakeAdmin);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("a refund ends the plan it paid for (D-089)", () => {
  it("cancels the subscription now when the current period's payment is fully refunded (basil shapes)", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ data: [{ invoice: "in_1" }] }))
      .mockResolvedValueOnce(json(basilInvoice))
      .mockResolvedValueOnce(json(sub("active")))
      .mockResolvedValueOnce(json(sub("canceled")));
    const ended = await endSubscriptionForRefund(config, { id: "ch_1", refunded: true, payment_intent: "pi_1" });
    expect(ended?.status).toBe("canceled");
    expect(stripeCalls()).toEqual([
      "GET /invoice_payments?payment%5Btype%5D=payment_intent&payment%5Bpayment_intent%5D=pi_1&limit=1",
      "GET /invoices/in_1",
      "GET /subscriptions/sub_1",
      "DELETE /subscriptions/sub_1",
    ]);
  });

  it("uses the older charge.invoice and invoice.subscription fields when present", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ id: "in_1", subscription: "sub_1" }))
      .mockResolvedValueOnce(json(sub("active")))
      .mockResolvedValueOnce(json(sub("canceled")));
    expect((await endSubscriptionForRefund(config, { id: "ch_1", refunded: true, invoice: "in_1" }))?.status).toBe("canceled");
    expect(stripeCalls()).toEqual(["GET /invoices/in_1", "GET /subscriptions/sub_1", "DELETE /subscriptions/sub_1"]);
  });

  it("changes nothing for a partial refund", async () => {
    expect(await endSubscriptionForRefund(config, { id: "ch_1", refunded: false, payment_intent: "pi_1" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("changes nothing for a one-off charge with no invoice", async () => {
    fetchMock.mockResolvedValueOnce(json({ data: [] }));
    expect(await endSubscriptionForRefund(config, { id: "ch_1", refunded: true, payment_intent: "pi_1" })).toBeNull();
    expect(stripeCalls()).toHaveLength(1);
  });

  it("leaves the current period alone when an older period's payment is refunded", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ data: [{ invoice: "in_old" }] }))
      .mockResolvedValueOnce(json({ ...basilInvoice, id: "in_old" }))
      .mockResolvedValueOnce(json(sub("active", "in_new")));
    expect(await endSubscriptionForRefund(config, { id: "ch_1", refunded: true, payment_intent: "pi_1" })).toBeNull();
    expect(stripeCalls()).not.toContain("DELETE /subscriptions/sub_1");
  });

  it("doesn't cancel twice when the subscription already ended", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ data: [{ invoice: "in_1" }] }))
      .mockResolvedValueOnce(json(basilInvoice))
      .mockResolvedValueOnce(json(sub("canceled")));
    expect((await endSubscriptionForRefund(config, { id: "ch_1", refunded: true, payment_intent: "pi_1" }))?.status).toBe("canceled");
    expect(stripeCalls()).not.toContain("DELETE /subscriptions/sub_1");
  });

  it("treats an account without Invoice Payments as nothing to find, but rethrows other Stripe failures", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { type: "invalid_request_error" } }, 404));
    expect(await endSubscriptionForRefund(config, { id: "ch_1", refunded: true, payment_intent: "pi_1" })).toBeNull();
    fetchMock.mockResolvedValueOnce(json({ error: { type: "api_error" } }, 500));
    await expect(endSubscriptionForRefund(config, { id: "ch_1", refunded: true, payment_intent: "pi_1" })).rejects.toThrow();
  });
});

describe("billing webhook: charge.refunded", () => {
  function signed(event: unknown) {
    const payload = JSON.stringify(event);
    const t = Math.floor(Date.now() / 1000);
    const v1 = createHmac("sha256", "whsec_x").update(`${t}.${payload}`).digest("hex");
    return new Request("https://inspectalk.app/api/billing/webhook", { method: "POST", body: payload, headers: { "stripe-signature": `t=${t},v1=${v1}` } });
  }

  it("moves the member to free with status canceled after a full refund", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ data: [{ invoice: "in_1" }] }))
      .mockResolvedValueOnce(json(basilInvoice))
      .mockResolvedValueOnce(json(sub("active")))
      .mockResolvedValueOnce(json(sub("canceled")));
    const res = await webhook(signed({ id: "evt_1", type: "charge.refunded", data: { object: { id: "ch_1", refunded: true, payment_intent: "pi_1" } } }));
    expect(res.status).toBe(200);
    expect(updates).toHaveLength(1);
    expect(updates[0]!.values).toMatchObject({ plan: "free", subscription_status: "canceled", stripe_customer_id: "cus_1" });
    expect(updates[0]!.match).toEqual(["id", "user-1"]);
  });

  it("acknowledges a partial refund without touching the profile", async () => {
    const res = await webhook(signed({ id: "evt_2", type: "charge.refunded", data: { object: { id: "ch_1", refunded: false, payment_intent: "pi_1" } } }));
    expect(res.status).toBe(200);
    expect(updates).toEqual([]);
  });

  it("asks Stripe to retry when Stripe can't be reached", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { type: "api_error" } }, 500));
    const res = await webhook(signed({ id: "evt_3", type: "charge.refunded", data: { object: { id: "ch_1", refunded: true, payment_intent: "pi_1" } } }));
    expect(res.status).toBe(500);
    expect(updates).toEqual([]);
  });
});
