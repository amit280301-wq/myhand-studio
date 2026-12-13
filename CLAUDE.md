# CLAUDE.md — working rules for MyHand Studio

Read SPEC.md first. Decisions listed there are final; never ask about them again.

## Rules
- Be concise. No long explanations, no restating the task. Report: what changed, test count, any open issue.
- Work only on the phase you were given. Don't start later phases.
- TypeScript strict (no `any` unless justified). `src/core/` = pure TS, no DOM/React/IndexedDB; `src/ui/` = React.
- Small modules, one responsibility each. Vitest unit tests for every core module (in `tests/` or next to code as `*.test.ts`).
- Deterministic: all randomness through the seeded PRNG in core.
- Coordinates: PDF points, origin top-left, y down. Only export code converts to PDF bottom-left.
- UI text in Hebrew (with English where natural); layout `dir="rtl"`; must look clean at 1280×800.
- Don't read or commit `samples/real-assignments/` contents into the repo (gitignored, local reference only). You may read them to measure style.
- Before reporting a phase done, ALWAYS run: `npm run typecheck && npm test && npm run build` and fix until green.
- Commit at the end of each phase: `git add -A && git commit -m "Phase N: ..."`.
