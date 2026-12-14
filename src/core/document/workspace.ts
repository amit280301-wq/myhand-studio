import { isPureDemo } from "../handwriting/roster";
import { parseProfile } from "../handwriting/serialize";
import type { HandwritingProfile } from "../handwriting/types";
import { patchEdit, type Edits, type LabelMark } from "../layout/edits";
import { isEditableId } from "../layout/itemId";
import type { Variation } from "../layout/options";
import type { ImageAsset } from "../layout/scene";
import type { PageStyle } from "../style/pageStyle";
import { A4, type Rgb } from "../types";
import { array, between, boolean, date, number, object, oneOf, string, type Fields } from "../validate";
import type { PageSettings, StudioDocument } from "./document";
import type { SavedDocument } from "./library";
import { upgradeDocument } from "./migrate";
import type { Question, QuestionImage } from "./questions";

export const WORKSPACE_FORMAT = "myhand-workspace";
/**
 * Bump when the file changes. Version 1 had documents with a single question, and version 2 questions
 * with a single picture; `upgradeDocument` converts them.
 */
const VERSION = 3;
const READABLE: readonly unknown[] = [1, 2, VERSION];

/** Everything the user has in this browser. */
export interface Workspace {
  profiles: HandwritingProfile[];
  activeProfileId: string | null;
  pageStyles: PageStyle[];
  documents: SavedDocument[];
  activeDocumentId: string | null;
}

/** True while there is only what the app itself put there, so that a backup can replace it without asking. */
export const isUntouched = ({ profiles, pageStyles, documents }: Workspace): boolean =>
  profiles.every(isPureDemo) &&
  pageStyles.length === 0 &&
  documents.length <= 1 &&
  documents.every(({ createdAt, updatedAt }) => createdAt === updatedAt);

export type WorkspaceResult = { ok: true; workspace: Workspace } | { ok: false; error: string };

/** One JSON file, with pictures as base64. */
export const exportWorkspace = (workspace: Workspace, now: string): string =>
  JSON.stringify({ format: WORKSPACE_FORMAT, version: VERSION, createdAt: now, workspace }, (_, value: unknown) =>
    value instanceof Uint8Array ? toBase64(value) : value,
  );

