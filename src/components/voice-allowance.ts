export type VoiceAllowance = {
  tier: "guest" | "demo" | "free" | "pro";
  usedMinutes: number;
  remainingMinutes: number | null;
  guestMinutes: number;
  trialMinutes: number;
  sessionMinutes: number;
};

/** Plain-language allowance line under the session buttons (D-071). `blocked` disables Start session. */
export function describeAllowance(a: VoiceAllowance): { text: string; blocked: boolean } {
  switch (a.tier) {
    case "guest":
      return a.remainingMinutes && a.remainingMinutes > 0
        ? { text: `Demo: one ${a.guestMinutes}-minute voice session with Avery. Sign in with Google for ${a.trialMinutes} free minutes.`, blocked: false }
        : { text: `You've used the demo's voice session. Sign in with Google for ${a.trialMinutes} free voice minutes, or keep going by hand.`, blocked: true };
    case "demo":
      return { text: `Demo sessions last up to ${a.guestMinutes} minutes.`, blocked: false };
    case "free": {
      const left = a.remainingMinutes ?? 0;
      return left > 0
        ? { text: `Free voice trial: ${left} of ${a.trialMinutes} minutes left. Manual inspecting is always free.`, blocked: false }
        : { text: "You've used your free voice minutes. You can keep inspecting by hand; paid plans with voice are coming soon.", blocked: true };
    }
    case "pro":
      return { text: `Pro: sessions up to ${a.sessionMinutes} minutes.`, blocked: false };
  }
}
