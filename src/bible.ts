import index from "./bsb-index.json";

/** One or more verses to practise, from the BSB or pasted in by the user. */
export type Passage = {
  /** e.g. "John 3:16" or "John 1:1-5" */
  reference: string;
  translation: string;
  text: string;
  /** A Psalm's title, e.g. "A Psalm of David." Shown but not recited. */
  title?: string;
};

export type Book = {
  id: string;
  name: string;
  /** Number of verses in each chapter, starting with chapter 1. */
  verses: number[];
  /** Verses the BSB leaves out of its main text, e.g. "5:4". */
  omitted: string[];
};

type BookText = {
  chapters: string[][];
  /** Psalm titles by chapter number. */
  titles: Record<string, string>;
};

export const books: Book[] = index;

/** The verse numbers that can be picked in a chapter. */
export function verseNumbers(book: Book, chapter: number): number[] {
  const count = book.verses[chapter - 1] ?? 0;
  return Array.from({ length: count }, (_, i) => i + 1).filter(
    (verse) => !book.omitted.includes(`${chapter}:${verse}`),
  );
}

const loaded = new Map<string, Promise<BookText>>();

async function fetchBook(book: Book): Promise<BookText> {
  const response = await fetch(`${import.meta.env.BASE_URL}bsb/v1/${book.id}.json`);
  if (!response.ok) throw new Error(`Couldn't load ${book.name} (${response.status})`);
  return response.json();
}

/** Downloads a book's text, or reuses it if it's already in memory. */
export function loadBook(book: Book): Promise<BookText> {
  let text = loaded.get(book.id);
  if (!text) {
    text = fetchBook(book);
    loaded.set(book.id, text);
    // Forget a failed download, so that trying again works.
    text.catch(() => loaded.delete(book.id));
  }
  return text;
}

/** Loads verses `from` to `to` of a chapter, skipping any the BSB omits. */
export async function loadPassage(
  book: Book,
  chapter: number,
  from: number,
  to = from,
): Promise<Passage> {
  const range = from === to ? `${from}` : `${from}-${to}`;
  const reference = `${book.name} ${chapter}:${range}`;
  const { chapters, titles } = await loadBook(book);
  const text = (chapters[chapter - 1] ?? [])
    .slice(from - 1, to)
    .filter((verse) => verse !== "")
    .join(" ");
  if (!text) throw new Error(`${reference} isn't in the BSB`);
  const title = from === 1 ? titles[chapter] : undefined;
  return { reference, translation: "BSB", text, ...(title && { title }) };
}

export type Selection = { book: Book; chapter: number; from: number; to: number };

/** Turns a BSB reference such as "John 1:1-5" back into what was picked. */
export function parseReference(reference: string): Selection | undefined {
  const match = reference.match(/^(.+) (\d+):(\d+)(?:-(\d+))?$/);
  const book = books.find(({ name }) => name === match?.[1]);
  if (!match || !book) return undefined;
  const [chapter, from, to] = [match[2], match[3], match[4] ?? match[3]].map(Number);
  const verses = verseNumbers(book, chapter);
  if (from > to || !verses.includes(from) || !verses.includes(to)) return undefined;
  return { book, chapter, from, to };
}
