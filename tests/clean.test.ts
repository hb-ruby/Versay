import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { cleanVerse } from "../src/clean";

const text = (pasted: string, reference?: string) => cleanVerse(pasted, reference).text;

test.each([
  ["a number before the verse", "16 For God so loved", "For God so loved"],
  ["a non-breaking space", "16\u00a0For God so loved", "For God so loved"],
  ["a number joined to the verse", "loved us.17For God did", "loved us. For God did"],
  ["a number inside quotes", '"16For God so loved"', '"For God so loved"'],
  ["bracketed numbers", "[16] For God [17] For God did", "For God For God did"],
  ["superscript numbers", "¹⁶For God so loved.¹⁷For God", "For God so loved. For God"],
  ["numbers with full stops", "1. In the beginning\n2. He was", "In the beginning He was"],
  ["chapter and verse", "3:16 For God so loved. 3:17 For God", "For God so loved. For God"],
  ["a range of verses", "16-18 This is how much", "This is how much"],
  ["a number in the middle of a sentence", "1 Paul, called 2 to the church", "Paul, called to the church"],
  ["a chapter number for verse 1", "3 Now there was a man. 2 He came", "Now there was a man. He came"],
  ["a missing first number", "For God so loved. 17 For God did", "For God so loved. For God did"],
])("removes verse numbers: %s", (_, pasted, expected) => {
  expect(text(pasted)).toBe(expected);
});

test.each([
  ["16 About 5,000 men and 12 baskets", "About 5,000 men and 12 baskets"],
  ["4 Then I heard: 144,000 from all", "Then I heard: 144,000 from all"],
  ["11 He called the 12 disciples. 12 Then he", "He called the 12 disciples. Then he"],
  ["9 On the 3rd day, 40 men", "On the 3rd day, 40 men"],
])("keeps numbers that are part of the verse: %s", (pasted, expected) => {
  expect(text(pasted)).toBe(expected);
});

test("uses the typed reference to spot verse numbers", () => {
  expect(text("so that 17 whoever has 12 baskets", "John 3:16-17")).toBe(
    "so that whoever has 12 baskets",
  );
});

test.each([
  ["his one and only[a] Son,[b] that", "his one and only Son, that"],
  ["his only [a] , Son(A) and(BC) God[c]’s", "his only, Son and God’s"],
  ["he *said† to them¶", "he said to them"],
  ["his only Son1, that", "his only Son, that"],
])("removes footnote marks: %s", (pasted, expected) => {
  expect(text(pasted)).toBe(expected);
});

test("keeps bracketed words that are part of the translation", () => {
  expect(text("God [is] love [and mercy]")).toBe("God [is] love [and mercy]");
});

test("joins lines, and removes extra spaces and invisible characters", () => {
  expect(text("  The LORD is my\r\n  shepherd;\n\n\tI shall\u200b not  want. ")).toBe(
    "The LORD is my shepherd; I shall not want.",
  );
});

test.each([
  ["For God so loved.\n\nJohn 3:16 NIV\n\nhttps://bible.com/bible/111/jhn.3.16.NIV"],
  ["John 3:16\nNew International Version\n16 For God so loved."],
  ["John 3:16 (NIV) 16 For God so loved."],
  ["For God so loved. (John 3:16, NIV)"],
  ["For God so loved. — John 3:16 NIV"],
  ["John 3:16 NIV - For God so loved."],
])("takes the reference and translation out of %j", (pasted) => {
  expect(cleanVerse(pasted)).toEqual({
    text: "For God so loved.",
    reference: "John 3:16",
    translation: "NIV",
  });
});

test("handles books that start with a number", () => {
  expect(cleanVerse("1 John 4:8 God is love.")).toEqual({
    text: "God is love.",
    reference: "1 John 4:8",
  });
  expect(cleanVerse("God is love. 1 John 4:8 ESV").reference).toBe("1 John 4:8");
});

test("joins a reference on every verse into a range", () => {
  expect(cleanVerse("Jhn 3:16 KJV - For God so\nJhn 3:17 KJV - For God sent")).toEqual({
    text: "For God so For God sent",
    reference: "Jhn 3:16-17",
    translation: "KJV",
  });
});

test("removes headings, footnotes and copyright from a whole web page selection", () => {
  const pasted = `John 3:16–17
New International Version

For God So Loved the World
16 For God so loved the world[a] that he gave. 17 For God did not.

Read full chapter
Footnotes
a. John 3:16 Or something else

Holy Bible, New International Version®, NIV® Copyright © 2011`;
  expect(cleanVerse(pasted)).toEqual({
    text: "For God so loved the world that he gave. For God did not.",
    reference: "John 3:16-17",
    translation: "NIV",
  });
});

test("spots a verse number after a verse the translation leaves out", () => {
  expect(text("36 What prevents me? 38 And he gave orders")).toBe(
    "What prevents me? And he gave orders",
  );
});

test("keeps a number at the start if it doesn't match the reference", () => {
  expect(text("30 milk camels", "Genesis 32:15")).toBe("30 milk camels");
  expect(text("15 30 milk camels", "Genesis 32:15")).toBe("30 milk camels");
});

type Verse = { verse: string; number: number };

const folder = join(import.meta.dirname, "../public/bsb/v1");
const chapters = readdirSync(folder).flatMap((file) => {
  const book: { chapters: string[][] } = JSON.parse(readFileSync(join(folder, file), "utf8"));
  return book.chapters.map((verses, i) => ({
    name: `${file} ${i + 1}`,
    chapter: i + 1,
    verses: verses
      .map((verse, v): Verse => ({ verse, number: v + 1 }))
      .filter(({ verse }) => verse !== ""),
  }));
});

test("leaves almost every BSB verse as it is when there's nothing to remove", () => {
  const changed = chapters.flatMap(({ name, chapter, verses }) =>
    verses
      .filter(({ verse, number }) => text(verse, `Book ${chapter}:${number}`) !== verse)
      .map(({ verse }) => `${name}: ${verse}`),
  );
  // "12 in all" in verse 11 and "20 men" in verse 19 look just like the next verse's number.
  expect(changed).toEqual([
    expect.stringMatching(/^1CH.json 25: .*12 in all;$/),
    expect.stringMatching(/^EZR.json 8: .*20 men\.$/),
  ]);
});

test.each([
  ["on one line", " ", " ", []],
  ["on separate lines", " ", "\n", []],
  // With no spaces, a verse that starts with a number can't be told apart from
  // its verse number: "54,000" is verse 5, "4,000 are to be gatekeepers".
  // Ephesians 3 is only a difference in spacing around "...".
  [
    "with no spaces",
    "",
    "",
    ["1CH 23", "EPH 3", "EXO 30", "EZR 1", "EZR 2", "EZR 8", "GEN 32", "NEH 7", "NUM 31"],
  ],
])("removes the numbers from BSB chapters copied %s", (_, afterNumber, afterVerse, exceptions) => {
  // Whether there's a space after a dash makes no difference to reciting it.
  const ignoreDashSpaces = (words: string) => words.replace(/— /g, "—");
  const wrong = chapters
    .filter(({ verses }) => {
      const pasted = verses.map((v) => v.number + afterNumber + v.verse).join(afterVerse);
      const expected = verses.map((v) => v.verse).join(" ");
      return ignoreDashSpaces(text(pasted)) !== ignoreDashSpaces(expected);
    })
    .map(({ name }) => name.replace(".json", ""));
  expect(wrong).toEqual(exceptions);
});
