import { useDeferredValue, useMemo } from "react";
import { layoutStudioDocument, type StudioDocument } from "../../core/document/document";
import type { HandwritingProfile } from "../../core/handwriting/types";
import type { Scene } from "../../core/layout/scene";
import { useProfiles } from "../handwriting/useProfiles";

/** The document written in the active handwriting; null while the profile loads. */
export function useScene(document: StudioDocument): {
  scene: Scene | null;
  profile: HandwritingProfile | null;
  error: string | null;
} {
  const { data, error } = useProfiles();
  const profile = data?.active ?? null;
  // Typing and dragging stay smooth; the preview catches up when there is time.
  const shown = useDeferredValue(document);
  const scene = useMemo(
    () => profile && layoutStudioDocument(shown, profile),
    [profile, shown],
  );
  return { scene, profile, error };
}
