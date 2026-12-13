import { useCallback, useEffect, useRef, useState } from "react";
import { completeDemoProfile, createDemoProfile } from "../../core/handwriting/demo/demoProfile";
import { createProfile } from "../../core/handwriting/profile";
import type { HandwritingProfile } from "../../core/handwriting/types";
import * as store from "../../infra/profileStore";

/** Fixed, so creating the starter profile twice cannot produce two of them. */
const DEMO_ID = "demo";

interface State {
  profiles: HandwritingProfile[];
  activeId: string;
}

export interface Profiles {
  profiles: HandwritingProfile[];
  active: HandwritingProfile;
  hasDemo: boolean;
  select(id: string): void;
  /** Applies a change to the active profile and saves it. */
  update(change: (profile: HandwritingProfile, now: string) => HandwritingProfile): void;
  create(name: string): void;
  add(profile: HandwritingProfile): void;
  addDemo(): void;
  remove(id: string): void;
}

const now = (): string => new Date().toISOString();

/** Profiles in memory, mirrored to IndexedDB on every change. */
export function useProfiles(): { data: Profiles | null; error: string | null } {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Always the newest state, so quick successive changes never overwrite each other.
  const latest = useRef<State | null>(null);

  const apply = useCallback((next: State, ...writes: Promise<void>[]) => {
    latest.current = next;
    setState(next);
    Promise.all(writes).catch((e: unknown) => setError(`השמירה בדפדפן נכשלה: ${String(e)}`));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await store.loadProfiles();
      let profiles = loaded.profiles.map((profile) => completeDemoProfile(profile));
      if (profiles.length === 0) {
        profiles = [createDemoProfile(DEMO_ID, now())];
        await store.saveProfile(profiles[0]!);
      }
      if (cancelled) return;
      const active = profiles.find((p) => p.id === loaded.activeId) ?? profiles[0]!;
      apply({ profiles, activeId: active.id });
    })().catch((e: unknown) => setError(`טעינת הפרופילים נכשלה: ${String(e)}`));
    return () => {
      cancelled = true;
    };
  }, [apply]);

  if (!state) return { data: null, error };

  const current = (): State => latest.current ?? state;
  const add = (profile: HandwritingProfile): void => {
    const { profiles } = current();
    const unique = profiles.some((p) => p.id === profile.id) ? { ...profile, id: crypto.randomUUID() } : profile;
    apply(
      { profiles: [...profiles, unique], activeId: unique.id },
      store.saveProfile(unique),
      store.saveActiveId(unique.id),
    );
  };
  const data: Profiles = {
    profiles: state.profiles,
    active: state.profiles.find((p) => p.id === state.activeId)!,
    hasDemo: state.profiles.some((p) => p.id === DEMO_ID),
    select: (id) => apply({ ...current(), activeId: id }, store.saveActiveId(id)),
    update: (change) => {
      const { profiles, activeId } = current();
      const changed = change(profiles.find((p) => p.id === activeId)!, now());
      apply({ activeId, profiles: profiles.map((p) => (p.id === activeId ? changed : p)) }, store.saveProfile(changed));
    },
    create: (name) => add(createProfile(crypto.randomUUID(), name, now())),
    add,
    addDemo: () => add(createDemoProfile(DEMO_ID, now())),
    remove: (id) => {
      const rest = current().profiles.filter((p) => p.id !== id);
      const writes = [store.deleteProfile(id)];
      if (rest.length === 0) {
        // There is always a profile to work with.
        const demo = createDemoProfile(DEMO_ID, now());
        rest.push(demo);
        writes.push(store.saveProfile(demo));
      }
      const activeId = rest.some((p) => p.id === current().activeId) ? current().activeId : rest[0]!.id;
      apply({ profiles: rest, activeId }, ...writes, store.saveActiveId(activeId));
    },
  };
  return { data, error };
}
