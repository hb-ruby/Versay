// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, test, vi } from "vitest";
import { find } from "../src/dom";
import { serveBsbFiles } from "./bsb-files";

const html = readFileSync(join(import.meta.dirname, "../index.html"), "utf8");

let fetchFile: ReturnType<typeof serveBsbFiles>;

beforeEach(async () => {
  fetchFile = serveBsbFiles();
  const page = new DOMParser().parseFromString(html, "text/html");
  document.body.innerHTML = page.body.innerHTML;
  vi.resetModules();
  await import("../src/main");
  await shows("John 3:16 (BSB)");
});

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
