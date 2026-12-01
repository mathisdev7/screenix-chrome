export const SPEECH_SAMPLE_RATE = 16_000;

const MAX_WINDOW_SECONDS = 28;
const CUT_SEARCH_SECONDS = 8;
const CUT_FRAME_SECONDS = 0.1;
const SILENCE_PEAK = 0.01;

export interface SpeechWindow {
  start: number;
  samples: Float32Array;
}

function peak(audio: Float32Array, from: number, to: number): number {
  let max = 0;
  for (let index = from; index < to; index++) max = Math.max(max, Math.abs(audio[index]));
  return max;
}

function energy(audio: Float32Array, from: number, to: number): number {
  let sum = 0;
  for (let index = from; index < to; index++) sum += audio[index] * audio[index];
  return sum;
}

function quietestCut(audio: Float32Array, from: number, to: number, rate: number): number {
  const frame = Math.round(CUT_FRAME_SECONDS * rate);
  let best = to;
  let lowest = Infinity;
  for (let start = from; start + frame <= to; start += frame) {
    const level = energy(audio, start, start + frame);
    if (level < lowest) {
      lowest = level;
      best = start + Math.round(frame / 2);
    }
  }
  return best;
}

export function speechWindows(audio: Float32Array, rate = SPEECH_SAMPLE_RATE): SpeechWindow[] {
  const windows: SpeechWindow[] = [];
  const maxLength = MAX_WINDOW_SECONDS * rate;
  let offset = 0;
  while (offset < audio.length) {
    const limit = offset + maxLength;
    const end = limit < audio.length ? quietestCut(audio, limit - CUT_SEARCH_SECONDS * rate, limit, rate) : audio.length;
    if (peak(audio, offset, end) >= SILENCE_PEAK) windows.push({ start: offset / rate, samples: audio.slice(offset, end) });
    offset = end;
  }
  return windows;
}
