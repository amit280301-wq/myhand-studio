import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import config from "../vite.config";

/** The site is public: nothing personal may get into the bundle. */
const ROOT = join(import.meta.dirname, "..");
const MAX_DATA_URL = 200 * 1024;

const filesIn = (folder: string): string[] =>
  existsSync(join(ROOT, folder))
    ? readdirSync(join(ROOT, folder), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
    : [];

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bnew\s+URL\s*\(\s*|\bimport\.meta\.glob(?:<[^>]*>)?\s*\(\s*\[?\s*)(["'`])(.*?)\1/g;
const DATA_URL = /data:[\w.+-]+\/[\w.+-]+[^"'`\s]*/g;

function problems(source: string): string[] {
  const found: string[] = [];
  for (const [, , path = ""] of source.matchAll(SPECIFIER)) {
    if (/(^|\/)samples\//.test(path)) found.push(`imports from samples/: ${path}`);
    if (/profile[^/]*\.json/i.test(path)) found.push(`imports a profile: ${path}`);
  }
  for (const [url] of source.matchAll(DATA_URL)) {
    if (url.length > MAX_DATA_URL) found.push(`data URL of ${url.length} characters`);
  }
  return found;
}

describe("public build", () => {
  it("has no personal files or large embedded data in src/", () => {
    const files = filesIn("src");
    expect(files.length).toBeGreaterThan(50);
    expect(files.flatMap((file) => problems(readFileSync(file, "utf8")).map((problem) => `${file}: ${problem}`))).toEqual([]);
  });

  it("ships no profile or backup files", () => {
    const exported = /"format"\s*:\s*"myhand-(profile|workspace)"/;
    const bad = [...filesIn("src"), ...filesIn("public")].filter(
      (file) => /profile[^/\\]*\.json$|\.myhand\.json$/i.test(file) || exported.test(readFileSync(file, "utf8")),
    );
    expect(bad).toEqual([]);
  });

  it("uses a relative base", () => {
    expect(config.base).toBe("./");
  });

  it.each([
    `import x from "../samples/a.png";`,
    `import "../../samples/a.css";`,
    `import data from "./my-profile.json";`,
    `const p = await import("../Profile-1.json?raw");`,
    `new URL("../samples/a.pdf", import.meta.url)`,
    `import.meta.glob("../samples/*.json")`,
    `const image = "data:image/png;base64,${"A".repeat(MAX_DATA_URL)}";`,
  ])("catches %.60s", (source) => {
    expect(problems(source)).toHaveLength(1);
  });

  it("allows ordinary imports and small data URLs", () => {
    expect(problems(`import { a } from "./profile"; const b = "data:image/png;base64,AAAA";`)).toEqual([]);
  });
});
