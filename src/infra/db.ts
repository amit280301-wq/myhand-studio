import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction } from "idb";
import { withDefaults, type StoredDocument } from "../core/document/document";
import { saveNew, type SavedDocument } from "../core/document/library";
import type { HandwritingProfile } from "../core/handwriting/types";
import type { PageStyle } from "../core/style/pageStyle";

interface Schema extends DBSchema {
  profiles: { key: string; value: HandwritingProfile };
  settings: { key: string; value: string };
  savedDocuments: { key: string; value: SavedDocument };
  pageStyles: { key: string; value: PageStyle };
}

let connection: Promise<IDBPDatabase<Schema>> | undefined;

export const db = (): Promise<IDBPDatabase<Schema>> =>
  (connection ??= openDB<Schema>("myhand-studio", 3, {
    async upgrade(database, oldVersion, _newVersion, transaction) {
      if (oldVersion < 1) {
        database.createObjectStore("profiles", { keyPath: "id" });
        database.createObjectStore("settings");
      }
      if (oldVersion < 2) {
        database.createObjectStore("pageStyles", { keyPath: "id" });
      }
      if (oldVersion < 3) {
        const saved = database.createObjectStore("savedDocuments", { keyPath: "id" });
        if (oldVersion === 2) {
          // Version 2 had a single document without a name, in a store that is no longer part of the schema.
          const old = database as unknown as IDBPDatabase;
          const stored = transaction as unknown as IDBPTransaction<unknown, string[], "versionchange">;
          const current = (await stored.objectStore("documents").get("current")) as StoredDocument | undefined;
          if (current) await saved.put(saveNew("first", "המסמך הראשון שלי", withDefaults(current), new Date().toISOString()));
          old.deleteObjectStore("documents");
        }
      }
    },
  }));
