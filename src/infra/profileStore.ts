import type { HandwritingProfile } from "../core/handwriting/types";
import { db } from "./db";

export const ACTIVE_KEY = "activeProfileId";

export async function loadProfiles(): Promise<{ profiles: HandwritingProfile[]; activeId: string | undefined }> {
  const database = await db();
  const [profiles, activeId] = await Promise.all([database.getAll("profiles"), database.get("settings", ACTIVE_KEY)]);
  return { profiles: profiles.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), activeId };
}

export async function saveProfile(profile: HandwritingProfile): Promise<void> {
  await (await db()).put("profiles", profile);
}

export async function deleteProfile(id: string): Promise<void> {
  await (await db()).delete("profiles", id);
}

export async function saveActiveId(id: string): Promise<void> {
  await (await db()).put("settings", id, ACTIVE_KEY);
}
