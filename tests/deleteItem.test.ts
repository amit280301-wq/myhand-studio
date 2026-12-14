import { describe, expect, it } from "vitest";
import { deleteItem } from "../src/core/document/deleteItem";
import { createDocument, layoutStudioDocument, type StudioDocument } from "../src/core/document/document";
import { EMPTY_HISTORY, HISTORY_LIMIT, record, redo, undo, type History } from "../src/core/document/history";
import { appendImage, createQuestion, screenshot } from "../src/core/document/questions";
import { locateItems } from "../src/core/document/sourceItems";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import type { Edits } from "../src/core/layout/edits";
import { itemKind, lineage, withinQuestion } from "../src/core/layout/itemId";
import { selectionText } from "../src/core/layout/selection";
import { SAMPLE_TEXT, STOCHASTIC_SAMPLE } from "../src/ui/document/sampleText";
import { editActions } from "../src/ui/studio/editActions";
import { historyKey, shouldHandleDeleteKey, shouldHandleHighlightKey } from "../src/ui/studio/keys";

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const doc = (answer: string, edits: Edits = {}): StudioDocument => ({ ...createDocument(answer), edits });
const without = (answer: string, id: string): string => deleteItem(doc(answer), `q1/${id}`).questions[0]!.answer;

describe("places in the source", () => {
  it.each([SAMPLE_TEXT, STOCHASTIC_SAMPLE, " א.  שלום   $x  +\t1$, \\$5 (Central Limit)\n\n\\newpage\nסוף $$a\n+b$$ . \nx = 3 + 4, P(X=1) 😀ב"])(
    "cover exactly the items on the page (%#)",
    (text) => {
      const scene = layoutStudioDocument(doc(text), profile);
      const drawn = new Set(
        scene.pages.flatMap(({ items }) => items.flatMap(({ id }) => lineage(withinQuestion(id)))).filter((id) => itemKind(id) !== null && !/\/p\d+$/.test(id)),
      );
      const items = locateItems(text);
      expect(new Set(items.map(({ id }) => id))).toEqual(drawn);
      for (const { id, start, end } of items) {
        if (itemKind(id) === "math") expect(text.slice(start, end)).toMatch(/^\$[\s\S]+\$\s*[.,;]?$/);
        if (itemKind(id) === "glyph") expect(text.slice(start, end)).toMatch(/^(?:\\\$|\S)$/u);
      }
    },
  );
});

