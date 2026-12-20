// Public entry point of @sanctuary-cast/test-fixtures: the fixture corpus and its loader.
// Node only (reads files); used by tests and tools/eval, never shipped in the app.
export * from './load.ts';
export { parseRef, formatRef, refProblem } from './refs.ts';
export { parseCsv } from './csv.ts';
