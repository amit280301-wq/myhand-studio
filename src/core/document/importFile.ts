import { PROFILE_FORMAT, importProfile } from "../handwriting/serialize";
import type { HandwritingProfile } from "../handwriting/types";
import { WORKSPACE_FORMAT, importWorkspace, type Workspace } from "./workspace";

export type ImportedFile =
  | { kind: "profile"; profile: HandwritingProfile }
  | { kind: "workspace"; workspace: Workspace }
  | { kind: "invalid"; reason: "not-json" | "unknown-format" }
  | { kind: "invalid"; reason: "damaged"; detail: string };

/** Reads any file this app exports: a single profile or a full backup. */
export function readImportFile(json: string): ImportedFile {
  let format: unknown;
  try {
    format = (JSON.parse(json) as { format?: unknown } | null)?.format;
  } catch {
    return { kind: "invalid", reason: "not-json" };
  }
  if (format === PROFILE_FORMAT) {
    const result = importProfile(json);
    return result.ok ? { kind: "profile", profile: result.profile } : { kind: "invalid", reason: "damaged", detail: result.error };
  }
  if (format === WORKSPACE_FORMAT) {
    const result = importWorkspace(json);
    return result.ok ? { kind: "workspace", workspace: result.workspace } : { kind: "invalid", reason: "damaged", detail: result.error };
  }
  return { kind: "invalid", reason: "unknown-format" };
}