describe("deleteItem", () => {
  it.each([
    ["the first word of a line", "אחת שתיים שלוש\nארבע", "b0/w0", "שתיים שלוש\nארבע"],
    ["a word in the middle", "אחת שתיים שלוש", "b0/w1", "אחת שלוש"],
    ["the last word of a line", "אחת שתיים שלוש\nארבע", "b0/w2", "אחת שתיים\nארבע"],
    ["the only word of a line, with the line", "אחת\nשתיים\nשלוש", "b1/w0", "אחת\nשלוש"],
    ["the only word of the last line", "אחת\nשתיים", "b1/w0", "אחת"],
    ["the only word", "אחת", "b0/w0", ""],
    ["the right one of equal words", "טוב, טוב טוב", "b0/w1", "טוב, טוב"],
    ["a word after a page break", "אחת\n\\newpage\nשתיים שלוש", "b1/w0", "אחת\n\\newpage\nשלוש"],
    ["a word in text with Windows line ends", "אחת\r\nשתיים שלוש", "b1/w0", "אחת\nשלוש"],
    ["a word but not the full stop", "אחת שתיים שלוש.", "b0/w2", "אחת שתיים."],
    ["a word but not the comma", "אחת שתיים, שלוש", "b0/w1", "אחת, שלוש"],
    ["a comma that would be doubled", "אחת, שתיים, שלוש", "b0/w1", "אחת, שלוש"],
    ["a comma that would start the line", "אחת, שתיים", "b0/w0", "שתיים"],
    ["a word at the end of brackets", "ראו (אחת שתיים).", "b0/w2", "ראו (אחת)."],
    ["a word at the start of brackets", "ראו (אחת שתיים).", "b0/w1", "ראו (שתיים)."],
    ["a word in brackets of its own", "ראו (אחת) שם", "b0/w1", "ראו שם"],
    ["a whole expression", "לכן 3 + 4 = 7 נכון", "b0/w1", "לכן נכון"],
    ["the first word of a section", "א. אחת שתיים", "b0/w0", "א. שתיים"],
    ["the label of a section", "א. אחת שתיים", "b0/L0", "אחת שתיים"],
    ["an inline formula", "לכן $x + 1$ נכון", "b0/w1/m0", "לכן נכון"],
    ["an inline formula but not the full stop", "לכן $f(x)$.", "b0/w1/m0", "לכן."],
    ["a formula inside a word", "לכן ל-$x$ יש", "b0/w1/m2", "לכן ל- יש"],
    ["a formula on its own lines", "אחת\n$$x\n+y$$.\nשתיים", "b1/m0", "אחת\nשתיים"],
    ["a formula between two texts", "אחת $$x$$ שתיים", "b1/m0", "אחת\nשתיים"],
    ["the first character of a word", "אחת שתיים", "b0/w1/c0", "אחת תיים"],
    ["a word of one character", "אחת ו שתיים", "b0/w1/c0", "אחת שתיים"],
    ["an escaped dollar sign", "רק \\$5 היום", "b0/w1/c0", "רק 5 היום"],
    ["a paragraph", "אחת\nשתיים שלוש\nארבע", "b1", "אחת\nארבע"],
  ])("removes %s", (_, text, id, expected) => {
    expect(without(text, id)).toBe(expected);
  });

  it("keeps edits on the same words", () => {
    const edits: Edits = {
      "q1/b0": { dy: 1 }, "q1/b0/w0": { dx: 1 }, "q1/b0/w1": { dx: 2 }, "q1/b0/w1/c0": { variant: "v" }, "q1/b0/w2": { scale: 2 },
      "q1/b0/w2/c1": { variant: "x" }, "q1/b0/w3/m0/p0": { dx: 3 }, "q1/b1/w0": { dx: 4 }, "q2/b0/w2": { dx: 5 },
    };
    const before = { ...doc("טוב טוב טוב $x$\nסוף", edits), questions: [createQuestion("q1", "טוב טוב טוב $x$\nסוף"), createQuestion("q2", "א ב ג")] };
    const after = deleteItem(before, "q1/b0/w1");
    expect(after.questions.map(({ answer }) => answer)).toEqual(["טוב טוב $x$\nסוף", "א ב ג"]);
    expect(after.edits).toEqual({
      "q1/b0": { dy: 1 }, "q1/b0/w0": { dx: 1 }, "q1/b0/w1": { scale: 2 }, "q1/b0/w1/c1": { variant: "x" },
      "q1/b0/w2/m0/p0": { dx: 3 }, "q1/b1/w0": { dx: 4 }, "q2/b0/w2": { dx: 5 },
    });
    expect(before.edits).toBe(edits);
    expect(selectionText(layoutStudioDocument(after, profile), "q1/b1/w0")).toBe("סוף");
  });

  it("moves the edits of later blocks when a line goes, and of later characters", () => {
    expect(deleteItem(doc("אחת\nשתיים\nשלוש", { "q1/b1": { dx: 1 }, "q1/b2/w0": { dx: 2 } }), "q1/b1/w0").edits).toEqual({ "q1/b1/w0": { dx: 2 } });
    expect(deleteItem(doc("שלום", { "q1/b0/w0": { dx: 1 }, "q1/b0/w0/c3": { dx: 2 } }), "q1/b0/w0/c0").edits).toEqual({
      "q1/b0/w0": { dx: 1 }, "q1/b0/w0/c2": { dx: 2 },
    });
  });

  it("removes a screenshot with its edits", () => {
    const picture = screenshot({ mime: "image/png", data: new Uint8Array([1]), width: 4, height: 2 });
    const two = appendImage(appendImage(doc("א"), "q1", picture), "q1", picture);
    const after = deleteItem({ ...two, edits: { "q1/i1": { dx: 1 }, "q1/i2": { dx: 2 }, "q1/b0": { dx: 3 } } }, "q1/i1");
    expect(after.questions[0]!.images.map(({ id }) => id)).toEqual(["i2"]);
    expect(after.edits).toEqual({ "q1/i2": { dx: 2 }, "q1/b0": { dx: 3 } });
  });

  it.each(["", "q1", "q9/b0/w0", "q1/b0/w7", "q1/b4", "q1/i1", "q1/b0/w1/m0/p0", "n1/w0", "nonsense"])("changes nothing for %j", (id) => {
    const document = doc("אחת $x$");
    expect(deleteItem(document, id)).toBe(document);
  });
});

