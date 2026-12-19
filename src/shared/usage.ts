const STORAGE_KEY = "usage";

export interface Usage {
  recordings: number;
  recordedSeconds: number;
  watermarkedExports: number;
  cleanExports: number;
  shareLinks: number;
  firstUsedAt: number | null;
  lastUsedAt: number | null;
}

export type UsageEvent =
  | { kind: "recording"; seconds: number }
  | { kind: "export"; watermarked: boolean }
  | { kind: "share" };

export const EMPTY_USAGE: Usage = {
  recordings: 0,
  recordedSeconds: 0,
  watermarkedExports: 0,
  cleanExports: 0,
  shareLinks: 0,
  firstUsedAt: null,
  lastUsedAt: null,
};

export function addUsage(usage: Usage, event: UsageEvent, now: number): Usage {
  const next = { ...usage, firstUsedAt: usage.firstUsedAt ?? now, lastUsedAt: now };
  switch (event.kind) {
    case "recording":
      return { ...next, recordings: next.recordings + 1, recordedSeconds: Math.round(next.recordedSeconds + Math.max(0, event.seconds)) };
    case "export":
      return event.watermarked
        ? { ...next, watermarkedExports: next.watermarkedExports + 1 }
        : { ...next, cleanExports: next.cleanExports + 1 };
    case "share":
      return { ...next, shareLinks: next.shareLinks + 1 };
  }
}

export async function readUsage(): Promise<Usage> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return { ...EMPTY_USAGE, ...(stored[STORAGE_KEY] as Partial<Usage> | undefined) };
}

let queue: Promise<unknown> = Promise.resolve();

export function countUsage(event: UsageEvent): Promise<void> {
  const next = queue
    .then(async () => chrome.storage.local.set({ [STORAGE_KEY]: addUsage(await readUsage(), event, Date.now()) }))
    .catch(() => undefined);
  queue = next;
  return next;
}