/** Reads a backup completely, so that nothing is replaced by a file that is damaged. */
export function importWorkspace(json: string): WorkspaceResult {
  try {
    return { ok: true, workspace: parseFile(JSON.parse(json)) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function parseFile(data: unknown): Workspace {
  const file = object(data, "file");
  if (file.format !== WORKSPACE_FORMAT) throw new Error("not a MyHand backup file");
  if (!READABLE.includes(file.version)) throw new Error(`unsupported backup version: ${String(file.version)}`);
  const workspace = object(file.workspace, "workspace");
  const profiles = list(workspace.profiles, "profiles", parseProfile);
  const pageStyles = list(workspace.pageStyles, "pageStyles", parseStyle);
  const documents = list(workspace.documents, "documents", parseSaved);
  const known = (id: unknown, items: readonly { id: string }[]): string | null => items.find((item) => item.id === id)?.id ?? null;
  return {
    profiles,
    activeProfileId: known(workspace.activeProfileId, profiles),
    pageStyles,
    documents,
    activeDocumentId: known(workspace.activeDocumentId, documents),
  };
}

function list<T extends { id: string }>(data: unknown, path: string, parse: (item: unknown, path: string) => T): T[] {
  const items = array(data, path).map((item, i) => {
    try {
      return parse(item, `${path}[${i}]`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(message.startsWith(path) ? message : `${path}[${i}]: ${message}`);
    }
  });
  if (new Set(items.map(({ id }) => id)).size !== items.length) throw new Error(`${path}: duplicate id`);
  return items;
}

/** Like `string`, but may be empty. */
function text(value: unknown, path: string): string {
  if (typeof value !== "string") throw new Error(`${path}: expected text`);
  return value;
}

const BACKGROUNDS = ["blank", "ruled", "grid"] as const;

function parseStyle(data: unknown, path: string): PageStyle {
  const style = object(data, path);
  return {
    id: string(style.id, `${path}.id`),
    name: string(style.name, `${path}.name`),
    createdAt: date(style.createdAt, `${path}.createdAt`),
    background: oneOf(style.background, BACKGROUNDS, `${path}.background`),
    ...parseSpacing(style, path),
    ...(style.ink === undefined ? {} : { ink: parseInk(style.ink, `${path}.ink`) }),
    ...(style.glyphSize === undefined ? {} : { glyphSize: parseGlyphSize(style, path) }),
    ...(style.penWidth === undefined ? {} : { penWidth: parsePenWidth(style, path) }),
  };
}

/** The limits keep the layout from failing for lack of room. */
function parseSpacing(data: Fields, path: string): Pick<PageSettings, "margins" | "linePitch" | "sectionIndent"> {
  const margins = object(data.margins, `${path}.margins`);
  const side = (name: string): number => between(margins[name], 0, 800, `${path}.margins.${name}`);
  const [right, left] = [side("right"), side("left")];
  if (left + right >= A4.width) throw new Error(`${path}.margins: no room to write`);
  return {
    margins: { top: side("top"), right, bottom: side("bottom"), left },
    linePitch: between(data.linePitch, 1, 400, `${path}.linePitch`),
    sectionIndent: between(data.sectionIndent, 0, 600, `${path}.sectionIndent`),
  };
}

const parseGlyphSize = (data: Fields, path: string): number => between(data.glyphSize, 1, 60, `${path}.glyphSize`);
const parsePenWidth = (data: Fields, path: string): number => between(data.penWidth, 0.05, 20, `${path}.penWidth`);

function parseInk(data: unknown, path: string): Rgb {
  const parts = array(data, path).map((part) => between(part, 0, 1, path));
  if (parts.length !== 3) throw new Error(`${path}: a colour needs 3 numbers`);
  return parts as [number, number, number];
}

function parseSaved(data: unknown, path: string): SavedDocument {
  const saved = object(data, path);
  return {
    id: string(saved.id, `${path}.id`),
    name: string(saved.name, `${path}.name`),
    createdAt: date(saved.createdAt, `${path}.createdAt`),
    updatedAt: date(saved.updatedAt, `${path}.updatedAt`),
    document: parseDocument(saved.document, `${path}.document`),
  };
}

function parseDocument(data: unknown, path: string): StudioDocument {
  const document = upgradeDocument(object(data, path));
  const questions = list(document.questions, `${path}.questions`, parseQuestion);
  if (questions.length === 0) throw new Error(`${path}.questions: expected at least one`);
  return {
    questions,
    page: parsePage(document.page, `${path}.page`),
    seed: number(document.seed, `${path}.seed`),
    amount: between(document.amount, 0, 10, `${path}.amount`),
    variation: parseVariation(document.variation, `${path}.variation`),
    edits: parseEdits(document.edits, `${path}.edits`),
  };
}

const LABEL_MARKS: readonly LabelMark[] = ["none", "circle", "underline"];

function parsePage(data: unknown, path: string): PageSettings {
  const page = object(data, path);
  return {
    ...parseSpacing(page, path),
    background: oneOf(page.background, [...BACKGROUNDS, "image"] as const, `${path}.background`),
    backgroundImage: page.backgroundImage === null ? null : parseImage(page.backgroundImage, `${path}.backgroundImage`),
    glyphSize: parseGlyphSize(page, path),
    paragraphSpacing: between(page.paragraphSpacing, 0, 20, `${path}.paragraphSpacing`),
    mathAlign: oneOf(page.mathAlign, ["center", "left"] as const, `${path}.mathAlign`),
    penWidth: parsePenWidth(page, path),
    ink: parseInk(page.ink, `${path}.ink`),
    labelMark: oneOf(page.labelMark, LABEL_MARKS, `${path}.labelMark`),
    pageNumbers: boolean(page.pageNumbers, `${path}.pageNumbers`),
  };
}

function parseVariation(data: unknown, path: string): Variation {
  const variation = object(data, path);
  const amount = (name: keyof Variation): number => between(variation[name], 0, 10, `${path}.${name}`);
  return {
    size: amount("size"),
    slant: amount("slant"),
    baseline: amount("baseline"),
    spacing: amount("spacing"),
    strokeWidth: amount("strokeWidth"),
    ink: amount("ink"),
  };
}

function parseQuestion(data: unknown, path: string): Question {
  const question = object(data, path);
  const id = string(question.id, `${path}.id`);
  if (!/^q\d{1,6}$/.test(id)) throw new Error(`${path}.id: unknown format`);
  return {
    id,
    images: list(question.images, `${path}.images`, parseQuestionImage),
    widthFrac: parseWidth(question, path),
    align: oneOf(question.align, ["center", "left", "right"] as const, `${path}.align`),
    gapLines: between(question.gapLines, 0, 20, `${path}.gapLines`),
    startOnNewPage: boolean(question.startOnNewPage, `${path}.startOnNewPage`),
    keepWithAnswer: boolean(question.keepWithAnswer, `${path}.keepWithAnswer`),
    answer: text(question.answer, `${path}.answer`),
  };
}

const parseWidth = (data: Fields, path: string): number => between(data.widthFrac, 0.001, 1, `${path}.widthFrac`);

function parseQuestionImage(data: unknown, path: string): QuestionImage {
  const image = object(data, path);
  const id = string(image.id, `${path}.id`);
  if (!/^i\d{1,6}$/.test(id)) throw new Error(`${path}.id: unknown format`);
  const crop = object(image.crop, `${path}.crop`);
  const share = (name: string): number => between(crop[name], 0, 1, `${path}.crop.${name}`);
  return {
    id,
    source: parseImage(image.source, `${path}.source`),
    crop: { x: share("x"), y: share("y"), width: share("width"), height: share("height") },
    cropped: parseImage(image.cropped, `${path}.cropped`),
    ...(image.sourcePage === undefined ? {} : { sourcePage: between(image.sourcePage, 1, 1e5, `${path}.sourcePage`) }),
    ...(image.widthFrac === undefined ? {} : { widthFrac: parseWidth(image, path) }),
  };
}

function parseImage(data: unknown, path: string): ImageAsset {
  const image = object(data, path);
  return {
    mime: oneOf(image.mime, ["image/png", "image/jpeg"] as const, `${path}.mime`),
    data: fromBase64(string(image.data, `${path}.data`), `${path}.data`),
    width: between(image.width, 1, 1e5, `${path}.width`),
    height: between(image.height, 1, 1e5, `${path}.height`),
  };
}

function parseEdits(data: unknown, path: string): Edits {
  let edits: Edits = {};
  for (const [id, value] of Object.entries(object(data, path))) {
    const at = `${path}[${id}]`;
    if (!isEditableId(id)) throw new Error(`${at}: unknown item`);
    const edit = object(value, at);
    const optional = <T>(key: string, parse: (value: unknown, path: string) => T): T | undefined =>
      edit[key] === undefined ? undefined : parse(edit[key], `${at}.${key}`);
    edits = patchEdit(edits, id, {
      dx: optional("dx", (v, p) => between(v, -2000, 2000, p)),
      dy: optional("dy", (v, p) => between(v, -2000, 2000, p)),
      scale: optional("scale", (v, p) => between(v, 0.01, 100, p)),
      variant: optional("variant", string),
      regen: optional("regen", (v, p) => between(v, 0, 1e6, p)),
      highlight: optional("highlight", boolean),
      mark: optional("mark", (v, p) => oneOf(v, LABEL_MARKS, p)),
    });
  }
  return edits;
}

/** In pieces, because a call can only have so many arguments. */
function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function fromBase64(text: string, path: string): Uint8Array<ArrayBuffer> {
  let binary: string;
  try {
    binary = atob(text);
  } catch {
    throw new Error(`${path}: damaged picture`);
  }
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
