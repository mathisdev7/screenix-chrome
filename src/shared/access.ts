import { readLicense, refreshLicense, type License } from "./license";
import { isLegacyFree, readTrial, TRIAL_STORAGE_KEYS, type Trial } from "./trial";

export type Access =
  | { kind: "licensed"; license: License }
  | { kind: "trial"; trial: Trial }
  | { kind: "free" }
  | { kind: "trialEnded"; trial: Trial }
  | { kind: "needsTrial" };

const DAY_MS = 24 * 60 * 60 * 1000;
const ACCESS_STORAGE_KEYS: readonly string[] = ["license", ...TRIAL_STORAGE_KEYS];

export function accessFrom(state: { license: License | null; trial: Trial | null; legacyFree: boolean }, now: number): Access {
  if (state.license) return { kind: "licensed", license: state.license };
  if (state.trial && now < state.trial.endsAt) return { kind: "trial", trial: state.trial };
  if (state.legacyFree) return { kind: "free" };
  if (state.trial) return { kind: "trialEnded", trial: state.trial };
  return { kind: "needsTrial" };
}

export async function readAccess(now = Date.now()): Promise<Access> {
  const [license, trial, legacyFree] = await Promise.all([readLicense(), readTrial(), isLegacyFree()]);
  return accessFrom({ license, trial, legacyFree }, now);
}

export async function currentAccess(): Promise<Access> {
  await refreshLicense();
  return readAccess();
}

export function canRecord(access: Access): boolean {
  return access.kind === "licensed" || access.kind === "trial" || access.kind === "free";
}

export function exportsWatermarked(access: Access): boolean {
  if (access.kind === "trial") return !access.trial.clean;
  return access.kind !== "licensed";
}

export function buyLabel(access: Access): string {
  return canRecord(access) && exportsWatermarked(access) ? "Remove watermark" : "Get a license";
}

export function trialDaysLeft(trial: Trial, now = Date.now()): number {
  return Math.max(1, Math.ceil((trial.endsAt - now) / DAY_MS));
}

export function recordingBlockedReason(access: Access): string | null {
  switch (access.kind) {
    case "needsTrial":
      return "Start your free trial in the Screenix popup to record.";
    case "trialEnded":
      return "Your free trial has ended. Get a license in the Screenix popup to keep recording.";
    default:
      return null;
  }
}

export function onAccessChanged(listener: () => void): () => void {
  const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === "local" && ACCESS_STORAGE_KEYS.some((key) => key in changes)) listener();
  };
  chrome.storage.onChanged.addListener(onChanged);
  return () => chrome.storage.onChanged.removeListener(onChanged);
}
