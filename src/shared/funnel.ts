import { SCREENIX_ORIGIN } from "./screenixOrigin";

export const FUNNEL_URL = `${SCREENIX_ORIGIN}/api/funnel`;
const SENT_STEPS_KEY = "funnelStepsSent";

export type FunnelStep =
  | "extension_installed"
  | "extension_trial_wall_shown"
  | "extension_trial_started"
  | "extension_trial_ended"
  | "extension_recorded"
  | "extension_exported_watermarked"
  | "extension_exported_clean"
  | "extension_license_dialog_opened"
  | "extension_upgrade_clicked"
  | "extension_license_activated";

export interface FunnelReporter {
  readSentSteps(): Promise<FunnelStep[]>;
  writeSentSteps(steps: FunnelStep[]): Promise<void>;
  send(step: FunnelStep): Promise<boolean>;
}

async function sendStep(step: FunnelStep): Promise<boolean> {
  const response = await fetch(FUNNEL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: step }),
    credentials: "omit",
    keepalive: true,
  }).catch(() => null);
  return response?.ok ?? false;
}

const chromeReporter: FunnelReporter = {
  async readSentSteps() {
    const stored = await chrome.storage.local.get(SENT_STEPS_KEY);
    return (stored[SENT_STEPS_KEY] as FunnelStep[] | undefined) ?? [];
  },
  async writeSentSteps(steps) {
    await chrome.storage.local.set({ [SENT_STEPS_KEY]: steps });
  },
  send: sendStep,
};

export function createFunnel(reporter: FunnelReporter) {
  let queue: Promise<unknown> = Promise.resolve();

  const reportOnce = async (step: FunnelStep) => {
    const sent = await reporter.readSentSteps();
    if (sent.includes(step)) return;
    await reporter.writeSentSteps([...sent, step]);
    if (await reporter.send(step)) return;
    const latest = await reporter.readSentSteps();
    await reporter.writeSentSteps(latest.filter((existing) => existing !== step));
  };

  return (step: FunnelStep): Promise<void> => {
    const next = queue.then(() => reportOnce(step)).catch(() => undefined);
    queue = next;
    return next;
  };
}

export const reportFunnelStep = createFunnel(chromeReporter);

export function reportExportSaved(watermarked: boolean): Promise<void> {
  return reportFunnelStep(watermarked ? "extension_exported_watermarked" : "extension_exported_clean");
}
