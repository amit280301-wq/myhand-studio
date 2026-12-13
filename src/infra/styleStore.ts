import type { PageStyle } from "../core/style/pageStyle";
import { db } from "./db";

/** Oldest first. */
export async function loadStyles(): Promise<PageStyle[]> {
  const styles = await (await db()).getAll("pageStyles");
  return styles.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function saveStyle(style: PageStyle): Promise<void> {
  await (await db()).put("pageStyles", style);
}

export async function deleteStyle(id: string): Promise<void> {
  await (await db()).delete("pageStyles", id);
}
