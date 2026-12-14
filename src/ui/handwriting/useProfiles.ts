import { useCallback, useEffect, useRef, useState } from "react";
import { completeDemoProfile, createDemoProfile } from "../../core/handwriting/demo/demoProfile";
import { createProfile } from "../../core/handwriting/profile";
import { DEMO_ID, activeProfile, capture, captureTarget, type CapturedGlyph, type Roster } from "../../core/handwriting/roster";
import type { HandwritingProfile } from "../../core/handwriting/types";
import * as store from "../../infra/profileStore";

export interface Profiles {
  profiles: readonly HandwritingProfile[];
  active: HandwritingProfile;
  /** Nothing is stored yet: the active profile is the built-in demo, which cannot be changed. */
  isFallback: boolean;
  /** Where `capture` puts new strokes: the active profile, or a new one when that is the demo. */
  target: { id: string; name: string };
  hasDemo: boolean;
  select(id: string): void;
  /** Applies a change to the active profile and saves it. */
  update(change: (profile: HandwritingProfile, now: string) => HandwritingProfile): void;
  capture(glyphs: readonly CapturedGlyph[]): void;
  create(name: string): void;
  add(profile: HandwritingProfile): void;
  addDemo(): void;
  remove(id: string): void;
}

const now = (): string => new Date().toISOString();

/** Profiles in memory, mirrored to IndexedDB on every change. */
export function useProfiles(): { data: Profiles | null; error: string | null } {
  const [state, setState] = useState<Roster | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Always the newest state, so quick successive changes never overwrite each other.
  const latest = useRef<Roster | null>(null);
  // Known before the first stroke is saved, so that saving it does not look like a change of profile.
  const [newId, setNewId] = useState(() => crypto.randomUUID() as string);

  const apply = useCallback((next: Roster, ...writes: Promise<void>[]) => {
    latest.current = next;
    setState(next);
    Promise.all(writes).catch((e: unknown) => setError(`השמירה בדפדפן נכשלה: ${String(e)}`));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { profiles, activeId } = await store.loadProfiles();
      if (!cancelled) apply({ stored: profiles.map((profile) => completeDemoProfile(profile)), activeId: activeId ?? null });
    })().catch((e: unknown) => setError(`טעינת הפרופילים נכשלה: ${String(e)}`));
    return () => {
      cancelled = true;
    };
  }, [apply]);

  if (!state) return { data: null, error };

  const current = (): Roster => latest.current ?? state;
  const add = (profile: HandwritingProfile): void => {
    const { stored } = current();
    const unique = stored.some((p) => p.id === profile.id) ? { ...profile, id: crypto.randomUUID() } : profile;
    apply(
      { stored: [...stored, unique], activeId: unique.id },
      store.saveProfile(unique),
      store.saveActiveId(unique.id),
    );
  };
  const active = activeProfile(state);
  const isFallback = state.stored.length === 0;
  const data: Profiles = {
    profiles: isFallback ? [active] : state.stored,
    active,
    isFallback,
    target: captureTarget(state, newId, ""),
    hasDemo: state.stored.some((p) => p.id === DEMO_ID),
    select: (id) => {
      if (current().stored.some((p) => p.id === id)) apply({ ...current(), activeId: id }, store.saveActiveId(id));
    },
    update: (change) => {
      const roster = current();
      if (roster.stored.length === 0) return;
      const changed = change(activeProfile(roster), now());
      apply({ ...roster, stored: roster.stored.map((p) => (p.id === changed.id ? changed : p)) }, store.saveProfile(changed));
    },
    capture: (glyphs) => {
      if (glyphs.length === 0) return;
      const { roster, changed } = capture(current(), glyphs, newId, now());
      if (changed.id === newId) setNewId(crypto.randomUUID());
      apply(roster, store.saveProfile(changed), store.saveActiveId(changed.id));
    },
    create: (name) => add(createProfile(crypto.randomUUID(), name, now())),
    add,
    addDemo: () => add(createDemoProfile(DEMO_ID, now())),
    remove: (id) => {
      const stored = current().stored.filter((p) => p.id !== id);
      const activeId = activeProfile({ ...current(), stored }).id;
      apply({ stored, activeId }, store.deleteProfile(id), store.saveActiveId(activeId));
    },
  };
  return { data, error };
}
