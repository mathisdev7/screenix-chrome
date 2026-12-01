import { clamp01, easeOutCubic } from "../zoom/easing";
import { captionPillHeight, type CaptionLook } from "./look";
import type { CaptionLine } from "./phrases";

export const CAPTION_TIMING = {
  wordFade: 0.2,
  textFadeOut: 0.12,
  pillMorph: 0.16,
  pillFadeIn: 0.18,
  pillFadeOut: 0.22,
  hold: 0.9,
  linkGap: 1.1,
  highlightFade: 0.08,
} as const;

export interface CaptionRect {
  cx: number;
  cy: number;
  width: number;
  height: number;
}

export interface CaptionWordEvent {
  index: number;
  text: string;
  cx: number;
  cy: number;
  width: number;
  start: number;
  end: number;
  highlight: { start: number; end: number } | null;
}

export interface CaptionTimelineLine {
  start: number;
  end: number;
  firstWord: number;
  lastWord: number;
  words: CaptionWordEvent[];
}

export interface CaptionPillSegment {
  start: number;
  end: number;
  from: CaptionRect;
  to: CaptionRect;
  fadeIn: boolean;
  fadeOut: boolean;
}

export interface CaptionTimeline {
  lines: CaptionTimelineLine[];
  pills: CaptionPillSegment[];
}

export interface CaptionPillFrame extends CaptionRect {
  opacity: number;
}

export function easeOut(progress: number): number {
  return Math.sqrt(clamp01(progress));
}

function pillRect(line: CaptionLine, count: number, look: CaptionLook): CaptionRect {
  const first = line.words[0];
  const last = line.words[count - 1];
  const left = first.cx - first.width / 2 - look.padX;
  const right = last.cx + last.width / 2 + look.padX;
  return { cx: (left + right) / 2, cy: line.cy, width: right - left, height: captionPillHeight(look) };
}

export function buildCaptionTimeline(lines: CaptionLine[], look: CaptionLook): CaptionTimeline {
  const timing = CAPTION_TIMING;
  const result: CaptionTimeline = { lines: [], pills: [] };
  let keyframes: { time: number; rect: CaptionRect }[] = [];
  let revealAfter = Number.NEGATIVE_INFINITY;
  const highlight = look.animation === "highlight";

  const flushRun = (runEnd: number) => {
    const unique = keyframes.filter((frame, index) => keyframes[index + 1]?.time !== frame.time);
    unique.forEach((frame, index) => {
      const next = unique[index + 1];
      const end = next ? next.time : runEnd;
      if (end <= frame.time) return;
      const previous = unique[index - 1];
      result.pills.push({
        start: frame.time,
        end,
        from: previous ? previous.rect : frame.rect,
        to: frame.rect,
        fadeIn: !previous,
        fadeOut: !next,
      });
    });
    keyframes = [];
  };

  lines.forEach((line, lineIndex) => {
    const next = lines[lineIndex + 1];
    const lastWord = line.words[line.words.length - 1];
    const lineStart = line.words[0].start;
    const nextStart = next?.words[0].start;
    const connected = nextStart != null && nextStart - lastWord.end <= timing.linkGap;
    const runEnd = Math.max(
      lastWord.start + 0.4,
      Math.min(lastWord.end + timing.hold, nextStart != null ? nextStart - 0.02 : Number.POSITIVE_INFINITY),
    );
    const textEnd = connected ? nextStart! + timing.textFadeOut : runEnd;

    if (highlight) {
      keyframes.push({ time: lineStart, rect: pillRect(line, line.words.length, look) });
    } else {
      line.words.forEach((word, wordIndex) => {
        keyframes.push({ time: word.start, rect: pillRect(line, wordIndex + 1, look) });
      });
    }
    result.lines.push({
      start: lineStart,
      end: textEnd,
      firstWord: line.firstWord,
      lastWord: line.lastWord,
      words: line.words.map((word, wordIndex) => ({
        index: word.index,
        text: word.text,
        cx: word.cx,
        cy: line.cy,
        width: word.width,
        start: Math.min(Math.max(highlight ? lineStart : word.start, revealAfter), textEnd - timing.textFadeOut),
        end: textEnd,
        highlight: highlight
          ? { start: word.start, end: line.words[wordIndex + 1]?.start ?? textEnd }
          : null,
      })),
    });
    revealAfter = connected ? nextStart! + timing.textFadeOut : Number.NEGATIVE_INFINITY;
    if (!connected) flushRun(runEnd);
  });

  return result;
}

export function pillFrame(segment: CaptionPillSegment, time: number): CaptionPillFrame {
  const timing = CAPTION_TIMING;
  const duration = segment.end - segment.start;
  const morph = Math.min(timing.pillMorph, duration);
  const delay = segment.to.width < segment.from.width ? Math.min(timing.textFadeOut, duration / 2) : 0;
  const progress = morph > 0 ? clamp01((time - segment.start - delay) / morph) : 1;
  const fadeIn = segment.fadeIn ? Math.min(timing.pillFadeIn, duration / 2) : 0;
  const fadeOut = segment.fadeOut ? Math.min(timing.pillFadeOut, duration / 2) : 0;
  const opacity = Math.min(
    fadeIn > 0 ? clamp01((time - segment.start) / fadeIn) : 1,
    fadeOut > 0 ? clamp01((segment.end - time) / fadeOut) : 1,
  );
  const fromLeft = segment.from.cx - segment.from.width / 2;
  const toLeft = segment.to.cx - segment.to.width / 2;
  const left = fromLeft + (toLeft - fromLeft) * progress;
  const width = segment.from.width + (segment.to.width - segment.from.width) * easeOut(progress);
  return {
    cx: left + width / 2,
    cy: segment.to.cy,
    width,
    height: segment.to.height,
    opacity,
  };
}

export function wordOpacity(word: CaptionWordEvent, time: number): number {
  const duration = word.end - word.start;
  const fadeIn = Math.min(CAPTION_TIMING.wordFade, duration / 2);
  const fadeOut = Math.min(CAPTION_TIMING.textFadeOut, duration / 2);
  return Math.min(
    fadeIn > 0 ? clamp01((time - word.start) / fadeIn) : 1,
    fadeOut > 0 ? clamp01((word.end - time) / fadeOut) : 1,
  );
}

export function wordRise(word: CaptionWordEvent, time: number): number {
  const fadeIn = Math.min(CAPTION_TIMING.wordFade, (word.end - word.start) / 2);
  return fadeIn > 0 ? 1 - easeOutCubic((time - word.start) / fadeIn) : 0;
}

export function wordSpoken(word: CaptionWordEvent, time: number): number {
  if (!word.highlight) return 1;
  return clamp01((time - word.highlight.start) / CAPTION_TIMING.wordFade);
}

export function wordHighlight(word: CaptionWordEvent, time: number): number {
  const span = word.highlight;
  if (!span) return 0;
  const fade = Math.min(CAPTION_TIMING.highlightFade, span.end - span.start);
  if (!(fade > 0)) return time >= span.start && time < span.end ? 1 : 0;
  return Math.min(clamp01((time - span.start) / fade), 1 - clamp01((time - span.end) / fade));
}

export function findPillSegment(pills: CaptionPillSegment[], time: number): number {
  let low = 0;
  let high = pills.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (time < pills[middle].start) high = middle - 1;
    else if (time >= pills[middle].end) low = middle + 1;
    else return middle;
  }
  return -1;
}

export function visibleLines(timeline: CaptionTimeline, time: number): CaptionTimelineLine[] {
  return timeline.lines.filter((line) => time >= line.start && time < line.end);
}
