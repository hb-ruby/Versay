// Converts the official Berean Standard Bible into the files Versay uses:
//   src/bsb-index.json       books and verse counts, built into the app
//   public/bsb/v1/JHN.json   text of one book, downloaded when it's picked
//
// Run with: npm run build:bsb   (needs the `unzip` command)
// If the BSB text changes, bump VERSION so phones don't use old cached copies.

import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const VERSION = "v1";
const TEXT_URL = "https://bereanbible.com/bsb.txt";
// The plain text doesn't mark Psalm titles. The USFM markup does.
const USFM_URL = "https://bereanbible.com/bsb_usfm.zip";

const EXPECTED = { books: 66, chapters: 1189, verses: 31102, omitted: 16, titles: 116 };

const root = join(import.meta.dirname, "..");

function check(condition, message) {
  if (!condition) throw new Error(message);
}

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  check(response.ok, `${url} returned ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function unzipText(zip) {
  const folder = await mkdtemp(join(tmpdir(), "bsb-"));
  try {
    const file = join(folder, "usfm.zip");
    await writeFile(file, zip);
    return execFileSync("unzip", ["-p", file], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
  } finally {
    await rm(folder, { recursive: true });
  }
}

/** Reads "John 3:16<tab>text" lines into [{ name, chapters: [[text]] }]. */
function parseText(text) {
  const books = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^(.+) (\d+):(\d+)\t(.*)$/);
    if (!match) {
      // Only the header lines before Genesis may be skipped.
      check(books.length === 0 || line.trim() === "", `Unexpected line: ${line}`);
      continue;
    }
    const [, name, chapter, verse, verseText] = match;
    if (books.at(-1)?.name !== name) books.push({ name, chapters: [] });
    const { chapters } = books.at(-1);
    if (Number(verse) === 1) chapters.push([]);
    check(
      chapters.length === Number(chapter) && chapters.at(-1).length === Number(verse) - 1,
      `Verse out of order: ${name} ${chapter}:${verse}`,
    );
    chapters.at(-1).push(verseText.trim());
  }
  return books;
}

/** Removes footnotes and markup, leaving the words. */
function stripMarkup(usfm) {
  return usfm
    .replace(/\\(f|x) .*?\\\1\*/g, "")
    .replace(/\\\+?[a-z]+\d*\*/g, "")
    .replace(/\\\+?[a-z]+\d* /g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Finds each book's id, verse counts and (for Psalms) chapter titles. */
function parseUsfm(usfm) {
  const books = new Map();
  for (const source of usfm.split(/^\uFEFF?(?=\\id )/m).filter((s) => s.trim())) {
    const id = source.match(/^\\id (\w{3})/)[1];
    const name = source.match(/^\\h (.+)$/m)[1].trim();
    const verses = [];
    const titles = {};
    for (const [index, chapter] of source.split(/^\\c (?=\d)/m).slice(1).entries()) {
      verses.push(Math.max(...[...chapter.matchAll(/\\v (\d+)/g)].map((m) => Number(m[1]))));
      const title = id === "PSA" && chapter.match(/^\\d \\v 1 (.+)$/m);
      if (title) titles[index + 1] = stripMarkup(title[1]);
    }
    books.set(name, { id, verses, titles });
  }
  return books;
}

const [text, zip] = await Promise.all([download(TEXT_URL), download(USFM_URL)]);
const books = parseText(text.toString("utf8"));
const usfmBooks = parseUsfm(await unzipText(zip));

const totals = { books: 0, chapters: 0, verses: 0, omitted: 0, titles: 0 };
const index = [];
const files = [];

for (const { name, chapters } of books) {
  const usfm = usfmBooks.get(name);
  check(usfm, `${name} is missing from the USFM`);
  const { id, titles } = usfm;

  // Move titles out of verse 1, so they can be shown but not recited.
  for (const [chapter, title] of Object.entries(titles)) {
    const verses = chapters[chapter - 1];
    check(verses[0].startsWith(`${title} `), `Title doesn't match ${name} ${chapter}:1`);
    verses[0] = verses[0].slice(title.length).trim();
  }

  // Verses the BSB leaves out of its main text, e.g. John 5:4.
  const omitted = chapters.flatMap((verses, c) =>
    verses.flatMap((verse, v) => (verse === "" ? [`${c + 1}:${v + 1}`] : [])),
  );

  const counts = chapters.map((verses) => verses.length);
  check(
    counts.length === usfm.verses.length,
    `${name}: ${counts.length} chapters, but the USFM has ${usfm.verses.length}`,
  );
  counts.forEach((count, c) =>
    check(
      count === usfm.verses[c],
      `${name} ${c + 1}: ${count} verses, but the USFM has ${usfm.verses[c]}`,
    ),
  );

  totals.books += 1;
  totals.chapters += chapters.length;
  totals.verses += counts.reduce((sum, count) => sum + count, 0);
  totals.omitted += omitted.length;
  totals.titles += Object.keys(titles).length;

  index.push({ id, name, verses: counts, omitted });
  files.push({ id, content: { chapters, titles } });
}

for (const [key, expected] of Object.entries(EXPECTED)) {
  check(totals[key] === expected, `Expected ${expected} ${key}, found ${totals[key]}`);
}

// Nothing is written until every check has passed.
const folder = join(root, "public/bsb", VERSION);
await mkdir(folder, { recursive: true });
await Promise.all(
  files.map(({ id, content }) =>
    writeFile(join(folder, `${id}.json`), `${JSON.stringify(content)}\n`),
  ),
);
const rows = index.map((book) => `  ${JSON.stringify(book)}`).join(",\n");
await writeFile(join(root, "src/bsb-index.json"), `[\n${rows}\n]\n`);

console.log("Converted the BSB:", totals);
