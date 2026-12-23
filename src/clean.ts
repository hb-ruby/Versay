import { books } from "./bible";

export type CleanedVerse = {
  /** Just the words of the verse, on one line. */
  text: string;
  /** The reference found in the pasted text, if any, e.g. "John 3:16-17" */
  reference?: string;
  /** The translation found in the pasted text, if any, e.g. "NIV" */
  translation?: string;
};

const TRANSLATIONS: Record<string, string> = {
  "New International Version": "NIV",
  "English Standard Version": "ESV",
  "New Living Translation": "NLT",
  "New King James Version": "NKJV",
  "King James Version": "KJV",
  "New American Standard Bible": "NASB",
  "Christian Standard Bible": "CSB",
  "Berean Standard Bible": "BSB",
  "Legacy Standard Bible": "LSB",
  "Amplified Bible": "AMP",
  "New Revised Standard Version": "NRSV",
  "Revised Standard Version": "RSV",
  "American Standard Version": "ASV",
  "Good News Translation": "GNT",
  "Contemporary English Version": "CEV",
  "New English Translation": "NET",
  "World English Bible": "WEB",
  "The Message": "MSG",
};
const ABBREVIATIONS =
  "NIVUK|NIV|ESVUK|ESV|NLT|NKJV|KJV|AKJV|NASB1995|NASB95|NASB|NRSVUE|NRSV|RSV|ASV|CSB|HCSB|BSB|LSB|AMPC|AMP|GNT|GNB|CEV|NCV|NET|WEB|MSG|TPT|TLB|NIRV|YLT";

const TRANSLATION = `(?:${Object.keys(TRANSLATIONS).join("|")}|(?:${ABBREVIATIONS})\\b)`;
const LABEL = `[(\\[]?(${TRANSLATION})(?:\\s*\\(\\w+\\))?[)\\]]?`;
const BOOK =
  "(?:(?:[1-3]|I{1,3}|First|Second|Third)\\s*)?(?:Song of (?:Songs|Solomon)|[A-Z][a-z]+)\\.?";
const VERSES =
  "\\d{1,3}:\\d{1,3}[a-z]?(?![a-z\\d])(?:\\s?[-–—]\\s?\\d{1,3}(?::\\d{1,3})?(?!\\d))?(?:,\\s?\\d{1,3}(?:[-–]\\d{1,3})?(?!\\d))*";
/** e.g. "John 3:16", "(1 John 4:8, ESV)" or "— John 3:16-17 (NIV)" */
const CITATION = `[-–—~(\\[]*\\s*\\b(${BOOK}\\s+${VERSES})[)\\]]?(?:[\\s,|]*${LABEL})?[)\\]]*`;

const CITATION_AT_START = new RegExp(`^${CITATION}\\s*[-–—:.]?\\s*`);
const CITATION_AT_END = new RegExp(`(?<=^|[\\s”"’'.])${CITATION}\\.?$`);
const bookNames = [...books.map(({ name }) => name), "Psalms", "Song of Songs"].join("|");
const CHAPTER_LINE = new RegExp(`^((?:${bookNames}) \\d{1,3})(?:[\\s,]*${LABEL})?$`);
const TRANSLATION_LINE = new RegExp(`^${LABEL}$`);

const SECTION_AFTER_VERSE = /^(footnotes?|cross[- ]references?|read full chapter):?$/i;
const COPYRIGHT = /©|®|\bcopyright\b|all rights reserved|used by permission/i;
const URL = /(?:https?:\/\/|www\.)\S+/gi;

/** Footnotes "[a]", cross-references "(A)" and marks such as "*". Longer
 * bracketed words, such as the Amplified Bible's "[is]", are part of the text. */
