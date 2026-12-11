import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { clientNetwork, networkHash, registerTrialNetwork } from "@/server/trial-guard";

const SECRET = "s".repeat(40);
const h = (v: Record<string, string>) => new Headers(v);

describe("trial network guard (D-075)", () => {
  it("takes the first forwarded IPv4 address, and falls back to x-real-ip", () => {
    expect(clientNetwork(h({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientNetwork(h({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientNetwork(h({}))).toBeNull();
    expect(clientNetwork(h({ "x-forwarded-for": "not-an-ip" }))).toBeNull();
  });

  it("groups IPv6 addresses by their /64 so rotating addresses count as one network", () => {
    const a = clientNetwork(h({ "x-forwarded-for": "2001:db8:abcd:12:1111:2222:3333:4444" }));
    const b = clientNetwork(h({ "x-forwarded-for": "2001:DB8:abcd:12:9999:8888:7777:6666" }));
    expect(a).toBe("2001:db8:abcd:12");
    expect(b).toBe(a);
  });

  it("hashes the network with the secret and never exposes the raw IP", () => {
    const hash = networkHash("203.0.113.7", SECRET);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain("203");
    expect(networkHash("203.0.113.7", "t".repeat(40))).not.toBe(hash);
  });

  it("sends only the hash to the database and passes back its answer", async () => {
    const rpc = vi.fn(async () => ({ data: "limited", error: null }));
    await expect(registerTrialNetwork({ rpc } as never, h({ "x-forwarded-for": "203.0.113.7" }), SECRET)).resolves.toBe("limited");
    expect(rpc).toHaveBeenCalledWith("register_trial_network", { p_network_hash: networkHash("203.0.113.7", SECRET) });
  });

  it("never blocks sign-in: no IP, short secret, database error or throw all give 'skipped'", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: "down" } }));
    await expect(registerTrialNetwork({ rpc } as never, h({}), SECRET)).resolves.toBe("skipped");
    await expect(registerTrialNetwork({ rpc } as never, h({ "x-real-ip": "198.51.100.2" }), "short")).resolves.toBe("skipped");
    await expect(registerTrialNetwork({ rpc } as never, h({ "x-real-ip": "198.51.100.2" }), SECRET)).resolves.toBe("skipped");
    const boom = vi.fn(async () => { throw new Error("network"); });
    await expect(registerTrialNetwork({ rpc: boom } as never, h({ "x-real-ip": "198.51.100.2" }), SECRET)).resolves.toBe("skipped");
  });
});
