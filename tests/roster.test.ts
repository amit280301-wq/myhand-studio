import { describe, expect, it } from "vitest";
import { createDocument, layoutStudioDocument } from "../src/core/document/document";
import { DEMO_PROFILE_NAME, createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { addVariants, createProfile } from "../src/core/handwriting/profile";
import { activeProfile, capture, captureTarget, fallbackProfile, isPureDemo, type Roster } from "../src/core/handwriting/roster";

const NOW = "2026-02-01T00:00:00.000Z";
const empty: Roster = { stored: [], activeId: null };
const own = { char: "א", variant: { ...fallbackProfile().glyphs["א"]![0]!, id: "own", source: "pad" as const } };

describe("a new visitor", () => {
  it("writes with the labeled demo", () => {
    const profile = activeProfile(empty);
    expect(profile.name).toBe(DEMO_PROFILE_NAME);
    expect(profile.name).toContain("דמו");
    expect(isPureDemo(profile)).toBe(true);
    const scene = layoutStudioDocument(createDocument("שלום $x^2$"), profile);
    expect(scene.pages[0]!.items.length).toBeGreaterThan(0);
    expect(scene.warnings).toEqual([]);
  });

  it("gets a separate profile with the first stroke", () => {
    const { roster, changed } = capture(empty, [own], "new", NOW);
    expect(changed).toMatchObject({ id: "new", isDemo: false, glyphs: { א: [own.variant] } });
    expect(Object.keys(changed.glyphs)).toEqual(["א"]);
    expect(roster).toEqual({ stored: [changed], activeId: "new" });
    expect(isPureDemo(fallbackProfile())).toBe(true);
    expect(capture(roster, [{ ...own, char: "ב" }], "other", NOW).roster.stored).toHaveLength(1);
  });
});

describe("stored profiles", () => {
  const real = addVariants(createProfile("real", "הכתב שלי", NOW), [own], NOW);
  const demo = createDemoProfile("demo", NOW);

  it("come before the demo, even when the active id is unknown", () => {
    expect(activeProfile({ stored: [real], activeId: "gone" })).toBe(real);
    expect(isPureDemo(real)).toBe(false);
  });

  it("are not changed by strokes captured while the demo is active", () => {
    const { roster, changed } = capture({ stored: [demo, real], activeId: "demo" }, [own], "new", NOW);
    expect(roster.stored.slice(0, 2)).toEqual([demo, real]);
    expect(changed).toMatchObject({ id: "new", name: "הכתב שלי 2" });
  });

  it("that began as a demo in an older version count as the user's own", () => {
    const mixed = addVariants(demo, [own], NOW);
    expect(isPureDemo(mixed)).toBe(false);
    expect(captureTarget({ stored: [mixed], activeId: "demo" }, "new", NOW)).toBe(mixed);
  });
});
