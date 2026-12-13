import { CHAR_GROUPS, canonicalChar, type CharGroup } from "./charset";
import { TARGET_VARIANTS, type HandwritingProfile } from "./types";

/** "demo": only generated variants, so it can be written but not in the user's hand. */
export type CharStatus = "missing" | "demo" | "partial" | "complete";

export interface GroupCoverage {
  group: CharGroup;
  counts: Record<CharStatus, number>;
  missing: string[];
}

export interface CoverageReport {
  groups: GroupCoverage[];
  counts: Record<CharStatus, number>;
  total: number;
}

export function charStatus(profile: HandwritingProfile, char: string, target = TARGET_VARIANTS): CharStatus {
  const variants = profile.glyphs[char] ?? [];
  if (variants.length === 0) return "missing";
  const own = variants.filter((v) => v.source !== "demo").length;
  if (own === 0) return "demo";
  return own >= target ? "complete" : "partial";
}

export function coverageReport(
  profile: HandwritingProfile,
  groups: readonly CharGroup[] = CHAR_GROUPS,
): CoverageReport {
  const counts = emptyCounts();
  const perGroup = groups.map((group): GroupCoverage => {
    const groupCounts = emptyCounts();
    const missing: string[] = [];
    for (const char of group.chars) {
      const status = charStatus(profile, char);
      groupCounts[status]++;
      counts[status]++;
      if (status === "missing") missing.push(char);
    }
    return { group, counts: groupCounts, missing };
  });
  return { groups: perGroup, counts, total: groups.reduce((sum, g) => sum + g.chars.length, 0) };
}

/** Characters in `text` the profile cannot write, each once, in order of appearance. */
export function missingForText(profile: HandwritingProfile, text: string): string[] {
  const chars = [...text].filter((c) => !/[\s\p{Cf}]/u.test(c)).map(canonicalChar);
  return [...new Set(chars)].filter((c) => charStatus(profile, c) === "missing");
}

const emptyCounts = (): Record<CharStatus, number> => ({ missing: 0, demo: 0, partial: 0, complete: 0 });
