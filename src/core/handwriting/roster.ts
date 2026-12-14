import { freeName } from "../document/library";
import { createDemoProfile } from "./demo/demoProfile";
import { addVariants, createProfile } from "./profile";
import type { GlyphVariant, HandwritingProfile } from "./types";

export const DEMO_ID = "demo";
export const OWN_PROFILE_NAME = "הכתב שלי";

/** The profiles in storage and the chosen one. */
export interface Roster {
  stored: readonly HandwritingProfile[];
  activeId: string | null;
}

export type CapturedGlyph = { char: string; variant: GlyphVariant };

let fallback: HandwritingProfile | undefined;

/** Stands in while nothing is stored, so the app works before any capture. It is never saved by itself. */
export const fallbackProfile = (): HandwritingProfile =>
  (fallback ??= createDemoProfile(DEMO_ID, "2026-01-01T00:00:00.000Z"));

export const activeProfile = ({ stored, activeId }: Roster): HandwritingProfile =>
  stored.find(({ id }) => id === activeId) ?? stored[0] ?? fallbackProfile();

/** False once a demo profile holds any of the user's own strokes (possible in older versions). */
export const isPureDemo = (profile: HandwritingProfile): boolean =>
  profile.isDemo && Object.values(profile.glyphs).every((variants) => variants.every(({ source }) => source === "demo"));

/** Adds a profile and makes it active. One that is already there is kept, and the new one gets `newId`. */
export function addProfile(
  roster: Roster,
  profile: HandwritingProfile,
  newId: string,
): { roster: Roster; added: HandwritingProfile } {
  const added = roster.stored.some(({ id }) => id === profile.id) ? { ...profile, id: newId } : profile;
  return { roster: { stored: [...roster.stored, added], activeId: added.id }, added };
}

/** The profile that captured strokes go to: the active one or, if that is the demo, a new one. */
export function captureTarget(roster: Roster, newId: string, now: string): HandwritingProfile {
  const active = activeProfile(roster);
  if (!isPureDemo(active)) return active;
  return createProfile(newId, freeName(OWN_PROFILE_NAME, roster.stored.map(({ name }) => name)), now);
}

/** Adds strokes to the capture target and makes it active. */
export function capture(
  roster: Roster,
  glyphs: readonly CapturedGlyph[],
  newId: string,
  now: string,
): { roster: Roster; changed: HandwritingProfile } {
  const target = captureTarget(roster, newId, now);
  const changed = addVariants(target, glyphs, now);
  const known = roster.stored.some(({ id }) => id === target.id);
  const stored = known ? roster.stored.map((p) => (p.id === target.id ? changed : p)) : [...roster.stored, changed];
  return { roster: { stored, activeId: changed.id }, changed };
}
