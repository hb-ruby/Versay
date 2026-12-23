import { beforeEach, describe, expect, test, vi } from "vitest";
import { serveBsbFiles } from "./bsb-files";

let bible: typeof import("../src/bible");
let fetchFile: ReturnType<typeof serveBsbFiles>;

beforeEach(async () => {
  fetchFile = serveBsbFiles();
  // A fresh copy each time, so no books are already in memory.
  vi.resetModules();
  bible = await import("../src/bible");
});

function book(id: string) {
  const found = bible.books.find((b) => b.id === id);
  if (!found) throw new Error(`No such book: ${id}`);
  return found;
}

describe("verseNumbers", () => {
  test("lists every verse in a chapter", () => {
    const verses = bible.verseNumbers(book("JHN"), 3);
    expect(verses).toHaveLength(36);
    expect(verses[0]).toBe(1);
    expect(verses.at(-1)).toBe(36);
  });

  test("skips verses the BSB omits, keeping the numbering", () => {
    const verses = bible.verseNumbers(book("JHN"), 5);
    expect(verses.slice(2, 5)).toEqual([3, 5, 6]);
  });

  test("is empty for a chapter that doesn't exist", () => {
    expect(bible.verseNumbers(book("JHN"), 22)).toEqual([]);
  });
});

describe("loadPassage", () => {
  test("loads a single verse", async () => {
    expect(await bible.loadPassage(book("JHN"), 11, 35)).toEqual({
      reference: "John 11:35",
      translation: "BSB",
      text: "Jesus wept.",
    });
  });

  test("joins a range of verses", async () => {
    const passage = await bible.loadPassage(book("JHN"), 1, 1, 5);
    const verses = await Promise.all(
      [1, 2, 3, 4, 5].map((verse) => bible.loadPassage(book("JHN"), 1, verse)),
    );
    expect(passage.reference).toBe("John 1:1-5");
    expect(passage.text).toBe(verses.map((verse) => verse.text).join(" "));
  });

  test("leaves no gap where a range includes an omitted verse", async () => {
    const { text } = await bible.loadPassage(book("ACT"), 8, 36, 38);
    const before = await bible.loadPassage(book("ACT"), 8, 36);
    const after = await bible.loadPassage(book("ACT"), 8, 38);
    expect(text).toBe(`${before.text} ${after.text}`);
  });

  test("keeps a Psalm's title apart from its text", async () => {
    const passage = await bible.loadPassage(book("PSA"), 23, 1, 2);
    expect(passage.title).toBe("A Psalm of David.");
    expect(passage.text).toMatch(/^The LORD is my shepherd/);
  });

  test("has no title when the passage starts after verse 1", async () => {
    expect(await bible.loadPassage(book("PSA"), 23, 2, 3)).not.toHaveProperty("title");
  });

  test("rejects a verse the BSB omits", async () => {
    await expect(bible.loadPassage(book("JHN"), 5, 4)).rejects.toThrow("isn't in the BSB");
  });

  test("downloads each book once", async () => {
    await bible.loadPassage(book("JHN"), 1, 1);
    await bible.loadPassage(book("JHN"), 3, 16);
    expect(fetchFile).toHaveBeenCalledTimes(1);
  });

  test("can try again after a failed download", async () => {
    fetchFile.mockResolvedValueOnce(new Response("", { status: 503 }));
    await expect(bible.loadPassage(book("JHN"), 3, 16)).rejects.toThrow("503");
    await expect(bible.loadPassage(book("JHN"), 3, 16)).resolves.toBeDefined();
  });
});

describe("parseReference", () => {
  test("reads single verses and ranges", () => {
    expect(bible.parseReference("John 3:16")).toEqual({
      book: book("JHN"), chapter: 3, from: 16, to: 16,
    });
    expect(bible.parseReference("Song of Solomon 8:10-14")).toEqual({
      book: book("SNG"), chapter: 8, from: 10, to: 14,
    });
  });

  test.each(["John", "Jonn 3:16", "John 22:1", "John 3:37", "John 5:4", "John 3:5-2"])(
    "doesn't accept %s",
    (reference) => expect(bible.parseReference(reference)).toBeUndefined(),
  );
});

test("the book files match the index", async () => {
  let verses = 0;
  let omitted = 0;
  for (const b of bible.books) {
    const { chapters } = await bible.loadBook(b);
    expect(chapters.map((chapter) => chapter.length), b.name).toEqual(b.verses);
    const blank = chapters.flatMap((chapter, c) =>
      chapter.flatMap((text, v) => (text === "" ? [`${c + 1}:${v + 1}`] : [])),
    );
    expect(blank, b.name).toEqual(b.omitted);
    verses += chapters.flat().length;
    omitted += blank.length;
  }
  expect(bible.books).toHaveLength(66);
  expect(verses).toBe(31102);
  expect(omitted).toBe(16);
});
