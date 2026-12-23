import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { vi } from "vitest";

const publicFolder = join(import.meta.dirname, "../public");

/** Serves the real files in public/ in place of the web server. */
export function serveBsbFiles() {
  const fetchFile = vi.fn(async (url: string) => {
    return new Response(await readFile(join(publicFolder, url), "utf8"));
  });
  vi.stubGlobal("fetch", fetchFile);
  return fetchFile;
}
