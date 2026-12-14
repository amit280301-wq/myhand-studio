# MyHand Studio

A web app that turns typed Hebrew, English and math into A4 PDFs in your own handwriting. It runs entirely in the browser. See [SPEC.md](SPEC.md) for the plan.

**Status: Phase 7.** All three tabs work: "הכתב שלי" (handwriting), "יצירת מסמך" (questions cut from a PDF or pasted, answers, page style) and "סטודיו" (editing on the page, export).

## Commands
Needs Node 24.

```
npm install
npm run dev         # start the app
npm run build       # type-check and build to dist/
npm run preview     # serve the build
npm test
npm run typecheck
```

## Hosting
`npm run build`, then serve `dist/` from any static host. Asset paths are relative (`base: "./"`), so it works from the root of a site or from any folder, with no server code or rewrite rules.

- Use HTTPS (or `localhost`): the app needs a secure context. Opening `index.html` from disk does not work.
- The host must serve `.mjs` as JavaScript (the PDF reader's worker).
- Handwriting and documents stay in each visitor's own browser; nothing is uploaded.
- `tests/publicBuild.test.ts` keeps personal files out of `src/` and `public/`.

## Adding handwriting
Until there is a profile, a built-in demo handwriting is used. It is not saved, and the first character you add starts a profile of your own.

- **Draw:** choose a character and write it 5 times with a pen, finger or mouse.
- **Calibration sheet:** download the PDF, fill it in on the iPad or on paper, upload the PDF, scan or photo, then review what was read.

Profiles are stored in this browser only (IndexedDB). Use "ייצוא JSON" for one profile, or "גיבוי / ייצוא הכל" in the header for all profiles, page styles and documents.

Each site address has its own storage. To move from a local copy to the public site, export a full backup there and choose "כבר יש לי פרופיל" (or "שחזור מגיבוי") here; a single-profile JSON works too. New visitors get a short guide, which "איך מתחילים?" reopens.

## Layout
- `src/core`: pure TypeScript, no React, DOM or storage.
  - `handwriting`: profiles, variants, calibration sheets, extraction, demo handwriting.
  - `geometry`, `random`, `pdf`: shared helpers.
  - `layout`: text to Scene. Items have stable ids (`itemId.ts`); edits made in the studio are stored by id (`edits.ts`).
  - `document`: the document model, page breaks, moving edits along when the text changes, workspace backup.
- `src/infra`: IndexedDB and reading PDF/image files.
- `src/ui`: React.
- `tests`: Vitest.
- `archive/phase0-notability-spike`: the dropped Notability ink experiment (`npm run spike`).

Glyph units: 1 is the x-height, the baseline is y = 0, y points down. Page coordinates are PDF points from the top left; only PDF-writing code converts to PDF's bottom-left origin.
