// The book_alias table: spoken names, variants, common mis-hearings and written abbreviations.
// Lowercase words separated by single spaces. Numbered books (1 Corinthians) are listed by their
// base name with an ordinal; the parser accepts any spoken or written form of the number in front
// ("first", "1st", "one", "1", "I", "the first book of").
import type { BookAlias, BookId } from '@sanctuary-cast/contracts';

interface Entry {
  name: string[];
  variant?: string[];
  misheard?: string[];
  abbrev?: string[];
  ordinal?: 1 | 2 | 3;
}

const TABLE: Partial<Record<BookId, Entry>> & Record<string, Entry> = {
  GEN: { name: ['genesis'], misheard: ['genisis', 'jenesis'], abbrev: ['gen', 'gn'] },
  EXO: { name: ['exodus'], misheard: ['exodos'], abbrev: ['ex', 'exod', 'exo'] },
  LEV: { name: ['leviticus'], misheard: ['leviticles'], abbrev: ['lev', 'lv'] },
  NUM: { name: ['numbers'], abbrev: ['num', 'numb'] },
  DEU: {
    name: ['deuteronomy'],
    misheard: ['duteronomy', 'deuteronomi', 'deutoronomy'],
    abbrev: ['deut', 'dt', 'deu'],
  },
  JOS: { name: ['joshua'], abbrev: ['josh', 'jos'] },
  JDG: { name: ['judges'], abbrev: ['judg', 'jdg', 'jgs'] },
  RUT: { name: ['ruth'], abbrev: ['rth'] },
  '1SA': { name: ['samuel'], ordinal: 1, abbrev: ['sam'] },
  '2SA': { name: ['samuel'], ordinal: 2, abbrev: ['sam'] },
  '1KI': { name: ['kings'], ordinal: 1, variant: ['king'], abbrev: ['kgs', 'kin'] },
  '2KI': { name: ['kings'], ordinal: 2, variant: ['king'], abbrev: ['kgs', 'kin'] },
  '1CH': { name: ['chronicles'], ordinal: 1, variant: ['chronicle'], abbrev: ['chr', 'chron'] },
  '2CH': { name: ['chronicles'], ordinal: 2, variant: ['chronicle'], abbrev: ['chr', 'chron'] },
  EZR: { name: ['ezra'], abbrev: ['ezr'] },
  NEH: { name: ['nehemiah'], misheard: ['nehemia'], abbrev: ['neh'] },
  EST: { name: ['esther'], abbrev: ['esth', 'est'] },
  JOB: { name: ['job'], abbrev: ['jb'] },
  PSA: {
    name: ['psalms'],
    variant: ['psalm', 'the psalms', 'book of psalms'],
    misheard: ['palms', 'psalmist', 'sams'],
    abbrev: ['ps', 'psa', 'pss', 'psm'],
  },
  PRO: { name: ['proverbs'], variant: ['proverb'], abbrev: ['prov', 'prv', 'pro'] },
  ECC: {
    name: ['ecclesiastes'],
    misheard: ['ecclesiastics', 'ecclesiastis', 'ecclesiasties'],
    abbrev: ['eccl', 'eccles', 'ecc', 'qoh'],
  },
  SNG: {
    name: ['song of solomon'],
    variant: ['song of songs', 'songs of solomon', 'song of song', 'canticles'],
    abbrev: ['song', 'sos', 'sng'],
  },
  ISA: { name: ['isaiah'], misheard: ['isiah', 'isaih', 'isaya'], abbrev: ['isa'] },
  JER: { name: ['jeremiah'], misheard: ['jeremia'], abbrev: ['jer'] },
  LAM: { name: ['lamentations'], variant: ['lamentation'], abbrev: ['lam'] },
  EZK: { name: ['ezekiel'], misheard: ['ezekial', 'ezikiel'], abbrev: ['ezek', 'eze', 'ezk'] },
  DAN: { name: ['daniel'], abbrev: ['dan'] },
  HOS: { name: ['hosea'], abbrev: ['hos'] },
  JOL: { name: ['joel'] },
  AMO: { name: ['amos'], abbrev: ['amo'] },
  OBA: { name: ['obadiah'], abbrev: ['obad', 'oba'] },
  JON: { name: ['jonah'], abbrev: ['jon', 'jnh'] },
  MIC: { name: ['micah'], abbrev: ['mic'] },
  NAM: { name: ['nahum'], abbrev: ['nah'] },
  HAB: { name: ['habakkuk'], misheard: ['habbakuk', 'habakuk', 'habbakkuk'], abbrev: ['hab'] },
  ZEP: { name: ['zephaniah'], abbrev: ['zeph', 'zep'] },
  HAG: { name: ['haggai'], misheard: ['hagai'], abbrev: ['hag'] },
  ZEC: {
    name: ['zechariah'],
    misheard: ['zachariah', 'zecharia', 'zacharia'],
    abbrev: ['zech', 'zec'],
  },
  MAL: { name: ['malachi'], misheard: ['malachai'], abbrev: ['mal'] },
  MAT: { name: ['matthew'], variant: ['matthews'], misheard: ['mathew'], abbrev: ['matt', 'mt'] },
  MRK: { name: ['mark'], variant: ['marks'], abbrev: ['mk', 'mrk'] },
  LUK: { name: ['luke'], variant: ['lukes'], abbrev: ['lk', 'luk'] },
  JHN: {
    name: ['john'],
    variant: ['johns'],
    misheard: ['jon'],
    abbrev: ['jn', 'jhn', 'joh'],
  },
  ACT: {
    name: ['acts'],
    variant: ['acts of the apostles', 'the acts of the apostles'],
  },
  ROM: {
    name: ['romans'],
    variant: ['roman'],
    misheard: ['romance', 'romens'],
    abbrev: ['rom', 'rm'],
  },
  '1CO': {
    name: ['corinthians'],
    ordinal: 1,
    variant: ['corinthian'],
    misheard: ['corinthans'],
    abbrev: ['cor'],
  },
  '2CO': {
    name: ['corinthians'],
    ordinal: 2,
    variant: ['corinthian'],
    misheard: ['corinthans'],
    abbrev: ['cor'],
  },
  GAL: {
    name: ['galatians'],
    variant: ['galatian'],
    misheard: ['galations', 'galacians'],
    abbrev: ['gal'],
  },
  EPH: {
    name: ['ephesians'],
    variant: ['ephesian'],
    misheard: ['ephesions'],
    abbrev: ['eph', 'ephes'],
  },
  PHP: {
    name: ['philippians'],
    variant: ['philippian'],
    misheard: ['phillipians', 'philipians', 'phillippians', 'philippines'],
    abbrev: ['phil', 'php'],
  },
  COL: {
    name: ['colossians'],
    variant: ['colossian'],
    misheard: ['collosians', 'colosians'],
    abbrev: ['col'],
  },
  '1TH': {
    name: ['thessalonians'],
    ordinal: 1,
    variant: ['thessalonian'],
    abbrev: ['thess', 'thes'],
  },
  '2TH': {
    name: ['thessalonians'],
    ordinal: 2,
    variant: ['thessalonian'],
    abbrev: ['thess', 'thes'],
  },
  '1TI': { name: ['timothy'], ordinal: 1, abbrev: ['tim'] },
  '2TI': { name: ['timothy'], ordinal: 2, abbrev: ['tim'] },
  TIT: { name: ['titus'], abbrev: ['tit'] },
  PHM: { name: ['philemon'], abbrev: ['philem', 'phlm', 'phm'] },
  HEB: { name: ['hebrews'], variant: ['hebrew'], abbrev: ['heb'] },
  JAS: { name: ['james'], abbrev: ['jas', 'jm'] },
  '1PE': { name: ['peter'], ordinal: 1, abbrev: ['pet'] },
  '2PE': { name: ['peter'], ordinal: 2, abbrev: ['pet'] },
  '1JN': { name: ['john'], ordinal: 1, abbrev: ['jn', 'jhn', 'joh'] },
  '2JN': { name: ['john'], ordinal: 2, abbrev: ['jn', 'jhn', 'joh'] },
  '3JN': { name: ['john'], ordinal: 3, abbrev: ['jn', 'jhn', 'joh'] },
  JUD: { name: ['jude'], abbrev: ['jud'] },
  REV: {
    name: ['revelation'],
    variant: ['revelations', 'the revelation', 'revelation of john'],
    abbrev: ['rev'],
  },
};

export const BOOK_ALIASES: readonly BookAlias[] = Object.entries(TABLE).flatMap(([book, e]) => {
  const rows = (kind: BookAlias['kind'], list: string[] = []): BookAlias[] =>
    list.map((alias) => ({
      alias,
      book: book as BookId,
      lang: 'en',
      kind,
      ...(e.ordinal ? { ordinal: e.ordinal } : {}),
    }));
  return [
    ...rows('name', e.name),
    ...rows('variant', e.variant),
    ...rows('misheard', e.misheard),
    ...rows('abbrev', e.abbrev),
  ];
});
