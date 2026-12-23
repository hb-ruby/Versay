// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, test, vi } from "vitest";
import { find } from "../src/dom";
import { serveBsbFiles } from "./bsb-files";

const html = readFileSync(join(import.meta.dirname, "../index.html"), "utf8");

let fetchFile: ReturnType<typeof serveBsbFiles>;

beforeEach(async () => {
  localStorage.clear();
  fetchFile = serveBsbFiles();
  await openApp();
});

async function openApp(): Promise<void> {
  const page = new DOMParser().parseFromString(html, "text/html");
  document.body.innerHTML = page.body.innerHTML;
  vi.resetModules();
  await import("../src/main");
  await shows("John 3:16 (BSB)");
}

const menu = (id: string) => find<HTMLSelectElement>(id);
const options = (id: string) => [...menu(id).options].map((option) => option.value);
const recitation = () => find<HTMLTextAreaElement>("recitation");

function pick(id: string, value: string): void {
  menu(id).value = value;
  menu(id).dispatchEvent(new Event("change"));
}

async function shows(reference: string): Promise<void> {
  await vi.waitFor(() => expect(find("reference").textContent).toBe(reference));
}

test("picks a range of verses", async () => {
  pick("chapter", "1");
  pick("to", "5");
  await shows("John 1:1-5 (BSB)");
  expect(find("text").textContent).toMatch(/^In the beginning was the Word.*overcome it\.$/);
});

test("only offers end verses from the start verse onwards", () => {
  pick("from", "34");
  expect(options("to")).toEqual(["34", "35", "36"]);
});

test("changing the start verse goes back to a single verse", async () => {
  pick("to", "18");
  await shows("John 3:16-18 (BSB)");
  pick("from", "17");
  await shows("John 3:17 (BSB)");
});

test("changing the book resets the chapter and verses", async () => {
  pick("book", "PSA");
  await shows("Psalm 1:1 (BSB)");
  expect(options("chapter")).toHaveLength(150);
});

test("shows a Psalm's title only when it has one", async () => {
  pick("book", "PSA");
  pick("chapter", "23");
  await shows("Psalm 23:1 (BSB)");
  expect(find("title").hidden).toBe(false);
  expect(find("title").textContent).toBe("A Psalm of David.");
  pick("from", "2");
  await shows("Psalm 23:2 (BSB)");
  expect(find("title").hidden).toBe(true);
});

test("offers to try again when a download fails", async () => {
  vi.spyOn(console, "error").mockImplementationOnce(() => {});
  fetchFile.mockRejectedValueOnce(new Error("offline"));
  pick("book", "ROM");
  await vi.waitFor(() => expect(find("retry").hidden).toBe(false));
  find("retry").click();
  await shows("Romans 1:1 (BSB)");
  expect(find("retry").hidden).toBe(true);
});

test("a slow download doesn't replace a newer choice", async () => {
  let finishGenesis = (_: Response) => {};
  fetchFile.mockReturnValueOnce(new Promise((resolve) => (finishGenesis = resolve)));
  pick("book", "GEN");
  pick("book", "EXO");
  await shows("Exodus 1:1 (BSB)");
  finishGenesis(new Response(JSON.stringify({ chapters: [["Too late"]], titles: {} })));
  await new Promise((resolve) => setTimeout(resolve, 20));
  await shows("Exodus 1:1 (BSB)");
});

test("clears the recitation with the button or when the passage changes", () => {
  recitation().value = "For God so loved";
  find("clear").click();
  expect(recitation().value).toBe("");

  recitation().value = "For God so loved";
  pick("to", "17");
  expect(recitation().value).toBe("");
});

const saveButton = () => find<HTMLButtonElement>("save");
const savedButtons = () => [...find("saved-list").querySelectorAll("button")];
const savedNames = () =>
  [...find("saved-list").querySelectorAll(".open-saved")].map((button) => button.textContent);

test("saves a passage once, and still has it after reopening the app", async () => {
  expect(savedNames()).toEqual([]);
  saveButton().click();
  expect(savedNames()).toEqual(["John 3:16 (BSB)"]);
  expect(saveButton().textContent).toBe("Saved");
  expect(saveButton().disabled).toBe(true);

  await openApp();
  expect(savedNames()).toEqual(["John 3:16 (BSB)"]);
  expect(saveButton().disabled).toBe(true);
});

test("opens a saved passage, ready to practise", async () => {
  pick("chapter", "1");
  pick("to", "5");
  await shows("John 1:1-5 (BSB)");
  saveButton().click();
  pick("book", "PSA");
  await shows("Psalm 1:1 (BSB)");
  expect(saveButton().textContent).toBe("Save");
  recitation().value = "Blessed is the man";

  savedButtons()[0].click();
  await shows("John 1:1-5 (BSB)");
  expect(find("text").textContent).toMatch(/^In the beginning/);
  expect(recitation().value).toBe("");
  expect(["book", "chapter", "from", "to"].map((id) => menu(id).value)).toEqual([
    "JHN", "1", "1", "5",
  ]);
});

test("a download in progress doesn't replace an opened saved passage", async () => {
  saveButton().click();
  let finishGenesis = (_: Response) => {};
  fetchFile.mockReturnValueOnce(new Promise((resolve) => (finishGenesis = resolve)));
  pick("book", "GEN");
  expect(saveButton().disabled).toBe(true);
  savedButtons()[0].click();
  finishGenesis(new Response(JSON.stringify({ chapters: [["Too late"]], titles: {} })));
  await new Promise((resolve) => setTimeout(resolve, 20));
  await shows("John 3:16 (BSB)");
});

test("removes a saved passage, and can undo it", () => {
  saveButton().click();
  savedButtons()[1].click();
  expect(savedNames()).toEqual([]);
  expect(saveButton().disabled).toBe(false);
  expect(find("saved-message").textContent).toBe("Removed John 3:16.");

  find("undo").click();
  expect(savedNames()).toEqual(["John 3:16 (BSB)"]);
  expect(find("undo").hidden).toBe(true);
});

test("says so when a passage can't be saved", () => {
  vi.spyOn(console, "error").mockImplementationOnce(() => {});
  const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new Error("Storage is full");
  });
  saveButton().click();
  setItem.mockRestore();
  expect(find("save-error").textContent).toMatch(/^Couldn't save/);
  expect(saveButton().textContent).toBe("Save");
});

test("says so when saved passages can't be read, and leaves them alone", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  localStorage.setItem("saved-passages", "not JSON");
  await openApp();
  expect(find("saved-message").textContent).toMatch(/couldn't be read/);
  saveButton().click();
  expect(find("save-error").textContent).toMatch(/^Couldn't save/);
  expect(localStorage.getItem("saved-passages")).toBe("not JSON");
  log.mockRestore();
});
