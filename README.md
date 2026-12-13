# MyHand

A personal tool that turns typed text (Hebrew first) into an A4 PDF in my own handwriting, editable in Notability.

**Status: Phase 0.** There is no app yet, only test PDFs that show how Notability treats PDF Ink annotations.

## Commands
Needs Node 24 (the version used so far).

```
npm install
npm run spike          # write the test PDFs to spike/out/
npm run spike:render   # draw them to PNG with pdf.js
npm test
npm run typecheck
```

Then follow [spike/CHECKLIST.md](spike/CHECKLIST.md) on the iPad.

## Test PDFs
Each ink file differs from A in one respect.

| File | What differs |
|---|---|
| A_ink_with_AP | Baseline: one annotation per pen stroke, with an appearance stream |
| B_ink_no_AP | No appearance stream |
| C_ink_per_word | One annotation per word |
| D_ink_per_glyph | One annotation per letter |
| E_flat_vector | No annotations; filled outlines in the page content |
| F_background_plus_ink | Ruled paper behind the ink |
| G_ink_outline_AP | Appearance shows pressure as varying width |
| H_ink_diagnostic | Appearance is blue, ink colour is red |

## Layout
- `src/core`: pure TypeScript, no React, DOM or storage.
- `spike`: the Phase 0 experiment.
- `tests`: Vitest.

Page coordinates are PDF points with the origin at the top left and y pointing down. Only `src/core/pdf` converts to PDF's bottom-left origin.
