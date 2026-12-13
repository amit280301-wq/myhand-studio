import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFPageProxy } from "pdfjs-dist";
import type { XY } from "../core/geometry/spline";
import { joinSegments, type PenSegment } from "../core/handwriting/extract/vector";
import type { Stroke } from "../core/handwriting/types";

type Matrix = readonly number[];

/** Lines lighter than this (0..1) belong to the printed sheet, not to the pen. */
const MAX_LIGHTNESS = 0.68;
const CURVE_STEPS = 6;

/**
 * Pen strokes stored as lines in a PDF page: Ink annotations and stroked paths.
 * Returned in the pixel coordinates of the given viewport transform.
 * Filled shapes and images are not handled here; the raster path covers them. That includes
 * Notability and other iOS (Quartz) exports: they store Apple Pencil ink as filled outlines,
 * never as strokes, so such a page gives no strokes and is read from its picture.
 */
export async function readPdfStrokes(page: PDFPageProxy, viewportTransform: Matrix): Promise<Stroke[]> {
  const ink = await readInkAnnotations(page, viewportTransform);
  // Mode 0 leaves annotations out, so their appearance is not counted twice.
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: 0 });
  return [...ink, ...readStrokedPaths(fnArray, argsArray as unknown[][], viewportTransform)];
}

interface InkAnnotation {
  subtype?: string;
  inkLists?: ArrayLike<number>[];
  borderStyle?: { width?: number };
}

async function readInkAnnotations(page: PDFPageProxy, transform: Matrix): Promise<Stroke[]> {
  const annotations = (await page.getAnnotations()) as InkAnnotation[];
  const segments = annotations
    .filter((a) => a.subtype === "Ink")
    .flatMap((a) =>
      (a.inkLists ?? []).map((list): PenSegment => {
        const flat = Array.from(list);
        const points = Array.from({ length: flat.length >> 1 }, (_, i) => apply(transform, flat[2 * i]!, flat[2 * i + 1]!));
        return { points, width: (a.borderStyle?.width || 1) * scaleOf(transform) };
      }),
    );
  return joinSegments(segments);
}

function readStrokedPaths(fns: readonly number[], args: readonly unknown[][], viewport: Matrix): Stroke[] {
  interface State { matrix: Matrix; width: number; lightness: number }
  let state: State = { matrix: viewport, width: 1, lightness: 0 };
  const stack: State[] = [];
  const segments: PenSegment[] = [];
  const strokePaints = new Set<number>([
    OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke,
  ]);
  fns.forEach((fn, i) => {
    const arg = args[i] ?? [];
    switch (fn) {
      case OPS.save:
        stack.push(state);
        break;
      case OPS.paintFormXObjectBegin:
        stack.push(state);
        if (arg[0]) state = { ...state, matrix: multiply(state.matrix, arg[0] as Matrix) };
        break;
      case OPS.restore:
      case OPS.paintFormXObjectEnd:
        state = stack.pop() ?? state;
        break;
      case OPS.transform:
        state = { ...state, matrix: multiply(state.matrix, arg as number[]) };
        break;
      case OPS.setLineWidth:
        state = { ...state, width: arg[0] as number };
        break;
      case OPS.setStrokeRGBColor:
        state = { ...state, lightness: lightnessOf(String(arg[0])) };
        break;
      case OPS.constructPath: {
        if (!strokePaints.has(arg[0] as number) || state.lightness > MAX_LIGHTNESS) break;
        const data = (arg[1] as (ArrayLike<number> | null)[])[0];
        if (!data) break;
        const { matrix, width } = state;
        for (const points of flattenPath(data)) {
          segments.push({ points: points.map(([x, y]) => apply(matrix, x, y)), width: width * scaleOf(matrix) });
        }
      }
    }
  });
  return joinSegments(segments);
}

/** pdf.js path data: 0 move, 1 line, 2 cubic, 3 quadratic, 4 close, then coordinates. */
function flattenPath(data: ArrayLike<number>): XY[][] {
  const paths: XY[][] = [];
  let path: XY[] = [];
  for (let i = 0; i < data.length; ) {
    const op = data[i++];
    const read = (): XY => [data[i++]!, data[i++]!];
    if (op === 0) {
      path = [read()];
      paths.push(path);
    } else if (op === 1) {
      path.push(read());
    } else if (op === 2 || op === 3) {
      const controls = [path.at(-1) ?? ([0, 0] as const), ...Array.from({ length: op === 2 ? 3 : 2 }, read)];
      for (let k = 1; k <= CURVE_STEPS; k++) path.push(bezier(controls, k / CURVE_STEPS));
    } else if (op === 4) {
      if (path[0]) path.push(path[0]);
    } else {
      break;
    }
  }
  return paths;
}

/** De Casteljau's algorithm. */
function bezier(points: readonly XY[], t: number): XY {
  if (points.length === 1) return points[0]!;
  return bezier(
    points.slice(1).map(([x, y], i): XY => [points[i]![0] * (1 - t) + x * t, points[i]![1] * (1 - t) + y * t]),
    t,
  );
}

const apply = (m: Matrix, x: number, y: number): XY => [
  m[0]! * x + m[2]! * y + m[4]!,
  m[1]! * x + m[3]! * y + m[5]!,
];

const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0]! * b[0]! + a[2]! * b[1]!,
  a[1]! * b[0]! + a[3]! * b[1]!,
  a[0]! * b[2]! + a[2]! * b[3]!,
  a[1]! * b[2]! + a[3]! * b[3]!,
  a[0]! * b[4]! + a[2]! * b[5]! + a[4]!,
  a[1]! * b[4]! + a[3]! * b[5]! + a[5]!,
];

const scaleOf = (m: Matrix): number => Math.sqrt(Math.abs(m[0]! * m[3]! - m[1]! * m[2]!));

function lightnessOf(hex: string): number {
  const value = parseInt(hex.slice(1), 16);
  return (0.299 * (value >> 16) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255)) / 255;
}
