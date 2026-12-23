import {
  books,
  loadPassage,
  parseReference,
  verseNumbers,
  type Book,
  type Passage,
} from "./bible";
import { cleanVerse } from "./clean";
import { find } from "./dom";
import {
  isSamePassage,
  listSaved,
  removeSaved,
  restoreSaved,
  savePassage,
  type SavedPassage,
} from "./saved";

const START = "John 3:16";

const bookMenu = find<HTMLSelectElement>("book");
const chapterMenu = find<HTMLSelectElement>("chapter");
const fromMenu = find<HTMLSelectElement>("from");
const toMenu = find<HTMLSelectElement>("to");
const reference = find("reference");
const title = find("title");
const text = find("text");
const retryButton = find<HTMLButtonElement>("retry");
const recitation = find<HTMLTextAreaElement>("recitation");
const clearButton = find<HTMLButtonElement>("clear");
const saveButton = find<HTMLButtonElement>("save");
const saveError = find("save-error");
const savedList = find("saved-list");
const savedMessage = find("saved-message");
const undoButton = find<HTMLButtonElement>("undo");
const pasteSection = find<HTMLDetailsElement>("paste");
const pasteForm = find<HTMLFormElement>("paste-form");
const pasteText = find<HTMLTextAreaElement>("paste-text");
const pasteReference = find<HTMLInputElement>("paste-reference");
const pasteTranslation = find<HTMLInputElement>("paste-translation");
const pasteError = find("paste-error");

function selectedBook(): Book {
  return books[bookMenu.selectedIndex];
}

function fillChapters(): void {
  const chapters = selectedBook().verses.map((_, i) => new Option(String(i + 1)));
  chapterMenu.replaceChildren(...chapters);
}

function selectedChapterVerses(): number[] {
  return verseNumbers(selectedBook(), Number(chapterMenu.value));
}

function fillFrom(): void {
  const verses = selectedChapterVerses();
  fromMenu.replaceChildren(...verses.map((verse) => new Option(String(verse))));
}

/** Offers the "from" verse and those after it, starting on a single verse. */
function fillTo(): void {
  const from = Number(fromMenu.value);
  const verses = selectedChapterVerses().filter((verse) => verse >= from);
  toMenu.replaceChildren(...verses.map((verse) => new Option(String(verse))));
}

/** Sets the menus to match a BSB reference. */
function setMenus(reference: string): void {
  const selection = parseReference(reference);
  if (!selection) return;
  bookMenu.value = selection.book.id;
  fillChapters();
  chapterMenu.value = String(selection.chapter);
  fillFrom();
  fromMenu.value = String(selection.from);
  fillTo();
  toMenu.value = String(selection.to);
}

/** Empties the menus, so that picking any BSB verse counts as a change. */
function clearMenus(): void {
  bookMenu.selectedIndex = -1;
  for (const menu of [chapterMenu, fromMenu, toMenu]) menu.replaceChildren();
}

/** The passage on screen, or undefined while one is loading. */
let current: Passage | undefined;
let latestRequest = 0;

function display(passage: Passage): void {
  current = passage;
  reference.textContent = `${passage.reference} (${passage.translation})`;
  title.textContent = passage.title ?? "";
  title.hidden = !passage.title;
  text.textContent = passage.text;
  retryButton.hidden = true;
  showSaved();
}

async function showPassage(): Promise<void> {
  const request = ++latestRequest;
  const book = selectedBook();
  const chapter = Number(chapterMenu.value);
  const from = Number(fromMenu.value);
  const to = Number(toMenu.value);

  current = undefined;
  saveButton.disabled = true;
  saveError.textContent = "";
  reference.textContent = "";
  title.hidden = true;
  text.textContent = "Loading…";
  retryButton.hidden = true;

  try {
    const result = await loadPassage(book, chapter, from, to);
    // Ignore a slow download if another passage has been picked since.
    if (request !== latestRequest) return;
    display(result);
  } catch (error) {
    if (request !== latestRequest) return;
    console.error(error);
    text.textContent = "Couldn't load this passage. Check your connection and try again.";
    retryButton.hidden = false;
  }
}

/** Shows a newly picked passage, with an empty box to recite it into. */
function startPassage(): void {
  recitation.value = "";
  showPassage();
}

/** Shows a saved or pasted passage, which doesn't need downloading. */
function openPassage(passage: Passage): void {
  latestRequest++; // Ignore any download still in progress.
  recitation.value = "";
  saveError.textContent = "";
  if (passage.translation === "BSB") setMenus(passage.reference);
  else clearMenus();
  display(passage);
  reference.focus(); // Also scrolls up to the passage.
}

let removed: SavedPassage | undefined;

