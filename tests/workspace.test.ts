import "fake-indexeddb/auto";
import { openDB } from "idb";
import { beforeAll, describe, expect, it } from "vitest";
import { createDocument, createQuestion, type StudioDocument } from "../src/core/document/document";
import { freeName, saveNew } from "../src/core/document/library";
import { exportWorkspace, importWorkspace, type Workspace } from "../src/core/document/workspace";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { BUILT_IN_STYLES, type PageStyle } from "../src/core/style/pageStyle";
import { deleteDocument, loadDocuments, saveActiveDocument, saveDocument } from "../src/infra/documentStore";
import { loadWorkspace, replaceWorkspace } from "../src/infra/workspaceStore";

const NOW = "2026-01-01T00:00:00.000Z";
const image = { mime: "image/png" as const, data: new Uint8Array(70_000).map((_, i) => i * 7), width: 40, height: 20 };
const edited: StudioDocument = {
  ...createDocument("שאלה 1\nא. $x$"),
  question: createQuestion(image),
  edits: { "b0/w1": { dx: 3.5, scale: 1.2, highlight: true }, "b1/L0": { mark: "circle" }, "b1/w0/m0/p0": { variant: "v1" }, question: { dy: 4 }, b1: { regen: 2 } },
};
const style: PageStyle = { ...BUILT_IN_STYLES[1]!, id: "s1", name: "שלי", createdAt: NOW };
const workspace: Workspace = {
  profiles: [createDemoProfile("demo", NOW)],
  activeProfileId: "demo",
  pageStyles: [style],
  documents: [saveNew("a", "ראשון", edited, NOW), saveNew("b", "שני", createDocument(""), "2026-01-02T00:00:00.000Z")],
  activeDocumentId: "b",
};

// The database as version 2 of the app left it.
beforeAll(async () => {
  const old = await openDB("myhand-studio", 2, {
    upgrade(database) {
      database.createObjectStore("profiles", { keyPath: "id" });
      database.createObjectStore("settings");
      database.createObjectStore("documents");
      database.createObjectStore("pageStyles", { keyPath: "id" });
    },
  });
  await old.put("documents", { text: "מסמך ישן", seed: 3 }, "current");
  old.close();
});

describe("saved documents", () => {
  it("take over the single document of the previous version", async () => {
    const { documents, activeId } = await loadDocuments();
    expect(activeId).toBeUndefined();
    expect(documents.map(({ document }) => document)).toEqual([{ ...createDocument("מסמך ישן"), seed: 3 }]);
    await deleteDocument(documents[0]!.id);
  });

  it("can be created, changed, renamed, chosen and deleted", async () => {
    const [first, second] = workspace.documents as [(typeof workspace.documents)[0], (typeof workspace.documents)[0]];
    await saveDocument(second);
    await saveDocument(first);
    await saveActiveDocument("b");
    expect(await loadDocuments()).toEqual({ documents: [first, second], activeId: "b" });
    const changed = { ...first, name: "שם חדש", document: { ...first.document, text: "אחר" } };
    await saveDocument(changed);
    expect((await loadDocuments()).documents).toEqual([changed, second]);
    await deleteDocument("a");
    expect((await loadDocuments()).documents).toEqual([second]);
  });

  it("get names that are not taken", () => {
    expect(freeName("מסמך", ["אחר"])).toBe("מסמך");
    expect(freeName("מסמך", ["מסמך", "מסמך 2"])).toBe("מסמך 3");
  });
});

describe("workspace backup", () => {
  const json = exportWorkspace(workspace, NOW);

  it("comes back complete, with pictures and edits", async () => {
    const result = importWorkspace(json);
    expect(result).toEqual({ ok: true, workspace });
    await saveDocument(saveNew("old", "ישן", createDocument("ישן"), NOW));
    if (result.ok) await replaceWorkspace(result.workspace);
    expect(await loadWorkspace()).toEqual(workspace);
    expect(importWorkspace(exportWorkspace(await loadWorkspace(), NOW))).toEqual(result);
  });

  /** The backup with the value at a path replaced. */
  const broken = (path: string, value: unknown): string => {
    const file = JSON.parse(json);
    const keys = path.split(".");
    const last = keys.pop()!;
    keys.reduce((at, key) => at[key], file)[last] = value;
    return JSON.stringify(file);
  };
  it.each([
    ["format", "other", "not a MyHand backup"],
    ["version", 9, "unsupported backup version"],
    ["workspace.documents", {}, "expected a list"],
    ["workspace.documents.1.id", "a", "duplicate id"],
    ["workspace.documents.0.document.page.linePitch", 0, "linePitch: must be between"],
    ["workspace.documents.0.document.page.margins.left", 590, "no room to write"],
    ["workspace.documents.0.document.question.image.data", "%%%", "damaged picture"],
    ["workspace.documents.0.document.edits", { constructor: {} }, "unknown item"],
    ["workspace.documents.0.document.edits.b1.dx", "5", "expected a number"],
    ["workspace.pageStyles.0.background", "pink", "unknown value"],
    ["workspace.pageStyles.0.glyphSize", 0, "glyphSize: must be between"],
    ["workspace.profiles.0.name", "", "profiles[0]: name"],
  ])("is refused when %s is wrong", (path, value, message) => {
    const result = importWorkspace(broken(path, value));
    expect(result.ok ? "" : result.error).toContain(message);
  });

  it("is refused when it is not JSON, and forgets active ids that do not exist", () => {
    expect(importWorkspace("{").ok).toBe(false);
    expect(importWorkspace(broken("workspace.activeDocumentId", "zzz"))).toMatchObject({ workspace: { activeDocumentId: null } });
  });
});
