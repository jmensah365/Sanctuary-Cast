// Versification schemes and verse_map rows.
//
// Every translation the app ships (KJV, ASV, WEB, BSB) and NKJV number the Protestant canon the
// English (KJV) way, so they all use the `kjv` scheme for now and need no verse_map rows. The few
// known differences (3 John 14/15, Revelation 12:18 / 13:1, verses some translations leave out)
// are checked against the real source files when they are imported at step 6 (verified: false in
// test-fixtures/data/versification/cases.json), and get their own scheme then if they differ.
import type { VerseMapRow, VersificationScheme } from '@sanctuary-cast/contracts';
import { KJV_VERSES } from './kjv-verses.ts';

export const KJV_SCHEME: VersificationScheme = { id: 'kjv', verses: KJV_VERSES };

export const SCHEMES: Readonly<Record<string, VersificationScheme>> = { kjv: KJV_SCHEME };

/** Which scheme each shipped (or licensed) translation uses. */
export const TRANSLATION_SCHEMES: Readonly<Record<string, string>> = {
  KJV: 'kjv',
  ASV: 'kjv',
  WEB: 'kjv',
  BSB: 'kjv',
  NKJV: 'kjv',
};

/** Rows that differ from the canonical scheme. None yet: every shipped scheme is `kjv`. */
export const VERSE_MAP: readonly VerseMapRow[] = [];
