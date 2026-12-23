import type { Passage } from "./bible";

export type SavedPassage = Passage & {
  id: string;
  /** When it was saved, e.g. "2026-12-23T18:00:00.000Z" */
  savedAt: string;
};

const KEY = "saved-passages";
/** Bump this if the stored format changes, and convert older data in `read`. */
const VERSION = 1;

/** Oldest first. Throws, rather than returning nothing, if the data can't be read. */
function read(): SavedPassage[] {
  const json = localStorage.getItem(KEY);
  if (json === null) return [];
  const data = JSON.parse(json);
  if (data?.version !== VERSION || !Array.isArray(data.passages)) {
    throw new Error("Saved passages are in an unknown format");
  }
  return data.passages;
}

function write(passages: SavedPassage[]): void {
  localStorage.setItem(KEY, JSON.stringify({ version: VERSION, passages }));
}

export function isSamePassage(a: Passage, b: Passage): boolean {
  return a.reference === b.reference && a.translation === b.translation && a.text === b.text;
}

/** All saved passages, newest first. */
export function listSaved(): SavedPassage[] {
  return read().reverse();
}

/** Saves a passage, unless it's already saved. */
export function savePassage(passage: Passage): void {
  const passages = read();
  if (passages.some((saved) => isSamePassage(saved, passage))) return;
  const saved = { ...passage, id: crypto.randomUUID(), savedAt: new Date().toISOString() };
  write([...passages, saved]);
}

export function removeSaved(id: string): void {
  write(read().filter((saved) => saved.id !== id));
}

/** Puts back a removed passage in its old place in the list. */
export function restoreSaved(removed: SavedPassage): void {
  const passages = read();
  if (passages.some((saved) => isSamePassage(saved, removed))) return;
  const later = passages.findIndex((saved) => saved.savedAt > removed.savedAt);
  passages.splice(later === -1 ? passages.length : later, 0, removed);
  write(passages);
}
