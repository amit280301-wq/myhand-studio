# MyHand Studio — SPEC

Single-user, local-first web app that turns typed Hebrew + English + LaTeX math into A4 PDFs rendered in the owner's own handwriting (vector strokes), laid out like his real homework submissions.

## Approved decisions (do NOT ask again)
1. Handwriting source: **Mostly iPad** — Apple Pencil / Notability vector PDFs + iPad/canvas calibration sheets.
2. Main editing device: **PC** — desktop mouse & keyboard first; iPad only for filling calibration sheets / drawing samples.
3. Page style learning: **Measure, user confirms** — auto-measure margins, line spacing, indents, blocks; user reviews/confirms labels before saving.

## Scope changes from Phase 0
- Notability editable PDF Ink annotations are dropped. `spike/` → `archive/phase0-notability-spike/` (archive, don't delete).
- React + Vite + TypeScript (strict). IndexedDB persistence + JSON backup/restore. No backend.
- **No TTF/OTF font as the core engine.** Glyphs are vector strokes (point arrays + pressure), rendered with `perfect-freehand`.

## Reference style (from samples/real-assignments/, gitignored, local only)
Real submissions are iPad Quartz PDFs: A4 portrait, light ruled paper, mostly blue ink, RTL Hebrew with inline numbers/math, section labels like "א." / "ב." (sometimes circled/underlined), yellow highlighter on key terms/results, question images/screenshots pasted between answers. Target this look.

## Architecture
- `src/core/` — pure TS (no DOM/React/storage). Engines:
  1. **handwriting/** — Stroke/Glyph/Variant/Profile model, normalisation, seeded non-repeating variant selector, calibration-sheet layout + PDF (`pdf-lib`), grid-cell glyph extraction from vector/raster input, profile JSON (versioned) import/export, coverage + missing-glyph report.
  2. **layout/** — `bidi-js` Unicode bidi (Hebrew RTL, LTR English/numbers/math), word wrapping, paragraphs, numbered sections, page breaks, deterministic PRNG jitter (size, rotation/slant, baseline drift, word spacing, stroke width, ink intensity). Produces one **Scene** (pages → items with glyph strokes + transforms + images + backgrounds).
  3. **style/** — reference-page measurement (margins, line pitch, indents, blocks) → editable PageStyle presets.
  4. **export/** — Scene → vector A4 PDF (`pdf-lib`) and PNG. Preview and export consume the same Scene.
  5. (Phase 4) **math/** — LaTeX → 2D box layout (fractions, sub/sup, sums, matrices) → glyph strokes.
- `src/ui/` — React. Persistence adapters (IndexedDB) live in `src/ui/storage/` or `src/infra/`, not core.

## Product areas (3 tabs, RTL Hebrew-friendly UI)
1. **My Handwriting** — capture pad (mouse/touch/Pencil, pressure), character picker (Hebrew 22 + 5 finals, English a–z A–Z, digits, punctuation, math symbols, Greek), 5+ variants per char, printable/iPad calibration sheet generator, PDF/image upload → glyph extraction → review/correct UI, multiple profiles, partial-profile warnings, export/import JSON. Starter demo profile on first load so the app works immediately; clearly replaceable by real strokes.
2. **Create Document** — question image/PDF upload (crop, place at top, stays an image), answer editor (Hebrew/English/mixed, numbered sections, `$...$` math), page settings: A4, background blank/ruled/grid/custom, ink colour, margins, glyph size, line/paragraph spacing, page-style presets (learned from reference PDFs, user confirms).
3. **Document Studio** — live A4 preview from the shared Scene, variation controls with seed, select word/glyph/block to move/resize/swap variant/regenerate, multi-page, PDF + PNG export.

## Phases
- P0+1: archive spike, scaffold app shell, Handwriting Profile Engine + UI.
- P2: layout engine + bidi + variation + live preview.
- P3: style learning, question upload/crop, answer editor, multi-page composition, PDF/PNG export.
- P4: structured LaTeX math engine. P5: advanced Studio editing. P6: visual tuning vs real iPad PDFs + GitHub push.
