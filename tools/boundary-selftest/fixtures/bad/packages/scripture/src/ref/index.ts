// VIOLATION pure-module-only-core, no-cross-package-relative: a pure parser reaching into the store
import { load } from '../../../store/src/index.ts';
export const parse = (s: string): string => load(s);
