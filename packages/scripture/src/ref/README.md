# scripture/ref

**Pure module:** may import only `contracts` and `kernel` (no Node built-ins, Electron or native modules). Enforced by `dependency-cruiser`.

Import it as `@sanctuary-cast/scripture/ref`; deep imports are blocked.

The explicit reference parser (layer 1 in [docs/06](../../../../docs/06-transcription-and-scripture.md)) and the passage-context cache. Step 2 builds the parser; the detector that wires it to the bus (partials, supersede, `detection.found`) is step 15.

- **Factory:** `createRefParser({ books, aliases, scheme, verseMap })`. The tables come from `scripture/data` (or the store, later) through the composition root. `parse(text, { context, wordConfidence })` returns every reference in the text as a `RefHit`: canonical and local ref, pattern, confidence, `fromContext`, the source words it covers, and `held` for the trailing-edge hold.
- **Pipeline:** `tokens.ts` (normalize, number words, written refs) → `books.ts` (longest alias match, numbered books, fuzzy match) → `numbers.ts` (every reading of a run of number words, with a cost) → `parse.ts` (grammar, validation against the scheme, canonical mapping, confidence).
- **Context:** `createContextCache()` keeps the last `context.changed` plus our own pending proposal and expires it after 10 minutes. `service` owns the context and lock (ADR 0012).
- **Emits / consumes:** nothing yet; the step 15 detector emits `detection.found`, `detection.retracted` and `scripture.context.proposed`.

Golden tests and the report: `tools/eval/ref-golden.test.ts`, `pnpm eval:ref`.
