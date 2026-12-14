import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createDocument } from "../src/core/document/document";
import { readImportFile } from "../src/core/document/importFile";
import { saveNew } from "../src/core/document/library";
import { exportWorkspace, isUntouched, type Workspace } from "../src/core/document/workspace";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { createProfile } from "../src/core/handwriting/profile";
import { exportProfile } from "../src/core/handwriting/serialize";
import { BUILT_IN_STYLES } from "../src/core/style/pageStyle";
import { addStoredProfile, loadProfiles } from "../src/infra/profileStore";

const NOW = "2026-01-01T00:00:00.000Z";
const own = createProfile("own", "שלי", NOW);
const demo = createDemoProfile("demo", NOW);
const first = saveNew("first", "ראשון", createDocument("א"), NOW);
const fresh: Workspace = { profiles: [], activeProfileId: null, pageStyles: [], documents: [first], activeDocumentId: null };

describe("readImportFile", () => {
  it("recognizes a single profile", () => {
    expect(readImportFile(exportProfile(own))).toEqual({ kind: "profile", profile: own });
  });

  it("recognizes a full backup", () => {
    const workspace = { ...fresh, profiles: [own], activeProfileId: "own" };
    expect(readImportFile(exportWorkspace(workspace, NOW))).toEqual({ kind: "workspace", workspace });
  });

  it.each([
    ["{", "not-json"],
    ["", "not-json"],
    ["null", "unknown-format"],
    ["[]", "unknown-format"],
    ['{"format":"other"}', "unknown-format"],
    ['{"format":"myhand-profile","version":99}', "damaged"],
    ['{"format":"myhand-workspace","version":3}', "damaged"],
  ])("refuses %s", (json, reason) => {
    expect(readImportFile(json)).toMatchObject({ kind: "invalid", reason });
  });
});

it("a backup replaces without asking only what the app put there itself", () => {
  expect(isUntouched(fresh)).toBe(true);
  expect(isUntouched({ ...fresh, profiles: [demo] })).toBe(true);
  expect(isUntouched({ ...fresh, profiles: [own] })).toBe(false);
  expect(isUntouched({ ...fresh, documents: [{ ...first, updatedAt: "2026-01-02T00:00:00.000Z" }] })).toBe(false);
  expect(isUntouched({ ...fresh, documents: [first, { ...first, id: "b" }] })).toBe(false);
  expect(isUntouched({ ...fresh, pageStyles: [{ ...BUILT_IN_STYLES[0]!, id: "s", name: "s", createdAt: NOW }] })).toBe(false);
});

it("an imported profile becomes active and never overwrites one with the same id", async () => {
  await addStoredProfile(own);
  expect(await loadProfiles()).toEqual({ profiles: [own], activeId: "own" });
  await addStoredProfile({ ...own, name: "חדש" });
  const { profiles, activeId } = await loadProfiles();
  expect(profiles.map(({ name }) => name).sort()).toEqual(["חדש", "שלי"]);
  expect(profiles.find(({ id }) => id === activeId)?.name).toBe("חדש");
});
