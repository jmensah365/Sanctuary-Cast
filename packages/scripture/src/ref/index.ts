// Public entry point of scripture/ref: the explicit reference parser and the passage-context
// cache. Pure: the book, alias and versification tables are handed in (scripture/data).
export {
  BASE_CONFIDENCE,
  createRefParser,
  type ParseOptions,
  type RefHit,
  type RefParser,
  type RefParserConfig,
  type RefPattern,
} from './parse.ts';
export {
  CONTEXT_EXPIRY_MS,
  createContextCache,
  type ContextCache,
  type ContextChanged,
} from './context.ts';
export { tokenize, numberWord, type Token, type NumPrim } from './tokens.ts';
export { readOne, readings } from './numbers.ts';
export { editDistance } from './books.ts';
