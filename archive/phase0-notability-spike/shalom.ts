import { A4, type Point, type Rgb, type ScenePage, type SceneStroke } from "../../src/core/types";

type XY = readonly [x: number, y: number];

interface SpikeLetter {
  width: number;
  strokes: XY[][];
}

// Control points in letter units: y = 0 is the top of a regular letter and
// y = 1 the baseline (y down). Listed in reading order, so right to left.
const SHALOM: SpikeLetter[] = [
  {
    // shin: three pen strokes, so it also tests several paths in one annotation
    width: 1,
    strokes: [
      [[0.98, 0.02], [0.97, 0.4], [0.82, 0.82], [0.5, 0.99], [0.2, 1]],
      [[0.02, 0.03], [0.06, 0.35], [0.12, 0.7], [0.2, 1]],
      [[0.53, 0.03], [0.5, 0.3], [0.38, 0.55], [0.15, 0.68]],
    ],
  },
  {
    // lamed: rises above the other letters
    width: 0.72,
    strokes: [[[0.06, -0.72], [0.05, -0.35], [0.06, 0.02], [0.4, 0.03], [0.7, 0.06], [0.66, 0.45], [0.46, 0.78], [0.24, 1.02]]],
  },
  { width: 0.26, strokes: [[[0.02, 0.06], [0.2, 0.04], [0.25, 0.3], [0.24, 0.65], [0.23, 1]]] },
  {
    // final mem: a closed loop
    width: 0.82,
    strokes: [[[0.02, 0.03], [0.4, 0.04], [0.74, 0.08], [0.8, 0.4], [0.77, 0.96], [0.45, 1], [0.12, 0.98], [0.1, 0.5], [0.12, 0.06]]],
  },
];

const LETTER_GAP = 0.28;
const INK: Rgb = [0.08, 0.14, 0.45];

/**
 * Two words at normal writing size and one large word, 3 words in total:
 * the pair shows what one erase or lasso grabs, the large one shows line quality.
 */
export function shalomPage(color: Rgb = INK): ScenePage {
  const strokes: SceneStroke[] = [
    ...word({ wordId: 0, right: 520, baseline: 204, size: 14, penWidth: 1.4, color }),
    ...word({ wordId: 1, right: 440, baseline: 204, size: 14, penWidth: 1.4, color }),
    ...word({ wordId: 2, right: 520, baseline: 364, size: 80, penWidth: 5, color }),
  ];
  return { ...A4, strokes };
}

interface WordPlacement {
  wordId: number;
  right: number;
  baseline: number;
  size: number;
  penWidth: number;
  color: Rgb;
}

function word({ wordId, right, baseline, size, penWidth, color }: WordPlacement): SceneStroke[] {
  let cursor = right;
  return SHALOM.flatMap((letter, i) => {
    const left = cursor - letter.width * size;
    cursor = left - LETTER_GAP * size;
    return letter.strokes.map((controls) => ({
      points: penPath(controls.map(([x, y]): XY => [left + x * size, baseline + (y - 1) * size])),
      color,
      width: penWidth,
      wordId,
      glyphId: wordId * SHALOM.length + i,
    }));
  });
}

/** Samples a Catmull-Rom curve, with pressure that is light at the ends and firm mid-stroke. */
function penPath(controls: readonly XY[], samplesPerSegment = 10): Point[] {
  const at = (i: number): XY => controls[Math.max(0, Math.min(controls.length - 1, i))]!;
  const total = (controls.length - 1) * samplesPerSegment;
  return Array.from({ length: total + 1 }, (_, n): Point => {
    const segment = Math.min(Math.floor(n / samplesPerSegment), controls.length - 2);
    const t = n / samplesPerSegment - segment;
    const [a, b, c, d] = [at(segment - 1), at(segment), at(segment + 1), at(segment + 2)];
    const axis = (k: 0 | 1): number =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t ** 2 +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
    return [axis(0), axis(1), 0.1 + 0.85 * Math.sin((Math.PI * n) / total)];
  });
}
