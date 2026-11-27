import { describe, expect, it } from "vitest";
import { runMicCheck } from "@/napster/mic-check";

const fail = (name: string, message = "") =>
  Object.assign(new Error(message), { name });

function env(opts: { gum: () => Promise<MediaStream>; perm?: PermissionState; inputs?: number; secure?: boolean }) {
  return {
    isSecureContext: opts.secure ?? true,
    permissions: { query: async () => ({ state: opts.perm ?? "granted" }) as PermissionStatus },
    mediaDevices: {
      getUserMedia: opts.gum,
      enumerateDevices: async () =>
        Array.from({ length: opts.inputs ?? 1 }, () => ({ kind: "audioinput" }) as MediaDeviceInfo),
    },
  };
}

describe("runMicCheck (mocked media devices)", () => {
  it("reports OK and stops tracks", async () => {
    let stopped = 0;
    const stream = { getTracks: () => [{ stop: () => stopped++ }] } as unknown as MediaStream;
    const r = await runMicCheck(env({ gum: async () => stream }));
    expect(r.ok).toBe(true);
    expect(stopped).toBe(1);
  });

  it("site allowed but OS blocks → Windows privacy advice", async () => {
    const r = await runMicCheck(env({ gum: async () => { throw fail("NotAllowedError", "Permission denied by system"); } }));
    expect(r).toMatchObject({ ok: false, errorName: "NotAllowedError", permissionState: "granted" });
    expect(r.advice).toMatch(/Windows Settings/);
  });

  it("site denied → site settings advice", async () => {
    const r = await runMicCheck(env({ perm: "denied", gum: async () => { throw fail("NotAllowedError", "Permission denied"); } }));
    expect(r.advice).toMatch(/Site settings/);
  });

  it("mic in use by another app", async () => {
    const r = await runMicCheck(env({ gum: async () => { throw fail("NotReadableError", "Could not start audio source"); } }));
    expect(r.advice).toMatch(/another app/);
  });

  it("no microphone present", async () => {
    const r = await runMicCheck(env({ inputs: 0, gum: async () => { throw fail("NotFoundError"); } }));
    expect(r.audioInputCount).toBe(0);
    expect(r.advice).toMatch(/No microphone/);
  });

  it("insecure context", async () => {
    const r = await runMicCheck(env({ secure: false, gum: async () => { throw fail("NotAllowedError"); } }));
    expect(r.advice).toMatch(/secure context/);
  });
});