describe("keys", () => {
  const key = (name: string, rest: object = {}) => ({ key: name, target: { tagName: "svg" }, ...rest });

  it("delete only outside form fields and without modifiers", () => {
    expect(shouldHandleDeleteKey(key("Backspace"))).toBe(true);
    expect(shouldHandleDeleteKey(key("Delete", { target: { tagName: "BUTTON" } }))).toBe(true);
    expect(shouldHandleDeleteKey(key("Delete", { target: null }))).toBe(true);
    expect(shouldHandleDeleteKey(key("x"))).toBe(false);
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) expect(shouldHandleDeleteKey(key("Delete", { target: { tagName } }))).toBe(false);
    expect(shouldHandleDeleteKey(key("Delete", { target: { tagName: "DIV", isContentEditable: true } }))).toBe(false);
    for (const modifier of ["ctrlKey", "metaKey", "altKey"]) expect(shouldHandleDeleteKey(key("Backspace", { [modifier]: true }))).toBe(false);
  });

  it("H marks, also on a Hebrew keyboard, but not in form fields, with modifiers or while held down", () => {
    expect(shouldHandleHighlightKey(key("h", { code: "KeyH" }))).toBe(true);
    expect(shouldHandleHighlightKey(key("H"))).toBe(true);
    expect(shouldHandleHighlightKey(key("י", { code: "KeyH" }))).toBe(true);
    expect(shouldHandleHighlightKey(key("ח", { code: "KeyJ" }))).toBe(false);
    expect(shouldHandleHighlightKey(key("י", { code: "KeyH", repeat: true }))).toBe(false);
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) expect(shouldHandleHighlightKey(key("י", { code: "KeyH", target: { tagName } }))).toBe(false);
    expect(shouldHandleHighlightKey(key("h", { target: { tagName: "DIV", isContentEditable: true } }))).toBe(false);
    for (const modifier of ["ctrlKey", "metaKey", "altKey"]) expect(shouldHandleHighlightKey(key("h", { [modifier]: true }))).toBe(false);
  });

  it("undo and redo, also on a Hebrew keyboard, but not in text fields", () => {
    expect(historyKey(key("z", { ctrlKey: true }))).toBe("undo");
    expect(historyKey(key("ז", { code: "KeyZ", metaKey: true }))).toBe("undo");
    expect(historyKey(key("Z", { ctrlKey: true, shiftKey: true }))).toBe("redo");
    expect(historyKey(key("y", { ctrlKey: true }))).toBe("redo");
    expect(historyKey(key("z"))).toBeNull();
    expect(historyKey(key("z", { ctrlKey: true, target: { tagName: "TEXTAREA" } }))).toBeNull();
    expect(historyKey(key("z", { ctrlKey: true, target: { tagName: "INPUT", type: "number" } }))).toBeNull();
    expect(historyKey(key("z", { ctrlKey: true, target: { tagName: "INPUT", type: "range" } }))).toBe("undo");
  });
});

describe("editActions", () => {
  const setup = (start: StudioDocument, selected: string | null) => {
    const state = { document: start, deselected: 0 };
    const history = { update: (change: (d: StudioDocument) => StudioDocument) => void (state.document = change(state.document)), undo: null, redo: null };
    return { state, actions: () => editActions(state.document, history, selected, () => void state.deselected++) };
  };

  it("puts the marker on the selected word and takes it off, keeping the selection", () => {
    const { state, actions } = setup(doc("אחת שתיים"), "q1/b0/w1");
    expect(actions().highlighted).toBe(false);
    actions().onHighlight!();
    expect(state.document.edits).toEqual({ "q1/b0/w1": { highlight: true } });
    expect(layoutStudioDocument(state.document, profile).pages[0]!.items.filter(({ kind }) => kind === "highlight")).toHaveLength(1);
    expect(actions().highlighted).toBe(true);
    actions().onHighlight!();
    expect(state.document.edits).toEqual({});
    expect(state.deselected).toBe(0);
  });

  it("deletes the selected word and deselects it", () => {
    const { state, actions } = setup(doc("אחת שתיים"), "q1/b0/w1");
    actions().onDelete!();
    expect(state.document.questions[0]!.answer).toBe("אחת");
    expect(state.deselected).toBe(1);
  });

  it("offers nothing without a selection, and no marker for pictures", () => {
    expect(setup(doc("אחת"), null).actions()).toMatchObject({ onDelete: null, onHighlight: null, onDeselect: null });
    expect(setup(doc("אחת"), "q1/i1").actions().onHighlight).toBeNull();
  });
});

describe("history", () => {
  const empty: History<number> = EMPTY_HISTORY;

  it("goes back and forth, and a new change ends redo", () => {
    const changed = record(record(empty, 1, null, 0), 2, null, 0);
    const back = undo(changed, 3)!;
    expect(back.value).toBe(2);
    expect(undo(back.history, 2)!.value).toBe(1);
    expect(redo(back.history, 2)).toMatchObject({ value: 3, history: { past: [1, 2], future: [] } });
    expect(redo(record(back.history, 2, null, 0), 9)).toBeNull();
    expect(undo(empty, 1)).toBeNull();
  });

  it("is bounded", () => {
    let history = empty;
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) history = record(history, i, null, i);
    expect(history.past).toHaveLength(HISTORY_LIMIT);
    expect(history.past[0]).toBe(5);
  });

  it("joins changes of one kind until there is a pause", () => {
    const typed = record(record(empty, 1, "text", 0), 2, "text", 500);
    expect(typed.past).toEqual([1]);
    expect(record(typed, 3, "text", 1000).past).toEqual([1]);
    expect(record(typed, 3, "text", 2000).past).toEqual([1, 3]);
    expect(record(typed, 3, "move", 600).past).toEqual([1, 3]);
  });
});
