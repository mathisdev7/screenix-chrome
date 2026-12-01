import { expect, test } from "bun:test";
import { cleanTranscript, replaceWordRange } from "./transcript";

const words = [
  { text: "Helo", start: 0, end: 0.3 },
  { text: "world", start: 0.4, end: 0.8 },
  { text: "Bye", start: 2, end: 2.3 },
];

test("editing a line keeps the timing of the words around the change", () => {
  const edited = replaceWordRange(words, 0, 2, "Hello big world");
  expect(edited.map((word) => word.text)).toEqual(["Hello", "big", "world", "Bye"]);
  expect(edited[2]).toEqual(words[1]);
  expect(edited[3]).toEqual(words[2]);
  expect(edited[0].start).toBe(0);
  expect(edited[1].end).toBeCloseTo(0.3, 9);
});

test("clearing a line removes its words", () => {
  expect(replaceWordRange(words, 0, 2, "  ")).toEqual([words[2]]);
});

test("cleaning joins loose punctuation and shortens words stretched over silence", () => {
  const cleaned = cleanTranscript([
    { text: " Hello", start: 0, end: 0.4 },
    { text: ",", start: 0.4, end: 0.5 },
    { text: "", start: 0.5, end: 0.6 },
    { text: "there", start: 1, end: 9 },
  ]);
  expect(cleaned).toEqual([
    { text: "Hello,", start: 0, end: 0.4 },
    { text: "there", start: 1, end: 3.5 },
  ]);
});
