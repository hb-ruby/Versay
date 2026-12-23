// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { listSaved, removeSaved, restoreSaved, savePassage } from "../src/saved";

const KEY = "saved-passages";
const passage = (reference: string, text = "Some text") => ({
  reference,
  translation: "BSB",
  text,
});
const references = () => listSaved().map((saved) => saved.reference);

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date("2026-12-23T18:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

function saveInOrder(...names: string[]): void {
  for (const name of names) {
    savePassage(passage(name));
    vi.advanceTimersByTime(1000);
  }
}

test("starts empty", () => {
  expect(listSaved()).toEqual([]);
});

test("lists the newest first", () => {
  saveInOrder("A 1:1", "B 1:1", "C 1:1");
  expect(references()).toEqual(["C 1:1", "B 1:1", "A 1:1"]);
});

test("stores the format version, the full text and when it was saved", () => {
  savePassage({ ...passage("Psalm 23:1"), title: "A Psalm of David." });
  expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
    version: 1,
    passages: [
      {
        id: expect.any(String),
        savedAt: "2026-12-23T18:00:00.000Z",
        reference: "Psalm 23:1",
        translation: "BSB",
        text: "Some text",
        title: "A Psalm of David.",
      },
    ],
  });
});

test("doesn't save the same passage twice", () => {
  savePassage(passage("A 1:1"));
  savePassage(passage("A 1:1"));
  expect(references()).toEqual(["A 1:1"]);
});

test("keeps passages that share a reference but not their text", () => {
  savePassage(passage("A 1:1"));
  savePassage(passage("A 1:1", "Other text"));
  expect(references()).toHaveLength(2);
});

test.each(["A 1:1", "B 1:1", "C 1:1"])("removes %s, then puts it back in place", (name) => {
  saveInOrder("A 1:1", "B 1:1", "C 1:1");
  const before = listSaved();
  const removed = before.find((saved) => saved.reference === name)!;
  removeSaved(removed.id);
  expect(references()).not.toContain(name);
  expect(references()).toHaveLength(2);
  restoreSaved(removed);
  expect(listSaved()).toEqual(before);
});

test.each(["not JSON", "null", "[]", '{"version":2,"passages":[]}'])(
  "refuses to read or overwrite unknown data: %s",
  (data) => {
    localStorage.setItem(KEY, data);
    expect(() => listSaved()).toThrow();
    expect(() => savePassage(passage("A 1:1"))).toThrow();
    expect(() => removeSaved("x")).toThrow();
    expect(localStorage.getItem(KEY)).toBe(data);
  },
);
