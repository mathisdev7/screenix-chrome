import type { CaptionLength, CaptionSettings, TranscriptWord } from "@/shared/captions";
import { CAPTION_REFERENCE_HEIGHT, captionPillHeight, type CaptionLook } from "./look";

export interface CaptionWordLayout {
  index: number;
  text: string;
  start: number;
  end: number;
  cx: number;
  width: number;
}

export interface CaptionLine {
  firstWord: number;
  lastWord: number;
  cy: number;
  words: CaptionWordLayout[];
}

export type MeasureText = (text: string, look: CaptionLook) => number;

export const CAPTION_WORD_LEAD = 0.06;
const MAX_PAUSE = 0.6;
const MIN_WORD_SPACING = 0.04;
const SIDE_MARGIN = 0.07;
const EDGE_MARGIN = 0.03;
const MAX_CHARS: Record<CaptionLength, number> = { short: 14, medium: 24, long: 34 };
const SENTENCE_END = /[.!?。！？…]["')\]]*$/;
const CLAUSE_END = /[,;:，、；：]["')\]]*$/;

export function buildCaptionLines(
  words: readonly TranscriptWord[],
  settings: CaptionSettings,
  look: CaptionLook,
  aspect: number,
  measure: MeasureText,
): CaptionLine[] {
  if (words.length === 0 || !(aspect > 0)) return [];
  const frameHeight = CAPTION_REFERENCE_HEIGHT;
  const frameWidth = frameHeight * aspect;
  const maxWidth = Math.max(look.fontSize * 3, frameWidth * (1 - SIDE_MARGIN * 2) - look.padX * 2);
  const maxChars = MAX_CHARS[settings.length];
  const widths = words.map((word) => measure(word.text, look));
  let floor = 0;
  const timed = words.map((word) => {
    const start = Math.max(word.start, floor);
    floor = start + MIN_WORD_SPACING;
    return { ...word, start, end: Math.max(word.end, floor) };
  });

  const groups: number[][] = [];
  let group: number[] = [];
  let chars = 0;
  let width = 0;
  timed.forEach((word, index) => {
    if (group.length) {
      const previous = timed[group[group.length - 1]];
      const closesThought = SENTENCE_END.test(word.text) || CLAUSE_END.test(word.text);
      const charLimit = closesThought ? maxChars * 1.35 : maxChars;
      const shouldBreak = word.start - previous.end > MAX_PAUSE
        || chars + 1 + word.text.length > charLimit
        || width + look.wordGap + widths[index] > maxWidth
        || (SENTENCE_END.test(previous.text) && chars >= maxChars * 0.3)
        || (CLAUSE_END.test(previous.text) && chars >= maxChars * 0.6);
      if (shouldBreak) {
        groups.push(group);
        group = [];
      }
    }
    chars = group.length ? chars + 1 + word.text.length : word.text.length;
    width = group.length ? width + look.wordGap + widths[index] : widths[index];
    group.push(index);
  });
  if (group.length) groups.push(group);

  const margin = frameHeight * EDGE_MARGIN + captionPillHeight(look) / 2;
  const cy = Math.min(frameHeight - margin, Math.max(margin, look.centerY * frameHeight));

  return groups.map((indices) => {
    const lineWidth = indices.reduce((sum, index) => sum + widths[index], 0) + look.wordGap * (indices.length - 1);
    let x = frameWidth / 2 - lineWidth / 2;
    const layout = indices.map((index) => {
      const word = timed[index];
      const placed = {
        index,
        text: word.text,
        start: Math.max(0, word.start - CAPTION_WORD_LEAD),
        end: Math.max(0, word.end - CAPTION_WORD_LEAD),
        cx: x + widths[index] / 2,
        width: widths[index],
      };
      x += widths[index] + look.wordGap;
      return placed;
    });
    return { firstWord: indices[0], lastWord: indices[indices.length - 1], cy, words: layout };
  });
}
