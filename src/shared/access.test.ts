import { describe, expect, test } from "bun:test";
import { accessFrom, buyLabel, canRecord, exportsWatermarked, recordingBlockedReason, trialDaysLeft } from "./access";
import type { License } from "./license";
import { isOlderVersion, shouldReportTrialUsage } from "./trial";

const NOW = Date.parse("2027-01-10T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const license: License = { email: "maker@example.com", expiresAt: NOW + 30 * DAY, keyHint: "ABCD" };
const activeTrial = { email: "maker@example.com", endsAt: NOW + 3 * DAY, clean: false };
const endedTrial = { email: "maker@example.com", endsAt: NOW - DAY, clean: false };

describe("accessFrom", () => {
  test("a license wins over everything", () => {
    expect(accessFrom({ license, trial: endedTrial, legacyFree: false }, NOW).kind).toBe("licensed");
  });

  test("a running trial records with a watermark", () => {
    for (const legacyFree of [false, true]) {
      const access = accessFrom({ license: null, trial: activeTrial, legacyFree }, NOW);
      expect(access.kind).toBe("trial");
      expect(canRecord(access)).toBe(true);
      expect(exportsWatermarked(access)).toBe(true);
      expect(buyLabel(access)).toBe("Remove watermark");
    }
  });

  test("a trial promised clean exports keeps them until it ends", () => {
    const trial = { ...activeTrial, clean: true };
    const running = accessFrom({ license: null, trial, legacyFree: false }, NOW);
    expect(exportsWatermarked(running)).toBe(false);
    expect(buyLabel(running)).toBe("Get a license");
    expect(exportsWatermarked(accessFrom({ license: null, trial, legacyFree: false }, trial.endsAt))).toBe(true);
  });

  test("a license during a trial removes the watermark", () => {
    expect(exportsWatermarked(accessFrom({ license, trial: activeTrial, legacyFree: false }, NOW))).toBe(false);
  });

  test("installs from before the trial keep recording with a watermark", () => {
    const access = accessFrom({ license: null, trial: endedTrial, legacyFree: true }, NOW);
    expect(access.kind).toBe("free");
    expect(canRecord(access)).toBe(true);
    expect(exportsWatermarked(access)).toBe(true);
  });

  test("an ended trial stops recording and exports with a watermark", () => {
    const access = accessFrom({ license: null, trial: endedTrial, legacyFree: false }, NOW);
    expect(access.kind).toBe("trialEnded");
    expect(canRecord(access)).toBe(false);
    expect(exportsWatermarked(access)).toBe(true);
    expect(recordingBlockedReason(access)).toContain("ended");
  });

  test("a new install needs the trial before recording", () => {
    const access = accessFrom({ license: null, trial: null, legacyFree: false }, NOW);
    expect(access.kind).toBe("needsTrial");
    expect(canRecord(access)).toBe(false);
    expect(recordingBlockedReason(access)).toContain("free trial");
  });

  test("the trial ends exactly at its end time", () => {
    expect(accessFrom({ license: null, trial: { ...activeTrial, endsAt: NOW }, legacyFree: false }, NOW).kind).toBe("trialEnded");
  });
});

describe("trialDaysLeft", () => {
  test("rounds up to whole days and never shows zero", () => {
    expect(trialDaysLeft({ email: "", endsAt: NOW + 7 * DAY, clean: false }, NOW)).toBe(7);
    expect(trialDaysLeft({ email: "", endsAt: NOW + 6 * DAY + 1, clean: false }, NOW)).toBe(7);
    expect(trialDaysLeft({ email: "", endsAt: NOW + 1000, clean: false }, NOW)).toBe(1);
  });
});

describe("isOlderVersion", () => {
  test("compares versions part by part", () => {
    expect(isOlderVersion("0.13.0", "0.14.0")).toBe(true);
    expect(isOlderVersion("0.9.0", "0.14.0")).toBe(true);
    expect(isOlderVersion("0.14.0", "0.14.0")).toBe(false);
    expect(isOlderVersion("0.14.1", "0.14.0")).toBe(false);
    expect(isOlderVersion("1.0", "0.14.0")).toBe(false);
  });
});

describe("shouldReportTrialUsage", () => {
  const day = 24 * 60 * 60 * 1000;
  const trial = { email: "a@example.com", endsAt: 10 * day, clean: false };

  test("reports during the trial and for 60 days after it ends", () => {
    expect(shouldReportTrialUsage(trial, 3 * day)).toBe(true);
    expect(shouldReportTrialUsage(trial, 69 * day)).toBe(true);
    expect(shouldReportTrialUsage(trial, 71 * day)).toBe(false);
  });

  test("reports nothing without a trial", () => {
    expect(shouldReportTrialUsage(null, 3 * day)).toBe(false);
  });
});
