import { readFileSync } from 'node:fs';
import type { VerseId } from '@sanctuary-cast/contracts';
export const load = (p: string): VerseId => readFileSync(p, 'utf8');
