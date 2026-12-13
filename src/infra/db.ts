import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { StudioDocument } from "../core/document/document";
import type { HandwritingProfile } from "../core/handwriting/types";
import type { PageStyle } from "../core/style/pageStyle";

interface Schema extends DBSchema {
  profiles: { key: string; value: HandwritingProfile };
  settings: { key: string; value: string };
  documents: { key: string; value: StudioDocument };
  pageStyles: { key: string; value: PageStyle };
}

let connection: Promise<IDBPDatabase<Schema>> | undefined;

export const db = (): Promise<IDBPDatabase<Schema>> =>
  (connection ??= openDB<Schema>("myhand-studio", 2, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        database.createObjectStore("profiles", { keyPath: "id" });
        database.createObjectStore("settings");
      }
      if (oldVersion < 2) {
        database.createObjectStore("documents");
        database.createObjectStore("pageStyles", { keyPath: "id" });
      }
    },
  }));
