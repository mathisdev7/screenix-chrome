import { expect, test } from "bun:test";
import { DEFAULT_CAPTION_SETTINGS, type CaptionSettings, type TranscriptWord } from "@/shared/captions";
import { resolveCaptionLook, type CaptionLook } from "./look";
import { buildCaptionLines } from "./phrases";
import { buildCaptionTimeline, CAPTION_TIMING, pillFrame, wordHighlight, wordOpacity, wordRise, wordSpoken } from "./timeline";

const measure = (text: string, look: CaptionLook) => text.length * look.fontSize * 0.55;
const spoken = (start: number, texts: string[], step = 0.3): TranscriptWord[] =>
  texts.map((text, index) => ({ text, start: start + index * step, end: start + index * step + step * 0.8 }));
const settings = DEFAULT_CAPTION_SETTINGS;
const look = resolveCaptionLook(settings);
const linesFor = (words: TranscriptWord[], custom: CaptionSettings = settings) =>
  buildCaptionLines(words, custom, resolveCaptionLook(custom), 16 / 9, measure);
const lineTexts = (lines: { words: { text: string }[] }[]) => lines.map((line) => line.words.map((word) => word.text).join(" "));

test("lines break on pauses and sentence ends and keep spoken order", () => {
  const words = [...spoken(0, ["Hi,", "Harry."]), ...spoken(0.7, ["Just", "making", "this"]), ...spoken(5, ["After", "pause"])];
  const lines = linesFor(words);
  expect(lineTexts(lines)).toEqual(["Hi, Harry.", "Just making this", "After pause"]);
  const starts = lines.flatMap((line) => line.words.map((word) => word.start));
  expect([...starts].sort((a, b) => a - b)).toEqual(starts);
});

test("shorter lines hold fewer characters and stay inside the frame", () => {
  const words = spoken(0, "this is a fairly long sentence without any punctuation at all in it".split(" "), 0.2);
  const longest = (custom: CaptionSettings) => Math.max(...lineTexts(linesFor(words, custom)).map((text) => text.length));
  expect(longest({ ...settings, length: "short" })).toBeLessThanOrEqual(14);
  expect(longest({ ...settings, length: "long" })).toBeGreaterThan(longest({ ...settings, length: "short" }));
  const narrow = buildCaptionLines(words, settings, look, 9 / 16, measure);
  for (const line of narrow) {
    const last = line.words[line.words.length - 1];
    expect(line.words[0].cx - line.words[0].width / 2).toBeGreaterThanOrEqual(0);
    expect(last.cx + last.width / 2).toBeLessThanOrEqual(1080 * (9 / 16));
  }
});

test("the pill grows from a fixed left edge as words appear", () => {
  const timeline = buildCaptionTimeline(linesFor(spoken(1, ["One", "two", "three"])), look);
  expect(timeline.pills).toHaveLength(3);
  expect(timeline.pills[0].fadeIn && !timeline.pills[0].fadeOut).toBe(true);
  expect(timeline.pills[2].fadeOut).toBe(true);
  const left = (rect: { cx: number; width: number }) => rect.cx - rect.width / 2;
  const second = timeline.pills[1];
  for (const time of [second.start, second.start + 0.05, second.start + 0.1, second.end - 0.01]) {
    expect(left(pillFrame(second, time))).toBeCloseTo(left(second.to), 6);
  }
  expect(pillFrame(second, second.start + 0.05).width).toBeGreaterThan(second.from.width);
});

test("connected lines morph the pill and fade old text before new words", () => {
  const lines = linesFor([...spoken(0, ["First", "line."]), ...spoken(0.7, ["Second", "line"])]);
  const timeline = buildCaptionTimeline(lines, look);
  const [first, second] = timeline.lines;
  const switchAt = lines[1].words[0].start;
  expect(first.end).toBeCloseTo(switchAt + CAPTION_TIMING.textFadeOut, 9);
  expect(second.words[0].start).toBeGreaterThanOrEqual(first.end - 1e-9);
  expect(timeline.pills.find((pill) => pill.start === switchAt)?.fadeIn).toBe(false);
  expect(wordOpacity(first.words[0], first.end)).toBe(0);
});

test("a pill that gets narrower waits until the old text has faded", () => {
  const lines = linesFor([...spoken(0, ["A", "much", "longer", "line."]), ...spoken(1.3, ["Short"])]);
  const timeline = buildCaptionTimeline(lines, look);
  const shrink = timeline.pills.find((pill) => pill.to.width < pill.from.width)!;
  expect(pillFrame(shrink, shrink.start + CAPTION_TIMING.textFadeOut).width).toBe(shrink.from.width);
  expect(pillFrame(shrink, shrink.start + CAPTION_TIMING.textFadeOut + CAPTION_TIMING.pillMorph).width).toBeCloseTo(shrink.to.width, 6);
});

test("words rise into place while they fade in", () => {
  const [line] = buildCaptionTimeline(linesFor(spoken(1, ["One", "two"])), look).lines;
  const word = line.words[1];
  expect(wordRise(word, word.start)).toBe(1);
  expect(wordRise(word, word.start + CAPTION_TIMING.wordFade / 2)).toBeLessThan(0.5);
  expect(wordRise(word, word.start + CAPTION_TIMING.wordFade)).toBe(0);
  expect(wordSpoken(word, word.start)).toBe(1);
});

test("highlight shows the whole line at once and lights the spoken word", () => {
  const highlight: CaptionSettings = { ...settings, animation: "highlight" };
  const highlightLook = resolveCaptionLook(highlight);
  const timeline = buildCaptionTimeline(linesFor(spoken(1, ["One", "two", "three"]), highlight), highlightLook);
  expect(timeline.pills).toHaveLength(1);
  const words = timeline.lines[0].words;
  expect(words.every((word) => word.start === words[0].start)).toBe(true);
  const second = words[1];
  expect(wordHighlight(second, second.highlight!.start - 0.01)).toBe(0);
  expect(wordHighlight(second, second.highlight!.start + 0.1)).toBe(1);
  expect(wordHighlight(second, words[2].highlight!.start + 0.1)).toBe(0);
  expect(wordSpoken(second, second.highlight!.start - 0.01)).toBe(0);
  expect(wordSpoken(second, words[2].highlight!.start + 0.1)).toBe(1);
  expect(words[2].highlight!.end).toBe(timeline.lines[0].end);
});

test("background choices set the pill and the text shadow", () => {
  expect(resolveCaptionLook({ ...settings, background: "none" }).fill).toBeNull();
  expect(resolveCaptionLook({ ...settings, background: "none" }).shadow).not.toBeNull();
  const glass = resolveCaptionLook({ ...settings, background: "glass" });
  expect(glass.backdropBlur).toBeGreaterThan(0);
  expect(glass.border).not.toBeNull();
  const round = resolveCaptionLook({ ...settings, radius: 1 });
  expect(round.radius).toBe((round.lineHeight + round.padY * 2) / 2);
  expect(resolveCaptionLook(settings).squircle).toBe(true);
  expect(resolveCaptionLook({ ...settings, squircle: false }).squircle).toBe(false);
});
