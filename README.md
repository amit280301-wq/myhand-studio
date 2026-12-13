# MyHand Studio

A local, single-user web app that turns typed Hebrew, English and math into A4 PDFs in my own handwriting. See [SPEC.md](SPEC.md) for the plan.

**Status: Phase 1.** The "הכתב שלי" tab works; "יצירת מסמך" and "סטודיו" are placeholders.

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

## Adding handwriting
- **Draw:** choose a character and write it 5 times with a pen, finger or mouse.
- **Calibration sheet:** download the PDF, fill it in on the iPad or on paper, upload the PDF, scan or photo, then review what was read.

Profiles are stored in this browser only (IndexedDB). Use "ייצוא JSON" for backups.

## Layout
- `src/core`: pure TypeScript, no React, DOM or storage.
  - `handwriting`: profiles, variants, calibration sheets, extraction, demo handwriting.
  - `geometry`, `random`, `pdf`: shared helpers.
- `src/infra`: IndexedDB and reading PDF/image files.
- `src/ui`: React.
- `tests`: Vitest.
- `archive/phase0-notability-spike`: the dropped Notability ink experiment (`npm run spike`).

Glyph units: 1 is the x-height, the baseline is y = 0, y points down. Page coordinates are PDF points from the top left; only PDF-writing code converts to PDF's bottom-left origin.
