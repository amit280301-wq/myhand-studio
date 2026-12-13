import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { OPS, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { createDocument, layoutStudioDocument, type StudioDocument } from "../src/core/document/document";
import { breakOfEmptyPage, withBlankPage, withBreakBefore, withoutBreak } from "../src/core/document/pageBreaks";
import { addQuestion, createQuestion, moveQuestion, screenshot, removeQuestion, updateQuestion, type Question } from "../src/core/document/questions";
import { itemBox } from "../src/core/geometry/sceneBox";
import { createScenePdf } from "../src/core/export/scenePdf";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { isWithin, questionOf } from "../src/core/layout/itemId";
import { layoutDocument } from "../src/core/layout/layout";
import { DEFAULT_OPTIONS, type LayoutOptions } from "../src/core/layout/options";
import type { ImageAsset, ImageItem, Scene } from "../src/core/layout/scene";
import { hitTest, selectionBox, selectionText } from "../src/core/layout/selection";
import { renderPdf } from "./helpers/sheets";
const questionImage = (source: Parameters<typeof screenshot>[0]) => ({ ...screenshot(source), id: "i1" });

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const { margins, linePitch, page: PAGE } = DEFAULT_OPTIONS;
const asset = (width: number, height: number): ImageAsset => ({ mime: "image/png", data: new Uint8Array([1]), width, height });
const asked = (id: string, answer: string, change: Partial<Question> = {}): Question =>
  ({ ...createQuestion(id, answer), images: [questionImage(asset(400, 200))], ...change });
const write = (questions: Question[], options: Partial<LayoutOptions> = {}): Scene => layoutDocument(questions, profile, options);
const pictures = (scene: Scene): (ImageItem & { page: number })[] =>
  scene.pages.flatMap(({ items }, page) => items.flatMap((item) => (item.kind === "image" ? [{ ...item, page }] : [])));
const pagesOf = (scene: Scene, id: string): number[] =>
  scene.pages.flatMap(({ items }, page) => (items.some((item) => isWithin(item.id, id)) ? [page] : []));
const lines = (n: number): string => Array.from({ length: n }, () => "שורה").join("\n");
const edit = { dx: 5 };

describe("the list of questions", () => {
  const ids = ({ questions }: StudioDocument): string[] => questions.map(({ id }) => id);
  const three = addQuestion(addQuestion(createDocument("אחת")));

  it("grows, and is reordered without changing ids or edits", () => {
    expect(ids(three)).toEqual(["q1", "q2", "q3"]);
    expect(three.questions[2]).toMatchObject({ images: [], widthFrac: 0.65, align: "center", gapLines: 1.2, startOnNewPage: false, answer: "" });
    const edited = { ...three, edits: { "q3/b0": edit } };
    const moved = moveQuestion(edited, "q3", -1);
    expect(ids(moved)).toEqual(["q1", "q3", "q2"]);
    expect(moved.edits).toEqual(edited.edits);
    expect(ids(moveQuestion(moved, "q1", 1))).toEqual(["q3", "q1", "q2"]);
    expect(moveQuestion(three, "q1", -1)).toBe(three);
    expect(moveQuestion(three, "q3", 1)).toBe(three);
  });

  it("loses a question with its edits, but never the last one", () => {
    const edited = { ...three, edits: { "q2/b0": edit, "q2/i1": edit, "q3/b0": edit } };
    const without = removeQuestion(edited, "q2");
    expect(ids(without)).toEqual(["q1", "q3"]);
    expect(without.edits).toEqual({ "q3/b0": edit });
    expect(ids(addQuestion(without))).toEqual(["q1", "q3", "q4"]);
    expect(removeQuestion(createDocument("אחת"), "q1").questions).toEqual([createQuestion("q1")]);
  });

  it("changes one question only", () => {
    const changed = updateQuestion(three, "q2", { answer: "שתיים", startOnNewPage: true });
    expect(changed.questions.map(({ answer }) => answer)).toEqual(["אחת", "שתיים", ""]);
    expect(changed.questions[1]!.startOnNewPage).toBe(true);
    expect(updateQuestion(three, "q9", { answer: "x" })).toBe(three);
  });
});

describe("questions on the page", () => {
  it("follow each other: picture, answer, picture, answer", () => {
    const scene = write([asked("q1", "אחת\nשתיים"), asked("q2", "שלוש")]);
    expect(scene.pages).toHaveLength(1);
    const boxes = ["q1/i1", "q1/b0", "q1/b1", "q2/i1", "q2/b0"].map((id) => selectionBox(scene.pages[0]!, id)!);
    boxes.slice(1).forEach((box, i) => expect(box.minY).toBeGreaterThan(boxes[i]!.maxY - 2));
    // Centred, at the default width, about a line and a half away from the writing.
    for (const i of [0, 3]) {
      const { minX, maxX, maxY } = boxes[i]!;
      expect(maxX - minX).toBeCloseTo(0.65 * PAGE.width);
      expect((minX + maxX) / 2).toBeCloseTo((margins.left + PAGE.width - margins.right) / 2);
      expect((boxes[i + 1]!.minY - maxY) / linePitch).toBeGreaterThan(0.4);
      expect((boxes[i + 1]!.minY - maxY) / linePitch).toBeLessThan(2);
    }
    expect((boxes[3]!.minY - boxes[2]!.maxY) / linePitch).toBeGreaterThan(0.7);
    expect((boxes[3]!.minY - boxes[2]!.maxY) / linePitch).toBeLessThan(1.5);
    expect(Object.keys(scene.images)).toEqual(["q1/i1", "q2/i1"]);
  });

  it("go to the next page when the picture does not fit, with the first line of the answer", () => {
    const heights = Array.from({ length: 27 }, (_, n) => write([createQuestion("q1", lines(n + 1)), asked("q2", "תשובה")]));
    const moved = heights.map((scene) => pictures(scene)[0]!.page);
    expect(new Set(moved)).toEqual(new Set([0, 1]));
    for (const scene of heights) {
      const [{ page, box }] = pictures(scene) as [ImageItem & { page: number }];
      expect(box.maxY).toBeLessThanOrEqual(PAGE.height - margins.bottom + 0.01);
      expect(pagesOf(scene, "q2/b0")).toEqual([page]);
      if (page === 1) expect(box.minY).toBeCloseTo(margins.top - linePitch);
    }
  });

  it("keep a tall formula at the start of the answer with its picture", () => {
    const tall = "$$\\begin{pmatrix} 1 \\\\ 2 \\\\ 3 \\\\ 4 \\\\ 5 \\end{pmatrix}$$";
    for (let n = 4; n < 24; n++) {
      const scene = write([createQuestion("q1", lines(n)), asked("q2", tall)]);
      expect(pagesOf(scene, "q2/b0")).toEqual([pictures(scene)[0]!.page]);
    }
  });

  it("start on a new page when asked to, but never leave an empty one", () => {
    const scene = write([asked("q1", "אחת", { startOnNewPage: true }), asked("q2", "שתיים", { startOnNewPage: true })]);
    expect(scene.pages).toHaveLength(2);
    expect(pictures(scene).map(({ page }) => page)).toEqual([0, 1]);
    expect(write([createQuestion("q1", `אחת\n\\newpage`), asked("q2", "שתיים", { startOnNewPage: true })]).pages).toHaveLength(2);
  });

  it("need no picture, and may have no answer yet", () => {
    const scene = write([asked("q1", ""), createQuestion("q2", "שתיים"), createQuestion("q3", "שלוש")]);
    const [first, second, third] = ["q1/i1", "q2/b0", "q3/b0"].map((id) => selectionBox(scene.pages[0]!, id)!);
    expect(second!.minY).toBeGreaterThan(first!.maxY);
    expect((third!.minY - second!.minY) / linePitch).toBeGreaterThan(1.5);
    expect(write([createQuestion("q1")]).pages.map(({ items }) => items)).toEqual([[]]);
  });

  it("can be aligned to a margin", () => {
    const box = (align: Question["align"]) => pictures(write([asked("q1", "", { align })]))[0]!.box;
    expect(box("left").minX).toBeCloseTo(margins.left);
    expect(box("right").maxX).toBeCloseTo(PAGE.width - margins.right);
  });

  it("are selected, moved and resized one by one", () => {
    const questions = [asked("q1", "אחת"), asked("q2", "שתיים")];
    const before = write(questions);
    const after = write(questions, { edits: { "q2/i1": { dx: 30, dy: 20, scale: 0.5 } } });
    const [a, b] = [pictures(before), pictures(after)];
    expect(b[0]).toEqual(a[0]);
    expect(b[1]!.box.minY).toBeCloseTo(a[1]!.box.minY + 20);
    expect(b[1]!.box.maxX - b[1]!.box.minX).toBeCloseTo((a[1]!.box.maxX - a[1]!.box.minX) / 2);
    const { minX, maxX, minY, maxY } = b[1]!.box;
    expect(hitTest(after.pages[0]!, (minX + maxX) / 2, (minY + maxY) / 2)).toBe("q2/i1");
    expect(selectionText(after, "q2/b0")).toBe("שתיים");
    // Moved all the way up, the picture may cover writing, but its answer does not.
    const up = write(questions, { edits: { "q2/i1": { dy: -2000 } } });
    expect(selectionBox(up.pages[0]!, "q2/b0")!.minY).toBeGreaterThan(selectionBox(up.pages[0]!, "q1/b0")!.maxY);
  });

  it("have ids that are unique in the whole document", () => {
    const all = write([asked("q1", "א. אחת $x^2$"), asked("q2", "א. אחת $x^2$")], { labelMark: "circle" }).pages.flatMap(({ items }) => items);
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    expect(new Set(all.map(({ id }) => questionOf(id)))).toEqual(new Set(["q1", "q2"]));
  });
});

describe("page breaks in several answers", () => {
  const document: StudioDocument = { ...createDocument(), questions: [asked("q1", "אחת\n\\newpage\nשתיים"), asked("q2", "שלוש\nארבע")] };
  const layout = (d: StudioDocument): Scene => layoutStudioDocument(d, profile);

  it("are put before what is selected", () => {
    expect(withBreakBefore(document, "q2/b1/w0").questions.map(({ answer }) => answer)).toEqual(["אחת\n\\newpage\nשתיים", "שלוש\n\\newpage\nארבע"]);
    expect(withBreakBefore(document, "q2/i1").questions[1]!.startOnNewPage).toBe(true);
  });

  it("are counted through the document when an empty page is deleted", () => {
    const longer = withBlankPage(document);
    const { pages } = layout(longer);
    expect(pages).toHaveLength(3);
    const found = breakOfEmptyPage(pages, 2)!;
    expect(found).toBe(1);
    const shorter = withoutBreak(longer, found);
    expect(layout(shorter).pages).toHaveLength(2);
    expect(shorter.questions[0]).toEqual(document.questions[0]);
  });
});

describe("export", () => {
  /** A picture in one colour; alpha 0 is transparent. */
  const coloured = (fill: string): ImageAsset => {
    const canvas = createCanvas(40, 20);
    const context = canvas.getContext("2d");
    context.fillStyle = fill;
    context.fillRect(0, 0, 40, 20);
    return { mime: "image/png", data: new Uint8Array(canvas.toBuffer("image/png")), width: 40, height: 20 };
  };

  it("draws the pictures of all questions, on white", async () => {
    const scene = write(
      [asked("q1", "אחת", { images: [questionImage(coloured("#f00"))] }), asked("q2", "שתיים", { images: [questionImage(coloured("rgba(0,0,0,0)"))] })],
      { background: "grid" },
    );
    const bytes = await createScenePdf(scene);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    const { fnArray } = await (await (await task.promise).getPage(1)).getOperatorList();
    expect(fnArray.filter((fn) => fn === OPS.paintImageXObject)).toHaveLength(2);
    await task.destroy();

    const { data, width } = await renderPdf(bytes, 1);
    const colours = ({ minX, minY, maxX, maxY }: ReturnType<typeof itemBox>): Set<string> => {
      const found = new Set<string>();
      for (let y = Math.ceil(minY) + 1; y < maxY - 2; y++) {
        for (let x = Math.ceil(minX) + 1; x < maxX - 2; x++) found.add([0, 1, 2].map((c) => data[(y * width + x) * 4 + c]).join());
      }
      return found;
    };
    const [first, second] = pictures(scene);
    expect(colours(first!.box)).toEqual(new Set(["255,0,0"]));
    expect(colours(second!.box)).toEqual(new Set(["255,255,255"]));
  });
});
