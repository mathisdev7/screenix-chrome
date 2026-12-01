import type { TranscriptWord } from "@/shared/captions";
import { SPEECH_SAMPLE_RATE } from "./speechWindows";

const FRAME_SECONDS = 0.02;
const LOUD_PERCENTILE = 0.95;
const SPEECH_RATIO = 0.12;
const MIN_SPEECH_PEAK = 0.01;
const MIN_WORD_SECONDS = 0.2;

function framePeaks(audio: Float32Array, frame: number): Float32Array {
  const peaks = new Float32Array(Math.ceil(audio.length / frame));
  for (let index = 0; index < audio.length; index++) {
    const level = Math.abs(audio[index]);
    const slot = Math.floor(index / frame);
    if (level > peaks[slot]) peaks[slot] = level;
  }
  return peaks;
}

function speechThreshold(peaks: Float32Array): number {
  const sorted = Float32Array.from(peaks).sort();
  const loud = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * LOUD_PERCENTILE))] ?? 0;
  return Math.max(MIN_SPEECH_PEAK, loud * SPEECH_RATIO);
}

export function snapWordsToSpeech(words: readonly TranscriptWord[], audio: Float32Array, rate = SPEECH_SAMPLE_RATE): TranscriptWord[] {
  const frame = Math.max(1, Math.round(FRAME_SECONDS * rate));
  const peaks = framePeaks(audio, frame);
  const threshold = speechThreshold(peaks);
  const frameAt = (time: number) => Math.max(0, Math.floor((time * rate) / frame));

  return words.map((word, index) => {
    const first = frameAt(word.start);
    if (first >= peaks.length || peaks[first] >= threshold) return word;
    const limit = Math.min(peaks.length, frameAt(words[index + 1]?.start ?? Infinity));
    let onset = first;
    while (onset < limit && peaks[onset] < threshold) onset++;
    if (onset >= limit) return word;
    const start = (onset * frame) / rate;
    return { ...word, start, end: Math.max(word.end, start + MIN_WORD_SECONDS) };
  });
}
