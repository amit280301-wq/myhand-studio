import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { DEFAULT_PAGE } from "../src/core/document/document";
import { createScenePdf } from "../src/core/export/scenePdf";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { layoutDocument } from "../src/core/layout/layout";
import { DEFAULT_OPTIONS, type LayoutOptions } from "../src/core/layout/options";
import { measurePage, type PageMeasurement } from "../src/core/style/measure";
import { BUILT_IN_STYLES, applyStyle, type PageStyle } from "../src/core/style/pageStyle";
import { deleteStyle, loadStyles, saveStyle } from "../src/infra/styleStore";
import { renderPdf } from "./helpers/sheets";

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const LONG = "נחשב את ההסתברות של המאורע לפי הנוסחה שלמדנו בהרצאה ".repeat(5);
const TEXT = `${LONG}\nא. ${LONG}\nב. ${LONG}\n${LONG}\n`.repeat(3);

/** Writes a page with known settings and measures its picture. */
async function measured(options: Partial<LayoutOptions>, text = TEXT): Promise<PageMeasurement> {
  return measurePage(await renderPdf(await createScenePdf(layoutDocument(text, profile, options)), 3));
}

describe("measurePage", () => {
  it.each([
    { background: "ruled", linePitch: 25, margins: { top: 62, right: 48, bottom: 48, left: 44 }, sectionIndent: 24 },
    { background: "grid", linePitch: 28, margins: { top: 90, right: 70, bottom: 60, left: 60 }, sectionIndent: 35 },
    { background: "blank", linePitch: 31, margins: { top: 50, right: 30, bottom: 80, left: 90 }, sectionIndent: 45 },
  ] as const)("recovers the settings of a $background page", async (truth) => {
    const { values, guessed, lines } = await measured({ ...truth, ink: [0.1, 0.1, 0.1] });
    expect(guessed).toEqual([]);
    expect(lines.length).toBeGreaterThan(15);
    expect(values.background).toBe(truth.background);
    expect(Math.abs(values.linePitch - truth.linePitch)).toBeLessThan(0.6);
    expect(Math.abs(values.margins.top - truth.margins.top)).toBeLessThan(5);
    expect(Math.abs(values.margins.right - truth.margins.right)).toBeLessThan(5);
    expect(Math.abs(values.sectionIndent - truth.sectionIndent)).toBeLessThan(6);
    // Lines end where a word fits, and pages where a line fits.
    expect(values.margins.left - truth.margins.left).toBeGreaterThan(-4);
    expect(values.margins.left - truth.margins.left).toBeLessThan(25);
    expect(values.margins.bottom - truth.margins.bottom).toBeGreaterThan(-6);
    expect(values.margins.bottom - truth.margins.bottom).toBeLessThan(truth.linePitch + 2);
    // Rendering a full page is slow when all test files run at once.
  }, 20_000);

  it("says which values a nearly empty page cannot show", async () => {
    const short = await measured({ background: "blank" }, "שלום");
    expect(short.guessed).toEqual(["linePitch", "sectionIndent", "bottom"]);
    expect(short.values.linePitch).toBe(DEFAULT_OPTIONS.linePitch);
    const empty = await measured({ background: "ruled" }, "");
    expect(empty.lines).toEqual([]);
    expect(empty.values.linePitch).toBeCloseTo(25, 0);
  });
});

describe("page styles", () => {
  const style: PageStyle = {
    id: "s", name: "שלי", createdAt: "2026-01-01", background: "grid", linePitch: 28, sectionIndent: 30,
    margins: { top: 1, right: 2, bottom: 3, left: 4 },
  };

  it("replace only the learned settings", () => {
    const page = { ...DEFAULT_PAGE, glyphSize: 12 };
    const { margins, background, linePitch, sectionIndent } = style;
    expect(applyStyle(page, style)).toEqual({ ...page, margins, background, linePitch, sectionIndent });
  });

  it("set the writing size and pen only when they have them", () => {
    const measured = BUILT_IN_STYLES.find(({ id }) => id === "built-in/measured-grid")!;
    expect(applyStyle(DEFAULT_PAGE, measured)).toMatchObject({ glyphSize: 14.4, penWidth: 1.4, linePitch: 27.6 });
    expect(applyStyle({ ...DEFAULT_PAGE, penWidth: 2 }, { ...style, glyphSize: 11 })).toMatchObject({ glyphSize: 11, penWidth: 2 });
  });

  it("are stored", async () => {
    await saveStyle(style);
    expect(await loadStyles()).toEqual([style]);
    await deleteStyle("s");
    expect(await loadStyles()).toEqual([]);
  });
});