function remove(saved: SavedPassage): void {
  try {
    removeSaved(saved.id);
  } catch (error) {
    console.error(error);
    savedMessage.textContent = `Couldn't remove ${saved.reference}.`;
    return;
  }
  removed = saved;
  showSaved();
  savedMessage.textContent = `Removed ${saved.reference}.`;
  undoButton.hidden = false;
  undoButton.focus();
}

function savedItem(saved: SavedPassage): HTMLLIElement {
  const label = `${saved.reference} (${saved.translation})`;

  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.className = "open-saved";
  openButton.textContent = label;
  openButton.addEventListener("click", () => openPassage(saved));

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.textContent = "Remove";
  removeButton.setAttribute("aria-label", `Remove ${label}`);
  removeButton.addEventListener("click", () => remove(saved));

  const item = document.createElement("li");
  item.append(openButton, removeButton);
  return item;
}

/** Brings the list and Save button up to date with what's stored. */
function showSaved(): void {
  let saved: SavedPassage[] = [];
  try {
    saved = listSaved();
    savedMessage.textContent = saved.length === 0 ? "No saved verses yet." : "";
  } catch (error) {
    console.error(error);
    savedMessage.textContent = "Your saved verses couldn't be read. They haven't been changed.";
  }
  undoButton.hidden = true;
  savedList.replaceChildren(...saved.map(savedItem));

  const passage = current;
  const isSaved = passage !== undefined && saved.some((s) => isSamePassage(s, passage));
  saveButton.textContent = isSaved ? "Saved" : "Save";
  saveButton.disabled = isSaved || !passage;
}

saveButton.addEventListener("click", () => {
  if (!current) return;
  try {
    savePassage(current);
    saveError.textContent = "";
    showSaved();
  } catch (error) {
    console.error(error);
    saveError.textContent = "Couldn't save this passage on your device.";
  }
});

undoButton.addEventListener("click", () => {
  if (!removed) return;
  try {
    restoreSaved(removed);
    showSaved();
  } catch (error) {
    console.error(error);
    savedMessage.textContent = `Couldn't put back ${removed.reference}.`;
  }
});

/** Whether the pasted text has been cleaned. It's only done once, so that the
 * user can put back anything that was removed by mistake. */
let cleaned = false;

/** Cleans pasted text, and fills in the reference and translation if it has them. */
function clean(pasted: string): string {
  const verse = cleanVerse(pasted, pasteReference.value);
  if (!pasteReference.value.trim()) pasteReference.value = verse.reference ?? "";
  if (!pasteTranslation.value.trim()) pasteTranslation.value = verse.translation ?? "";
  cleaned = true;
  return verse.text;
}

/** Catches text that arrived without a paste event, e.g. from a keyboard's clipboard. */
function cleanIfNeeded(): void {
  if (!cleaned && pasteText.value.trim()) pasteText.value = clean(pasteText.value);
}

pasteText.addEventListener("paste", (event) => {
  const pasted = event.clipboardData?.getData("text/plain");
  if (!pasted) return;
  event.preventDefault();
  const { selectionStart, selectionEnd, value } = pasteText;
  const text = clean(pasted);
  // Keeps verses pasted one after another from running together.
  const space = text && /\S$/.test(value.slice(0, selectionStart)) ? " " : "";
  pasteText.setRangeText(space + text, selectionStart, selectionEnd, "end");
});

pasteText.addEventListener("input", () => {
  if (!pasteText.value) cleaned = false;
});

pasteText.addEventListener("change", cleanIfNeeded);

pasteForm.addEventListener("submit", (event) => {
  event.preventDefault();
  cleanIfNeeded();
  const [text, reference, translation] = [pasteText, pasteReference, pasteTranslation].map(
    (field) => field.value.replace(/\s+/g, " ").trim(),
  );
  if (!text || !reference || !translation) {
    pasteError.textContent = "Add the verse text, its reference and the translation.";
    return;
  }
  pasteForm.reset();
  pasteError.textContent = "";
  cleaned = false;
  pasteSection.open = false;
  openPassage({ reference, translation, text });
});

// Keeps the list up to date if verses are saved in another tab.
window.addEventListener("storage", showSaved);

bookMenu.addEventListener("change", () => {
  fillChapters();
  fillFrom();
  fillTo();
  startPassage();
});

chapterMenu.addEventListener("change", () => {
  fillFrom();
  fillTo();
  startPassage();
});

fromMenu.addEventListener("change", () => {
  fillTo();
  startPassage();
});

toMenu.addEventListener("change", startPassage);
retryButton.addEventListener("click", showPassage);

// Apart from clearing it, never write to this box: that could interrupt dictation.
clearButton.addEventListener("click", () => {
  recitation.value = "";
  recitation.focus();
});

bookMenu.replaceChildren(...books.map((book) => new Option(book.name, book.id)));
setMenus(START);
showSaved();
startPassage();
