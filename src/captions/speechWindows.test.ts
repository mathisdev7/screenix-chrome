import { expect, test } from "bun:test";
import { speechWindows } from "./speechWindows";

const RATE = 1000;

function tone(seconds: number, quiet: [number, number][] = []): Float32Array {
  const audio = new Float32Array(seconds * RATE);
  for (let index = 0; index < audio.length; index++) {
    const time = index / RATE;
    audio[index] = quiet.some(([from, to]) => time >= from && time < to) ? 0 : Math.sin(index) * 0.5;
  }
  return audio;
}

test("short audio is one window", () => {
  const windows = speechWindows(tone(12), RATE);
  expect(windows).toHaveLength(1);
  expect(windows[0].start).toBe(0);
  expect(windows[0].samples).toHaveLength(12 * RATE);
});

test("long audio is cut in a pause and covers every sample once", () => {
  const audio = tone(70, [[24, 24.4], [50, 50.4]]);
  const windows = speechWindows(audio, RATE);
  expect(windows.map((window) => Math.round(window.start * 10) / 10)).toEqual([0, 24.1, 50.1]);
  expect(windows.reduce((sum, window) => sum + window.samples.length, 0)).toBe(audio.length);
  for (const window of windows) expect(window.samples.length).toBeLessThanOrEqual(28 * RATE);
});

test("silent stretches are skipped", () => {
  const windows = speechWindows(tone(80, [[0, 40]]), RATE);
  expect(windows.every((window) => window.start >= 20)).toBe(true);
  expect(speechWindows(new Float32Array(5 * RATE), RATE)).toEqual([]);
});
