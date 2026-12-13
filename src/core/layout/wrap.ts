/** Half-open range of word indices. */
export interface WordRange {
  start: number;
  end: number;
}

/**
 * Greedy line breaking. `gaps[i]` is the space before word i, unused when the word
 * starts a line. A word wider than the line gets a line of its own. O(n).
 */
export function wrapWords(widths: readonly number[], gaps: readonly number[], maxWidth: number): WordRange[] {
  const lines: WordRange[] = [];
  let start = 0;
  let used = 0;
  widths.forEach((width, i) => {
    if (i > start && used + gaps[i]! + width > maxWidth) {
      lines.push({ start, end: i });
      start = i;
    }
    used = i === start ? width : used + gaps[i]! + width;
  });
  if (widths.length > 0) lines.push({ start, end: widths.length });
  return lines;
}
