import type { TranscriptWord } from "@/shared/captions";

const PUNCTUATION_ONLY = /^[\p{P}\p{S}]+$/u;
const MAX_WORD_SECONDS = 2.5;

export function cleanTranscript(words: readonly TranscriptWord[]): TranscriptWord[] {
  const cleaned: TranscriptWord[] = [];
  for (const word of words) {
    const text = word.text.trim();
    if (!text || !Number.isFinite(word.start)) continue;
    const previous = cleaned[cleaned.length - 1];
    if (previous && PUNCTUATION_ONLY.test(text)) {
      previous.text += text;
      continue;
    }
    const end = Number.isFinite(word.end) ? word.end : word.start;
    cleaned.push({ text, start: word.start, end: Math.min(Math.max(word.start, end), word.start + MAX_WORD_SECONDS) });
  }
  return cleaned;
}

export function replaceWordRange(words: readonly TranscriptWord[], from: number, to: number, text: string): TranscriptWord[] {
  const original = words.slice(from, to);
  if (original.length === 0) return [...words];
  const edited = text.match(/\S+/g) ?? [];

  let prefix = 0;
  while (prefix < original.length && prefix < edited.length && original[prefix].text === edited[prefix]) prefix += 1;
  let originalEnd = original.length;
  let editedEnd = edited.length;
  while (originalEnd > prefix && editedEnd > prefix && original[originalEnd - 1].text === edited[editedEnd - 1]) {
    originalEnd -= 1;
    editedEnd -= 1;
  }

  const replaced = original.slice(prefix, originalEnd);
  const inserted = edited.slice(prefix, editedEnd);
  const before = original[prefix - 1];
  const after = original[originalEnd];
  const spanStart = replaced[0]?.start ?? before?.end ?? after?.start ?? original[0].start;
  const spanEnd = replaced[replaced.length - 1]?.end ?? after?.start ?? before?.end ?? original[original.length - 1].end;
  const duration = Math.max(0, spanEnd - spanStart);
  const timed = inserted.map((wordText, index) => ({
    text: wordText,
    start: spanStart + (duration * index) / inserted.length,
    end: spanStart + (duration * (index + 1)) / inserted.length,
  }));

  return [...words.slice(0, from + prefix), ...timed, ...words.slice(from + originalEnd)];
}
