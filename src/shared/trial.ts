import { reportFunnelStep } from "./funnel";
import { SCREENIX_ORIGIN } from "./screenixOrigin";
import { installId, verifiedClaims } from "./screenixToken";

const TRIAL_KEY = "trial";
const LEGACY_FREE_KEY = "legacyFree";
const START_URL = `${SCREENIX_ORIGIN}/api/chrome/trial/start`;
export const TRIAL_VERSION = "0.14.0";
export const TRIAL_STORAGE_KEYS = [TRIAL_KEY, LEGACY_FREE_KEY] as const;

export interface Trial {
  email: string;
  endsAt: number;
}

export class TrialStartError extends Error {
  constructor(message: string, readonly code: string | null) {
    super(message);
  }
}

export const TRIAL_HAS_LICENSE = "has_license";

export async function readTrial(): Promise<Trial | null> {
  const stored = await chrome.storage.local.get(TRIAL_KEY);
  const token = (stored[TRIAL_KEY] as { token?: string } | undefined)?.token;
  if (!token) return null;
  const claims = await verifiedClaims(token, "chrome-trial").catch(() => null);
  return claims && { email: claims.email, endsAt: claims.exp * 1000 };
}

export async function startTrial(email: string): Promise<Trial> {
  const response = await fetch(START_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), installId: await installId() }),
  }).catch(() => null);
  if (!response) throw new TrialStartError("Couldn't reach Screenix. Check your connection and try again.", null);
  const body = (await response.json().catch(() => ({}))) as { token?: string; error?: string; code?: string };
  if (!response.ok || !body.token) throw new TrialStartError(body.error ?? "The trial couldn't be started. Try again.", body.code ?? null);

  const claims = await verifiedClaims(body.token, "chrome-trial").catch(() => null);
  if (!claims) throw new TrialStartError("The trial couldn't be started. Try again.", null);
  await chrome.storage.local.set({ [TRIAL_KEY]: { token: body.token } });
  void reportFunnelStep("extension_trial_started");
  return { email: claims.email, endsAt: claims.exp * 1000 };
}

export async function isLegacyFree(): Promise<boolean> {
  const stored = await chrome.storage.local.get(LEGACY_FREE_KEY);
  return stored[LEGACY_FREE_KEY] === true;
}

export function isOlderVersion(version: string, than: string): boolean {
  const parts = (value: string) => value.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const [a, b] = [parts(version), parts(than)];
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  return false;
}

export async function keepFreeVersionAfterUpdate(previousVersion: string | undefined): Promise<void> {
  if (previousVersion && isOlderVersion(previousVersion, TRIAL_VERSION)) {
    await chrome.storage.local.set({ [LEGACY_FREE_KEY]: true });
  }
}
