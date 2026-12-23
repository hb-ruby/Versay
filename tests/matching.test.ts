import { describe, test } from "vitest";

// To fill in when the recitation matching is written.
// See "Recitation matching" in docs/requirements.md.

describe("ignores differences that don't matter (FR-7)", () => {
  test.todo("punctuation and capital letters");
  test.todo('numbers written as digits: "3" and "three"');
});

describe("accepts words dictation got slightly wrong (FR-7a)", () => {
  test.todo('names: "Nick a Demus" for Nicodemus');
  test.todo('split words: "Beth lehem" for Bethlehem');
});

describe("reports real mistakes (FR-6, FR-7b)", () => {
  test.todo("a missed word, without marking the rest wrong");
  test.todo("an added word, without marking the rest wrong");
  test.todo('a different real word: "God" for "Lord"');
});
