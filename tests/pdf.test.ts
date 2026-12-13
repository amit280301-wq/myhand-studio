import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFStream,
  PDFString,
  type PDFPage,
} from "pdf-lib";
import { describe, expect, it } from "vitest";
import { strokeOutline } from "../src/core/geometry/outline";
import { groupStrokes } from "../src/core/pdf/ink";
import { A4 } from "../src/core/types";
import { SPIKE_FILES, buildSpikeFile } from "../spike/files";
import { shalomPage } from "../spike/shalom";

async function open(name: string): Promise<PDFPage> {
  const doc = await PDFDocument.load(await buildSpikeFile(name));
  expect(doc.getPageCount()).toBe(1);
  return doc.getPage(0);
}

function annotations(page: PDFPage): PDFDict[] {
  const annots = page.node.Annots();
  return annots ? annots.asArray().map((ref) => page.doc.context.lookup(ref, PDFDict)) : [];
}

const key = (name: string): PDFName => PDFName.of(name);
const numbers = (array: PDFArray): number[] =>
  array.asArray().map((_, i) => array.lookup(i, PDFNumber).asNumber());
const inkLists = (annot: PDFDict): number[][] => {
  const list = annot.lookup(key("InkList"), PDFArray);
  return list.asArray().map((_, i) => numbers(list.lookup(i, PDFArray)));
};

// 3 words x 4 letters; shin has 3 pen strokes, the other letters 1.
const EXPECTED_ANNOTATIONS: Record<string, number> = {
  A_ink_with_AP: 18,
  B_ink_no_AP: 18,
  C_ink_per_word: 3,
  D_ink_per_glyph: 12,
  E_flat_vector: 0,
  F_background_plus_ink: 18,
  G_ink_outline_AP: 18,
  H_ink_diagnostic: 18,
};

describe.each(Object.keys(SPIKE_FILES))("%s", (name) => {
  it("is one A4 page with the expected number of annotations", async () => {
    const page = await open(name);
    expect(page.getWidth()).toBeCloseTo(A4.width, 2);
    expect(page.getHeight()).toBeCloseTo(A4.height, 2);
    expect(annotations(page)).toHaveLength(EXPECTED_ANNOTATIONS[name]!);
  });

  it("has complete, uniquely named Ink annotations", async () => {
    const page = await open(name);
    const annots = annotations(page);
    for (const annot of annots) {
      expect(annot.lookup(key("Subtype"))).toBe(key("Ink"));
      expect(annot.lookup(key("F"), PDFNumber).asNumber()).toBe(4);
      expect(annot.lookup(key("BS"), PDFDict).lookup(key("W"), PDFNumber).asNumber()).toBeGreaterThan(0);
      expect(numbers(annot.lookup(key("C"), PDFArray))).toHaveLength(3);
      expect(annot.lookup(key("M"), PDFString).decodeDate()).toBeInstanceOf(Date);
      expect(annot.has(key("AP"))).toBe(name !== "B_ink_no_AP");
    }
    const names = annots.map((a) => a.lookup(key("NM"), PDFString).asString());
    expect(new Set(names).size).toBe(annots.length);
  });

  it("keeps every ink point inside its annotation's Rect", async () => {
    const page = await open(name);
    for (const annot of annotations(page)) {
      const [left, bottom, right, top] = numbers(annot.lookup(key("Rect"), PDFArray)) as [number, number, number, number];
      for (const path of inkLists(annot)) {
        expect(path.length % 2).toBe(0);
        path.forEach((value, i) => {
          expect(value).toBeGreaterThan(i % 2 === 0 ? left : bottom);
          expect(value).toBeLessThan(i % 2 === 0 ? right : top);
        });
      }
    }
  });
});

describe("ink annotations", () => {
  it("flip y and keep stroke order", async () => {
    const page = await open("A_ink_with_AP");
    const paths = annotations(page).flatMap(inkLists);
    const { strokes } = shalomPage();
    expect(paths).toHaveLength(strokes.length);
    strokes.forEach((stroke, i) => {
      const [x, y] = stroke.points[0]!;
      expect(paths[i]![0]).toBeCloseTo(x, 2);
      expect(paths[i]![1]).toBeCloseTo(A4.height - y, 2);
      expect(paths[i]).toHaveLength(stroke.points.length * 2);
    });
  });

  it("give the appearance a BBox equal to Rect, so it is not rescaled", async () => {
    const page = await open("G_ink_outline_AP");
    for (const annot of annotations(page)) {
      const form = annot.lookup(key("AP"), PDFDict).lookup(key("N"), PDFStream);
      expect(form.dict.lookup(key("Subtype"))).toBe(key("Form"));
      expect(numbers(form.dict.lookup(key("BBox"), PDFArray))).toEqual(
        numbers(annot.lookup(key("Rect"), PDFArray)),
      );
    }
  });

  it("group strokes without losing any", () => {
    const { strokes } = shalomPage();
    for (const granularity of ["stroke", "glyph", "word"] as const) {
      expect(groupStrokes(strokes, granularity).flat()).toEqual(strokes);
    }
  });
});

describe("strokeOutline", () => {
  it("is wider where pressure is higher", () => {
    const thickness = (pressure: number): number => {
      const points = Array.from({ length: 20 }, (_, i) => [i * 5, 0, pressure] as const);
      const ys = strokeOutline(points, 4).curves.map((c) => c.end[1]);
      return Math.max(...ys) - Math.min(...ys);
    };
    expect(thickness(0.5)).toBeCloseTo(4, 0);
    expect(thickness(0.9)).toBeGreaterThan(thickness(0.2) * 1.3);
  });

  it("handles a dot made of a single point", () => {
    expect(strokeOutline([[10, 10, 0.5]], 2).curves.length).toBeGreaterThan(2);
  });
});
