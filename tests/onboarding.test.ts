import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { complete, load, reset, save, shouldAutoShowOnboarding, skip } from "../src/infra/onboarding";

const INITIAL = { completed: false, skipped: false, step: 0 };
const KEY = "myhand-onboarding";
let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  });
});
afterEach(() => void vi.unstubAllGlobals());

describe("onboarding state", () => {
  it("starts empty and remembers the step", () => {
    expect(load()).toEqual(INITIAL);
    save({ ...INITIAL, step: 3 });
    expect(load()).toEqual({ ...INITIAL, step: 3 });
  });

  it("keeps the step when skipped, and clears it when completed", () => {
    save({ ...INITIAL, step: 3 });
    skip();
    expect(load()).toEqual({ completed: false, skipped: true, step: 3 });
    complete();
    expect(load()).toEqual({ completed: true, skipped: true, step: 0 });
    reset();
    expect(load()).toEqual(INITIAL);
  });

  it.each(["{", "null", "5", '{"completed":"yes","skipped":1,"step":-2}', '{"step":1.5}'])("ignores the damaged entry %s", (entry) => {
    stored.set(KEY, entry);
    expect(load()).toEqual(INITIAL);
  });

  const failing = (): never => {
    throw new Error("SecurityError");
  };
  it.each([
    ["missing", { value: undefined }],
    ["blocked", { get: failing }],
    ["full", { value: { getItem: () => null, setItem: failing } }],
  ])("does not fail when localStorage is %s", (_, property) => {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, ...property });
    for (const change of [complete, skip, reset, () => save({ ...INITIAL, step: 2 })]) expect(change).not.toThrow();
    expect(load()).toEqual(INITIAL);
  });
});

describe("shouldAutoShowOnboarding", () => {
  it.each([
    [true, false, false, false],
    [false, true, false, false],
    [false, false, true, false],
    [false, false, false, true],
  ])("completed %s, skipped %s, real profile %s: %s", (completed, skipped, hasRealProfile, shown) => {
    expect(shouldAutoShowOnboarding({ completed, skipped, hasRealProfile })).toBe(shown);
  });
});
