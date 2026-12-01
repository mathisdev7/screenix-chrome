import { expect, test } from "bun:test";
import { snapWordsToSpeech } from "./wordOnsets";

const RATE = 1000;

function speech(seconds: number, spoken: [number, number][]): Float32Array {
  const audio = new Float32Array(seconds * RATE);
  for (let index = 0; index < audio.length; index++) {
    const time = index / RATE;
    audio[index] = spoken.some(([from, to]) => time >= from && time < to) ? 0.5 : 0.001;
  }
  return audio;
}

const audio = speech(10, [[1, 1.4], [1.8, 2.2], [7.5, 8]]);

test("a word that starts in silence moves to where its sound begins", () => {
  const [first, second, third] = snapWordsToSpeech(
    [{ text: "Front", start: 0.02, end: 1.3 }, { text: "left", start: 1.82, end: 2.2 }, { text: "Rear", start: 2.6, end: 7.1 }],
    audio,
    RATE,
  );
  expect(first).toEqual({ text: "Front", start: 1, end: 1.3 });
  expect(second).toEqual({ text: "left", start: 1.82, end: 2.2 });
  expect(third.start).toBe(7.5);
  expect(third.end).toBe(7.7);
});

test("a word with no sound before the next one keeps its timing", () => {
  const words = [{ text: "um", start: 3, end: 3.4 }, { text: "Rear", start: 7.5, end: 8 }];
  expect(snapWordsToSpeech(words, audio, RATE)).toEqual(words);
});