const NOTES =
  /\[\s*(?:[a-zA-Z]|a(?![mnst]\s*\])[a-z])\s*\]|\((?:[a-z]|[A-Z]{1,2})\)|[*†‡§¶#⁰¹²³⁴-⁹ᵃ-ᶻ]+/g;

/** Takes out part of the text, leaving a space if two words would run together. */
function cut(text: string, start: number, end: number): string {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const endsWord = /(?:[\p{L}\d.,;:!?”’)\]]|\S["'])$/u.test(before);
  const startsWord = /^["'“‘(\[]*[\p{L}\d]/u.test(after) && !/^['’]\p{L}{1,2}\b/u.test(after);
  return before + (endsWord && startsWord ? " " : "") + after;
}

function cutAll(text: string, pattern: RegExp): string {
  // Last to first, so that earlier positions stay right.
  for (const match of [...text.matchAll(pattern)].reverse()) {
    text = cut(text, match.index, match.index + match[0].length);
  }
  return text;
}

/** A heading such as "Jesus Teaches Nicodemus": alone, in title case, before a numbered verse. */
function isHeading(lines: string[], i: number): boolean {
  if (i > 0 && lines[i - 1] !== "") return false;
  const next = lines.slice(i + 1).find((line) => line !== "");
  if (!next || !/^[\[(]?\d/.test(next)) return false;
  const words = lines[i].split(" ");
  return (
    words.length >= 2 &&
    words.length <= 12 &&
    !/[\d.,;:!?”"]/.test(lines[i]) &&
    /^\p{Lu}/u.test(lines[i]) &&
    words.every((word) => word.length < 5 || /^\P{L}*\p{Lu}/u.test(word))
  );
}

const LONGEST_CHAPTER = Math.max(...books.flatMap(({ verses }) => verses));

/** A number, "3:16" or "16-18", but not part of "5,000", "1st" or "1000". */
const NUMBER =
  /(?<!\d|\d:|\d,(?=\d{3}))(?:(\d{1,3}):)?(\d{1,3})(?:[-–](\d{1,3}))?(?!\d|[,.:]\d|%|(?:st|nd|rd|th)\b)/g;

/**
 * Removes verse numbers but keeps numbers that belong to the verse, such as
 * "the 12 disciples". Verse numbers are told apart by how they're written
 * ("16For", "[16]") or by counting up from the last one.
 */
function removeVerseNumbers(text: string, chapter?: number, firstVerse?: number): string {
  const found = [...text.matchAll(NUMBER)].map((match) => {
    let start = match.index;
    let end = start + match[0].length;
    const bracketed = /[\[({]$/.test(text.slice(0, start)) && /^[\])}]/.test(text.slice(end));
    if (bracketed) {
      start--;
      end++;
    }
    const before = text.slice(0, start);
    const lineStart = /(?:^|\n)[\s"“‘']*$/.test(before);
    if (lineStart) end += text.slice(end).match(/^[.)](?=\s)/)?.[0].length ?? 0;
    const after = text.slice(end);
    const verse = Number(match[2]);
    const joinedToNext = /^["“‘']?\p{L}/u.test(after);
    const joinedToLast = /[\p{L}.,;!?”’]$/u.test(before);
    return {
      start,
      end,
      verse,
      lastVerse: Number(match[3] ?? match[2]),
      joinedToNext,
      joinedToLast,
      marked: bracketed || match[1] !== undefined || joinedToNext || joinedToLast,
      first: !/[\p{L}\d]/u.test(before) && /\p{L}/u.test(after),
      /** How much this looks like the start of a verse, going by what's before it. */
      pause: lineStart
        ? 3
        : /[.!?]["”’')\]]*\s*$/.test(before)
          ? 2
          : /[,;:”’)\]]\s*$/.test(before)
            ? 1
            : 0,
      beforeCapital: /^\s*["“‘']*\p{Lu}/u.test(after),
    };
  });

  let last = firstVerse;
  let chapterStart = false;
  const verseNumbers = found.filter((number, i) => {
    const { verse, pause, beforeCapital } = number;
    const isNext = last !== undefined && verse === last + 1;
    let remove = number.marked;
    if (remove || verse > LONGEST_CHAPTER) {
      // Already certain.
    } else if (number.first) {
      // With a known reference, "30 milk camels" can't be verse 30 of Genesis 32:15.
      remove = firstVerse === undefined || verse === firstVerse || verse === chapter;
    } else if (last === undefined) {
      remove = pause > 1 && beforeCapital;
    } else if (isNext) {
      // In "19 … their sons, 20 men. 20 They", the second 20 is the verse number.
      const later = found.slice(i + 1);
      const following = later.findIndex((n) => n.verse === verse + 1);
      const rivals = following === -1 ? later : later.slice(0, following);
      remove = !rivals.some((n) => n.verse === verse && n.pause > pause);
    } else {
      // Copied chapters often show the chapter number in place of verse 1, and
      // many translations leave out a verse here and there, e.g. Acts 8:37.
      const afterChapterNumber = chapterStart && verse === 2 && pause > 0;
      const afterOmittedVerse = verse === last + 2 && pause > 1 && beforeCapital;
      remove = afterChapterNumber || afterOmittedVerse;
    }
    // A number stuck to the end of a word may be a footnote, so don't count from it.
    const isNote = number.joinedToLast && !number.joinedToNext && !isNext;
    if (remove && !isNote) {
      chapterStart = number.first;
      last = number.lastVerse;
    }
    return remove;
  });

  for (const { start, end } of verseNumbers.reverse()) text = cut(text, start, end);
  return text;
}

const toNumber = (digits?: string) => (digits ? Number(digits) : undefined);

/** Tidies a reference, and joins one per verse ("John 3:16", "John 3:17") into a range. */
function joinReferences(references: string[]): string | undefined {
  const [first, ...rest] = references.map((reference) =>
    reference.replace(/\s?[–—-]\s?/g, "-").replace(/\s+/g, " "),
  );
  const last = rest.at(-1);
  const start = first?.match(/^(.+:)(\d+)$/);
  const end = last?.match(/^(.+:)(\d+)$/);
  if (start && end && start[1] === end[1] && Number(end[2]) > Number(start[2])) {
    return `${first}-${end[2]}`;
  }
  return first;
}

/**
 * Strips what Bible sites and apps add when a verse is copied: verse numbers,
 * line breaks, footnote marks, headings, references, links and copyright notices.
 * `knownReference` is the reference the user has typed, if any.
 */
export function cleanVerse(pasted: string, knownReference = ""): CleanedVerse {
  const references: string[] = [];
  let translation: string | undefined;
  const note = (reference?: string, label?: string) => {
    if (reference) references.push(reference);
    if (label) translation ??= TRANSLATIONS[label] ?? label;
    return "";
  };

  let lines = pasted
    .replace(/[\u00AD\u200B-\u200F\u2060\uFEFF]/g, "") // Invisible characters
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(URL, "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim());

  const sectionStart = lines.findIndex((line) => SECTION_AFTER_VERSE.test(line));
  if (lines.slice(0, sectionStart).some((line) => line !== "") && sectionStart > 0) {
    lines = lines.slice(0, sectionStart);
  }
  const withoutCopyright = lines.filter((line) => !COPYRIGHT.test(line));
  if (withoutCopyright.some((line) => line !== "")) lines = withoutCopyright;

  lines = lines.map((line) =>
    line
      .replace(CHAPTER_LINE, (_, reference, label) => note(reference, label))
      .replace(TRANSLATION_LINE, (_, label) => note(undefined, label))
      .replace(CITATION_AT_START, (_, reference, label) => note(reference, label)),
  );
  let text = lines
    .filter((_, i) => !isHeading(lines, i))
    .filter((line) => line !== "")
    .join("\n")
    .replace(CITATION_AT_END, (_, reference, label) => note(reference, label));

  const reference = joinReferences(references);
  const [, chapter, firstVerse] = (reference ?? knownReference).match(/(\d+):(\d+)/) ?? [];
  text = cutAll(text, NOTES);
  text = removeVerseNumbers(text, toNumber(chapter), toNumber(firstVerse))
    .replace(/\s+/g, " ")
    .replace(/ (?=[.,;:!?”)\]](?!\.))/g, "")
    .replace(/(?<=[“‘(\[]) /g, "")
    .trim();
  return { text, ...(reference && { reference }), ...(translation && { translation }) };
}
