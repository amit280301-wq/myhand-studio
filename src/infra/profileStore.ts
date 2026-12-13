import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { HandwritingProfile } from "../core/handwriting/types";

interface Schema extends DBSchema {
  profiles: { key: string; value: HandwritingProfile };
  settings: { key: string; value: string };
}

const ACTIVE_KEY = "activeProfileId";

let connection: Promise<IDBPDatabase<Schema>> | undefined;

const db = (): Promise<IDBPDatabase<Schema>> =>
  (connection ??= openDB<Schema>("myhand-studio", 1, {
    upgrade(database) {
      database.createObjectStore("profiles", { keyPath: "id" });
      database.createObjectStore("settings");
    },
  }));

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
