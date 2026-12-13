import { describe, expect, it } from "vitest";
import { addBlankPage, breakBefore, breakOfEmptyPage, removeBreak } from "../src/core/document/pageBreaks";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { locateBlocks, parseBlocks } from "../src/core/layout/blocks";
import { layoutDocument } from "../src/core/layout/layout";
import type { LayoutOptions } from "../src/core/layout/options";
import type { GlyphItem, Scene } from "../src/core/layout/scene";

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const write = (text: string, options: Partial<LayoutOptions> = {}): Scene => layoutDocument(text, profile, options);
const blocksOn = (scene: Scene): string[][] => scene.pages.map((p) => [...new Set(p.items.map(({ id }) => id.split("/")[0]!))]);

describe("page breaks", () => {
  it("are lines of their own and do not add blank lines", () => {
    expect(parseBlocks("א\n\\newpage\nב \\newpage\n\\pagebreak").map(({ kind }) => kind)).toEqual([
      "paragraph", "pagebreak", "paragraph", "pagebreak",
    ]);
    expect(blocksOn(write("אחת\n\\newpage\nשתיים"))).toEqual([["b0"], ["b1"]]);
  });

  it("locates blocks in the text", () => {
    const text = "\nאחת\n\n\\newpage\n  ב. שתיים $$x\n+y$$ שלוש\nארבע";
    const starts = ["אחת", "\n\\new", "\\new", "ב. ", "$$x", "שלוש", "ארבע"].map((part) => text.indexOf(part));
    expect(locateBlocks(text).map(({ at }) => at)).toEqual(starts);
  });

  it("start a page before any block without changing the writing", () => {
    const text = "אחת\n\nשתיים\nשלוש";
    const changed = breakBefore(text, 2);
    expect(changed).toBe("אחת\n\n\\newpage\nשתיים\nשלוש");
    const [before, after] = [write(text), write(changed)];
    expect(blocksOn(after)).toEqual([["b0"], ["b2", "b3"]]);
    const variants = (scene: Scene) => scene.pages.flatMap((p) => p.items as GlyphItem[]).map((g) => [g.id, g.variantId, g.penWidth]);
    expect(variants(after)).toEqual(variants(before));
    expect(breakBefore("אחת $$x$$ שתיים", 1)).toBe("אחת \n\\newpage\n$$x$$ שתיים");
    expect(breakBefore(text, 9)).toBe(text);
  });

  it("add blank pages and delete them again", () => {
    const one = addBlankPage("אחת\n");
    const two = addBlankPage(one);
    const { pages } = write(`${two}\nשתיים`);
    expect(pages).toHaveLength(3);
    expect(pages.map((_, i) => breakOfEmptyPage(pages, i))).toEqual([null, 0, null]);
    expect(write(removeBreak(`${two}\nשתיים`, 0)).pages).toHaveLength(2);
    expect(blocksOn(write(removeBreak(`${two}\nשתיים`, 0)))).toEqual([["b0"], ["b1"]]);
    expect(write(two).pages).toHaveLength(3);
    expect(removeBreak(one, 0)).toBe("אחת\n");
  });

  it("handle an empty first page, but keep the only page", () => {
    const { pages } = write("\\newpage\nאחת");
    expect(breakOfEmptyPage(pages, 0)).toBe(0);
    expect(breakOfEmptyPage(write("").pages, 0)).toBeNull();
  });
});

describe("page numbers", () => {
  it("are written at the bottom of every page and change nothing else", () => {
    const text = "אחת 12\n\\newpage\n\\newpage\nשתיים 3";
    const [off, on] = [write(text), write(text, { pageNumbers: true })];
    on.pages.forEach((page, i) => {
      const number = page.items.filter(({ id }) => id.startsWith("n")) as GlyphItem[];
      expect(number.map(({ char }) => char).join("")).toBe(`${i + 1}`);
      expect(number[0]!.transform[4]).toBeCloseTo(page.width / 2, -1.3);
      expect(number[0]!.transform[5]).toBeGreaterThan(page.height - 48);
      expect(page.items.filter((item) => !number.includes(item as GlyphItem))).toEqual(off.pages[i]!.items);
    });
    expect(breakOfEmptyPage(on.pages, 1)).toBe(0);
  });
});
