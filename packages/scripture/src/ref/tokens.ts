// Normalizer and tokenizer: lowercase, strip filler words and punctuation, split written
// references ("3:16", "1.18", "46:1-3"), and tag number words.

/** Number primitive classes. U 1-9, Z zero/oh, T 10-19, D 20-90, H hundred, N a written number. */
export type NumClass = 'U' | 'Z' | 'T' | 'D' | 'H' | 'N';

export interface NumPrim {
  cls: NumClass;
  value: number;
  /** An ordinal word: "third", "nineteenth", "1st". */
  ordinal: boolean;
}

export interface Token {
  /** Normalized text: a lowercase word, a digit string, ":" or "|" (a sentence boundary). */
  t: string;
  /** Index of the source word (whitespace-separated) this token came from. */
  word: number;
  num?: NumPrim;
  /** Written with digits (so "Jon 2:9" can be told from a spoken "jon three"). */
  digits?: boolean;
}

const UNITS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};
const TEENS: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fourty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const ORD_UNITS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
};
const ORD_TEENS: Record<string, number> = {
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
  thirteenth: 13,
  fourteenth: 14,
  fifteenth: 15,
  sixteenth: 16,
  seventeenth: 17,
  eighteenth: 18,
  nineteenth: 19,
};
const ORD_TENS: Record<string, number> = {
  twentieth: 20,
  thirtieth: 30,
  fortieth: 40,
  fiftieth: 50,
  sixtieth: 60,
  seventieth: 70,
  eightieth: 80,
  ninetieth: 90,
};

const FILLERS = new Set(['uh', 'um', 'umm', 'uhm', 'er', 'erm', 'ah', 'eh', 'hmm', 'mm']);

/** The number primitive a word stands for, if any. */
export function numberWord(w: string): NumPrim | undefined {
  const plain = (cls: NumClass, value: number, ordinal = false): NumPrim => ({
    cls,
    value,
    ordinal,
  });
  if (w in UNITS) return plain('U', UNITS[w] ?? 0);
  if (w in TEENS) return plain('T', TEENS[w] ?? 0);
  if (w in TENS) return plain('D', TENS[w] ?? 0);
  if (w === 'hundred') return plain('H', 100);
  if (w === 'hundredth') return plain('H', 100, true);
  if (w === 'zero' || w === 'oh' || w === 'o') return plain('Z', 0);
  if (w in ORD_UNITS) return plain('U', ORD_UNITS[w] ?? 0, true);
  if (w in ORD_TEENS) return plain('T', ORD_TEENS[w] ?? 0, true);
  if (w in ORD_TENS) return plain('D', ORD_TENS[w] ?? 0, true);
  const ord = /^(\d+)(st|nd|rd|th)$/.exec(w);
  if (ord) return plain('N', Number(ord[1]), true);
  if (/^\d+$/.test(w)) return plain('N', Number(w));
  return undefined;
}

/** Splits one source word into tokens. */
function splitWord(raw: string, word: number, out: Token[]): void {
  // Curly quotes and dashes to plain ones; possessive 's dropped ("daniel's" -> "daniel").
  const s = raw
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/'s\b/g, '');
  const re = /\d+(?:st|nd|rd|th)?|[a-z]+(?:'[a-z]+)?|[:.\-,;!?]/g;
  const parts = s.match(re) ?? [];
  parts.forEach((p, i) => {
    const prev = parts[i - 1];
    const next = parts[i + 1];
    const between =
      prev !== undefined && next !== undefined && /^\d/.test(prev) && /^\d/.test(next);
    if (p === ':' || (p === '.' && between)) {
      out.push({ t: ':', word });
    } else if (p === '-') {
      if (between) out.push({ t: 'to', word });
    } else if (p === '.' || p === ';' || p === '!' || p === '?') {
      out.push({ t: '|', word });
    } else if (p === ',') {
      // Commas carry no meaning in "Isaiah 7, 14" or "John 14, verse 13".
    } else if (!FILLERS.has(p)) {
      const num = numberWord(p);
      const digits = /^\d/.test(p);
      out.push({ t: p, word, ...(num ? { num } : {}), ...(digits ? { digits } : {}) });
    }
  });
}

/** Normalizes and tokenizes a transcript segment. */
export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  // A hyphen between letters joins words ("twenty-eight"); between digits it is a range.
  text
    .split(/\s+/)
    .filter(Boolean)
    .forEach((w, i) => splitWord(w.replace(/([a-z])-(?=[a-z])/gi, '$1 '), i, out));
  return out;
}
