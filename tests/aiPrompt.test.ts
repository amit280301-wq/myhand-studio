import { describe, expect, it } from "vitest";
import { AI_PROMPT, splitLatex } from "../src/ui/aiPrompt";

describe("AI_PROMPT", () => {
  it("keeps the LaTeX and the lines", () => {
    expect(AI_PROMPT).toContain("\\boxed");
    expect(AI_PROMPT).toContain("$$");
    expect(AI_PROMPT).toContain("n \\\\ k");
    expect(AI_PROMPT.split("\n").length).toBeGreaterThan(10);
  });
});

describe("splitLatex", () => {
  it("loses nothing", () => expect(splitLatex(AI_PROMPT).join("")).toBe(AI_PROMPT));

  it("puts whole formulas in the odd places", () => {
    expect(splitLatex("כתוב $$\\boxed{x}$$, או \\left\\{ \\right\\}).")).toEqual(["כתוב ", "$$\\boxed{x}$$", ", או ", "\\left\\{ \\right\\}", ")."]);
    const latex = splitLatex(AI_PROMPT).filter((_, i) => i % 2);
    expect(latex).toContain("\\begin{pmatrix} n \\\\ k \\end{pmatrix}");
    expect(latex.join("")).not.toMatch(/[֐-׿]/);
  });
});
