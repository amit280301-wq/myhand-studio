import { A4, type Box } from "../../types";
import { CHAR_GROUPS, type CharGroup, type CharGroupId } from "../charset";
import type { Guides } from "../normalize";
import { TARGET_VARIANTS } from "../types";

/** Printed in the page code (0..3). Bump when the layout or the charset order changes. */
export const SHEET_LAYOUT_VERSION = 1;

/** One writing box. Page space: points, origin top-left, y down. */
export interface SheetCell {
  char: string;
  /** 0-based attempt number. */
  attempt: number;
  box: Box;
  guides: Guides;
}

export interface SheetLabel {
  char: string;
  box: Box;
}

export interface SheetPage {
  /** Position in `SHEET_PAGES`; printed as the machine-readable page code. */
  index: number;
  group: CharGroup;
  /** 1-based number of this page within its group, and how many the group has. */
  part: number;
  parts: number;
  cells: SheetCell[];
  labels: SheetLabel[];
}

const MARGIN = 40;
const CONTENT_TOP = 74;
const BLOCK_GAP = 14;
const BLOCKS_PER_ROW = 2;
const LABEL_WIDTH = 26;
const ROW_HEIGHT = 52;
const ROWS = 14;
const CELL_HEIGHT = 47;
/** Room for ascenders (lamed) above the baseline, and descenders below. */
const BASELINE_IN_CELL = 31;
const X_HEIGHT = 15;

const BLOCK_WIDTH = (A4.width - 2 * MARGIN - BLOCK_GAP) / BLOCKS_PER_ROW;
const CELL_WIDTH = (BLOCK_WIDTH - LABEL_WIDTH) / TARGET_VARIANTS;
const CHARS_PER_PAGE = ROWS * BLOCKS_PER_ROW;

/**
 * Every calibration page. The catalogue is fixed, so a page is recognised from its
 * index alone, whichever selection of pages was printed.
 */
export const SHEET_PAGES: readonly SheetPage[] = CHAR_GROUPS.flatMap((group) => {
  const parts = Math.ceil(group.chars.length / CHARS_PER_PAGE);
  return Array.from({ length: parts }, (_, i) => ({ group, part: i + 1, parts }));
}).map(({ group, part, parts }, index) => {
  const chars = group.chars.slice((part - 1) * CHARS_PER_PAGE, part * CHARS_PER_PAGE);
  return { index, group, part, parts, ...layoutChars(chars) };
});

export const pagesForGroups = (groups: readonly CharGroupId[]): SheetPage[] =>
  SHEET_PAGES.filter((page) => groups.includes(page.group.id));

/** Right to left: the first character is at the top right, its label right of its cells. */
function layoutChars(chars: readonly string[]): Pick<SheetPage, "cells" | "labels"> {
  const cells: SheetCell[] = [];
  const labels: SheetLabel[] = [];
  chars.forEach((char, i) => {
    const right = A4.width - MARGIN - (i % BLOCKS_PER_ROW) * (BLOCK_WIDTH + BLOCK_GAP);
    const minY = CONTENT_TOP + Math.floor(i / BLOCKS_PER_ROW) * ROW_HEIGHT;
    const maxY = minY + CELL_HEIGHT;
    labels.push({ char, box: { minX: right - LABEL_WIDTH, minY, maxX: right, maxY } });
    for (let attempt = 0; attempt < TARGET_VARIANTS; attempt++) {
      const maxX = right - LABEL_WIDTH - attempt * CELL_WIDTH;
      cells.push({
        char,
        attempt,
        box: { minX: maxX - CELL_WIDTH, minY, maxX, maxY },
        guides: { baselineY: minY + BASELINE_IN_CELL, xHeight: X_HEIGHT },
      });
    }
  });
  return { cells, labels };
}

// --- Machine-readable marks -------------------------------------------------

export const MARK_SIZE = 12;
const MARK_INSET = 26;

/** Centres of the corner squares: top-left, top-right, bottom-right, bottom-left. */
export const MARK_CENTERS = [
  [MARK_INSET, MARK_INSET],
  [A4.width - MARK_INSET, MARK_INSET],
  [A4.width - MARK_INSET, A4.height - MARK_INSET],
  [MARK_INSET, A4.height - MARK_INSET],
] as const;

const CODE_SYNC = [1, 0, 1, 1];
const CODE_BIT_WIDTH = 7;
const CODE_BITS = 16;
const CODE_X = 60;

/** Boxes of the page-code bits, in order. A 1 is printed black, a 0 left blank. */
export const CODE_BOXES: readonly Box[] = Array.from({ length: CODE_BITS }, (_, i) => ({
  minX: CODE_X + i * CODE_BIT_WIDTH,
  minY: MARK_INSET - 4,
  maxX: CODE_X + (i + 1) * CODE_BIT_WIDTH,
  maxY: MARK_INSET + 4,
}));

/** sync (4) + layout version (2) + page index (6) + checksum (4). */
export function encodePageCode(pageIndex: number, version = SHEET_LAYOUT_VERSION): number[] {
  const value = (version << 6) | pageIndex;
  return [...CODE_SYNC, ...toBits(value, 8), ...toBits(checksum(value), 4)];
}

export type PageCode = { version: number; pageIndex: number };

/** Null when the bits are not a page code. */
export function decodePageCode(bits: readonly number[]): PageCode | null {
  if (bits.length !== CODE_BITS || CODE_SYNC.some((bit, i) => bits[i] !== bit)) return null;
  const value = fromBits(bits.slice(4, 12));
  if (fromBits(bits.slice(12)) !== checksum(value)) return null;
  return { version: value >> 6, pageIndex: value & 63 };
}

const checksum = (value: number): number => (value * 7 + (value >> 4) * 3 + 5) & 15;
const toBits = (value: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => (value >> (count - 1 - i)) & 1);
const fromBits = (bits: readonly number[]): number => bits.reduce((value, bit) => value * 2 + bit, 0);
