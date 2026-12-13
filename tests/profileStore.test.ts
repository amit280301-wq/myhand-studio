import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { createProfile } from "../src/core/handwriting/profile";
import { deleteProfile, loadProfiles, saveActiveId, saveProfile } from "../src/infra/profileStore";

it("stores profiles and the active choice, oldest first", async () => {
  expect(await loadProfiles()).toEqual({ profiles: [], activeId: undefined });
  const own = createProfile("a", "שלי", "2026-01-02T00:00:00Z");
  const demo = createDemoProfile("demo", "2026-01-01T00:00:00Z");
  await saveProfile(own);
  await saveProfile(demo);
  await saveActiveId("a");
  expect(await loadProfiles()).toEqual({ profiles: [demo, own], activeId: "a" });
  await deleteProfile("demo");
  expect((await loadProfiles()).profiles).toEqual([own]);
});
