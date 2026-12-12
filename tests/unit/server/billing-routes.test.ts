import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { requireUserMock, accessMock, adminMock } = vi.hoisted(() => ({ requireUserMock: vi.fn(), accessMock: vi.fn(), adminMock: vi.fn() }));
vi.mock("@/server/auth", () => ({ requireUser: requireUserMock }));
vi.mock("@/server/access", () => ({ getMyAccess: accessMock }));
vi.mock("@/server/billing/stripe", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/billing/stripe")>();
  return {
    ...real,
    billingAdminClient: adminMock,
    billingConfig: () => ({ secretKey: "sk_live_x", webhookSecret: "whsec_x", prices: { solo: "price_solo", pro: "price_pro", inspector: "price_inspector" } }),
  };
});
const { POST: checkout } = await import("@/app/api/billing/checkout/route");
const { POST: portal } = await import("@/app/api/billing/portal/route");

async function call(route: (request: Request) => Promise<Response | undefined>, request: Request): Promise<Response> {
  const res = await route(request);
  if (!res) throw new Error("route returned nothing");
  return res;
}

const fetchMock = vi.fn();
let savedCustomer: string | null = null;
const updates: Record<string, unknown>[] = [];

/** Minimal stand-in for the service-role client: one profile row with a saved customer id. */
function fakeAdmin() {
  return {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { stripe_customer_id: savedCustomer }, error: null }) }) }),
      update: (values: Record<string, unknown>) => ({ eq: async () => { updates.push(values); return { error: null }; } }),
    }),
  };
}

const stripe = {
  missing: () => Response.json({ error: { code: "resource_missing", type: "invalid_request_error" } }, { status: 404 }),
  customer: (id: string, deleted = false) => Response.json(deleted ? { id, deleted: true } : { id }),
  json: (body: unknown) => Response.json(body),
};
function post(body?: unknown) {
  return new Request("https://inspectalk.app/api/billing/x", { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
}
function stripeCalls() { return fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? "GET"} ${String(url).replace("https://api.stripe.com/v1", "")}`); }

beforeEach(() => {
  savedCustomer = null;
  updates.length = 0;
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  requireUserMock.mockReset().mockResolvedValue({ supabase: {}, user: { id: "user-1", email: "owner@example.test" } });
  accessMock.mockReset().mockResolvedValue({ tier: "trial" });
  adminMock.mockReset().mockImplementation(fakeAdmin);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("checkout with a saved Stripe customer", () => {
  it("reuses a saved customer that exists for this key", async () => {
    savedCustomer = "cus_live";
    fetchMock.mockResolvedValueOnce(stripe.customer("cus_live")).mockResolvedValueOnce(stripe.json({ url: "https://checkout.stripe.com/s" }));
    const res = await call(checkout, post({ plan: "solo" }));
    expect(await res.json()).toEqual({ url: "https://checkout.stripe.com/s" });
    expect(stripeCalls()).toEqual(["GET /customers/cus_live", "POST /checkout/sessions"]);
    expect(updates).toEqual([]);
  });

  it.each(["missing", "deleted"])("replaces a %s saved customer (e.g. test mode) with a new live one", async (kind) => {
    savedCustomer = "cus_test";
    fetchMock.mockResolvedValueOnce(kind === "missing" ? stripe.missing() : stripe.customer("cus_test", true))
      .mockResolvedValueOnce(stripe.customer("cus_new"))
      .mockResolvedValueOnce(stripe.json({ url: "https://checkout.stripe.com/s" }));
    const res = await call(checkout, post({ plan: "solo" }));
    expect(res.status).toBe(200);
    expect(stripeCalls()).toEqual(["GET /customers/cus_test", "POST /customers", "POST /checkout/sessions"]);
    expect(updates).toEqual([{ stripe_customer_id: "cus_new" }]);
    expect(String(fetchMock.mock.calls[2]![1].body)).toContain("customer=cus_new");
  });

  it("lets a member with a stale paid plan from test mode check out again", async () => {
    savedCustomer = "cus_test";
    accessMock.mockResolvedValue({ tier: "solo" });
    fetchMock.mockResolvedValueOnce(stripe.missing()).mockResolvedValueOnce(stripe.customer("cus_new")).mockResolvedValueOnce(stripe.json({ url: "https://checkout.stripe.com/s" }));
    const res = await call(checkout, post({ plan: "solo" }));
    expect(res.status).toBe(200);
    expect(updates).toEqual([{ stripe_customer_id: "cus_new" }]);
  });

  it("still sends a real subscriber to the portal", async () => {
    savedCustomer = "cus_live";
    accessMock.mockResolvedValue({ tier: "pro" });
    fetchMock.mockResolvedValueOnce(stripe.customer("cus_live"));
    const res = await call(checkout, post({ plan: "solo" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "ALREADY_SUBSCRIBED" });
    expect(updates).toEqual([]);
  });

  it("doesn't replace the customer when Stripe fails for another reason", async () => {
    savedCustomer = "cus_live";
    fetchMock.mockResolvedValueOnce(Response.json({ error: { type: "api_error" } }, { status: 500 }));
    const res = await call(checkout, post({ plan: "solo" }));
    expect(res.status).toBe(502);
    expect(updates).toEqual([]);
  });
});

describe("billing portal with a saved Stripe customer", () => {
  it("opens the portal for a customer that exists", async () => {
    savedCustomer = "cus_live";
    fetchMock.mockResolvedValueOnce(stripe.customer("cus_live")).mockResolvedValueOnce(stripe.json({ url: "https://billing.stripe.com/p" }));
    const res = await call(portal, post());
    expect(await res.json()).toEqual({ url: "https://billing.stripe.com/p" });
  });

  it("reports a missing billing account without changing anything", async () => {
    savedCustomer = "cus_test";
    fetchMock.mockResolvedValueOnce(stripe.missing());
    const res = await call(portal, post());
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "BILLING_ACCOUNT_MISSING" });
    expect(stripeCalls()).toEqual(["GET /customers/cus_test"]);
    expect(updates).toEqual([]);
  });
});
