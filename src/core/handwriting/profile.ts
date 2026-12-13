import { PROFILE_VERSION, type GlyphVariant, type HandwritingProfile } from "./types";

export function createProfile(id: string, name: string, now: string): HandwritingProfile {
  return { version: PROFILE_VERSION, id, name, isDemo: false, createdAt: now, updatedAt: now, glyphs: {} };
}

/** Adds variants. The user's own strokes replace the demo ones of the same character. */
export function addVariants(
  profile: HandwritingProfile,
  additions: readonly { char: string; variant: GlyphVariant }[],
  now: string,
): HandwritingProfile {
  const glyphs = { ...profile.glyphs };
  for (const { char, variant } of additions) {
    const existing = glyphs[char] ?? [];
    const kept = variant.source === "demo" ? existing : existing.filter((v) => v.source !== "demo");
    glyphs[char] = [...kept, variant];
  }
  return { ...profile, glyphs, updatedAt: now };
}

export function removeVariant(
  profile: HandwritingProfile,
  char: string,
  variantId: string,
  now: string,
): HandwritingProfile {
  const remaining = (profile.glyphs[char] ?? []).filter((v) => v.id !== variantId);
  const glyphs = { ...profile.glyphs, [char]: remaining };
  if (remaining.length === 0) delete glyphs[char];
  return { ...profile, glyphs, updatedAt: now };
}

export const renameProfile = (profile: HandwritingProfile, name: string, now: string): HandwritingProfile => ({
  ...profile,
  name,
  updatedAt: now,
});
