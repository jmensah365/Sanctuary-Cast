// The passage context as scripture-ref sees it. `service` owns the context and the lock
// (ADR 0012); scripture-ref keeps a cache of the last `context.changed`, plus its own pending
// proposal until service answers, and uses it to resolve "verse 29" or "the next verse".
import type { VerseRef } from '@sanctuary-cast/contracts';

/** docs/06: the context expires 10 minutes after it was last set. */
export const CONTEXT_EXPIRY_MS = 10 * 60 * 1000;

export interface ContextChanged {
  /** The passage, canonical; null when cleared. */
  ref: VerseRef | null;
  locked: boolean;
  /** When the passage was set (ms, same clock as the `nowMs` passed to `current`). */
  atMs: number;
}

export interface ContextCache {
  /** A `context.changed` from service. Replaces any pending proposal. */
  observe(e: ContextChanged): void;
  /** Our own proposal from a confirmed detection; used until service answers. Ignored while locked. */
  propose(ref: VerseRef, atMs: number): void;
  /** The passage to resolve against now, or null if none or expired. */
  current(nowMs: number): VerseRef | null;
}

export function createContextCache(expiryMs = CONTEXT_EXPIRY_MS): ContextCache {
  let observed: ContextChanged | null = null;
  let pending: { ref: VerseRef; atMs: number } | null = null;
  return {
    observe(e) {
      observed = e;
      pending = null;
    },
    propose(ref, atMs) {
      if (observed?.locked) return;
      pending = { ref, atMs };
    },
    current(nowMs) {
      if (observed?.locked) return observed.ref;
      const latest =
        pending && (!observed || pending.atMs >= observed.atMs)
          ? pending
          : observed && observed.ref
            ? { ref: observed.ref, atMs: observed.atMs }
            : null;
      if (!latest || nowMs - latest.atMs > expiryMs) return null;
      return latest.ref;
    },
  };
}
