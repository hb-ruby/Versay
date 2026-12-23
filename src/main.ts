import { books, loadPassage, verseNumbers, type Book } from "./bible";
import { find } from "./dom";

const START = { bookId: "JHN", chapter: 3, from: 16 };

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

let latestRequest = 0;

async function showPassage(): Promise<void> {
  const request = ++latestRequest;
  const book = selectedBook();
  const chapter = Number(chapterMenu.value);
  const from = Number(fromMenu.value);
  const to = Number(toMenu.value);

  reference.textContent = "";
  title.hidden = true;
  text.textContent = "Loading…";
  retryButton.hidden = true;

  try {
    const result = await loadPassage(book, chapter, from, to);
    // Ignore a slow download if another passage has been picked since.
    if (request !== latestRequest) return;
    reference.textContent = `${result.reference} (${result.translation})`;
    title.textContent = result.title ?? "";
    title.hidden = !result.title;
    text.textContent = result.text;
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
bookMenu.value = START.bookId;
fillChapters();
chapterMenu.value = String(START.chapter);
fillFrom();
fromMenu.value = String(START.from);
fillTo();
startPassage();
