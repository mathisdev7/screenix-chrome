import { reportFunnelStep } from "./funnel";
import { SCREENIX_ORIGIN } from "./screenixOrigin";
import { installId, verifiedClaims } from "./screenixToken";
import { readUsage } from "./usage";

const TRIAL_KEY = "trial";
const LEGACY_FREE_KEY = "legacyFree";
const CLEAN_TRIAL_KEY = "cleanTrial";
const START_URL = `${SCREENIX_ORIGIN}/api/chrome/trial/start`;
const USAGE_URL = `${SCREENIX_ORIGIN}/api/chrome/trial/usage`;
const USAGE_REPORT_GRACE_MS = 60 * 24 * 60 * 60 * 1000;
export const TRIAL_VERSION = "0.14.0";
export const WATERMARKED_TRIAL_VERSION = "0.16.0";
export const TRIAL_STORAGE_KEYS = [TRIAL_KEY, LEGACY_FREE_KEY, CLEAN_TRIAL_KEY] as const;

export interface Trial {
  email: string;
  endsAt: number;
  clean: boolean;
}

export class TrialStartError extends Error {
  constructor(message: string, readonly code: string | null) {
    super(message);
  }
}

export const TRIAL_HAS_LICENSE = "has_license";

async function readTrialToken(): Promise<string | null> {
  const stored = await chrome.storage.local.get(TRIAL_KEY);
  return (stored[TRIAL_KEY] as { token?: string } | undefined)?.token ?? null;
}

async function isCleanTrial(): Promise<boolean> {
  const stored = await chrome.storage.local.get(CLEAN_TRIAL_KEY);
  return stored[CLEAN_TRIAL_KEY] === true;
}

export async function readTrial(): Promise<Trial | null> {
  const token = await readTrialToken();
  if (!token) return null;
  const [claims, clean] = await Promise.all([verifiedClaims(token, "chrome-trial").catch(() => null), isCleanTrial()]);
  return claims && { email: claims.email, endsAt: claims.exp * 1000, clean };
}

export async function startTrial(email: string): Promise<void> {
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
  void reportTrialUsage();
}

export function shouldReportTrialUsage(trial: Trial | null, now: number): boolean {
  return trial !== null && now < trial.endsAt + USAGE_REPORT_GRACE_MS;
}

let reportInFlight: Promise<void> | null = null;

export function reportTrialUsage(): Promise<void> {
  reportInFlight ??= sendTrialUsage().finally(() => {
    reportInFlight = null;
  });
  return reportInFlight;
}

async function sendTrialUsage(): Promise<void> {
  const [token, trial] = await Promise.all([readTrialToken(), readTrial()]);
  if (!token || !shouldReportTrialUsage(trial, Date.now())) return;
  const { recordings, firstUsedAt, lastUsedAt } = await readUsage();
  await fetch(USAGE_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ recordings, firstUsedAt, lastUsedAt }),
    credentials: "omit",
  }).catch(() => null);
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

export async function keepTrialCleanAfterUpdate(previousVersion: string | undefined): Promise<void> {
  if (previousVersion && isOlderVersion(previousVersion, WATERMARKED_TRIAL_VERSION) && (await readTrialToken())) {
    await chrome.storage.local.set({ [CLEAN_TRIAL_KEY]: true });
  }
}
