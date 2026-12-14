import type { VerseId } from '@sanctuary-cast/contracts';
import { id } from '@sanctuary-cast/kernel';
import { twice } from './helper.ts';
export const parse = (v: VerseId): string => `${id(v)}${twice(1)}`;
