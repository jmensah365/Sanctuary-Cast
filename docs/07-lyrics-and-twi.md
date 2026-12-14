# Lyric following and the Twi path

Songs arrive in two stages. **Manual songs (M4b)** gives the church a song library, arrangements and arrow-key control in the MVP period, so this app can replace the current presentation tool. **Lyric following (M8, M9)** then adds automatic line tracking. Lyric following is a closed-set matching problem: find which library song is being sung and which line the singers are on. English and Twi share one pipeline and differ only in the ASR engine and the normalizer, so Twi is a plug-in, not a fork.

## Pipeline (shared)

1. **Language routing.** The service item's song sets the expected language. With no song selected, both engines can run on the same audio frames and the stronger match wins. Mixed songs (`lang = mixed`) run both engines and score each line with the normalizer of that line's own `lang`.
2. **Normalize.** The line language's `Normalizer` turns ASR text and library lines into the same form (`norm`) and a phonetic key (`phon`). Library lines are normalized at save time and stamped with `normalizer_version`; when the normalizer changes (the Twi rules will, after the M0c recordings), lines are re-normalized on upgrade.
3. **Identify (when no song is locked).** Character 3-gram TF-IDF over all lines in the library, scored on the last ~15 s of transcript, top 5 songs. Emit a `song` detection when the top song leads the next by a set margin for two windows. The operator confirms.
4. **Follow (song known).** A small state machine walks the song's arrangement. Its state is `(sectionKey, lineOrd)`. Each new partial or final is scored against the current line, the next 2 lines and the first line of every section. Moving forward is cheap; jumping to a chorus is allowed; going back needs a strong score.
5. **Advance.** Emit `lyrics.position` when the next line's score beats the current one by a margin. The output shows the line pair or the section, per theme.
6. **Override.** Operator arrow keys, section hotkeys (V1, C, B) and a lock always win. A manual move resets the follower's state to that spot.

Repeated choruses are handled by the arrangement: "C" after "V2" is the second chorus even though the text is the same, so the follower predicts the right next section.

**Replay.** The follower consumes partials, so the transcript module logs every partial at the source (before any coalescing for renderers). A replay feeds exactly the same partials and finals, which keeps FR-30's determinism testable.

**Stable addresses.** Positions, live content and logs use `{ songId, revision, sectionKey, lineOrd }` ([04-data-model.md](04-data-model.md)). Editing a song creates a new revision; a service in progress keeps the revision it started with.

```ts
// packages/lyrics/core
export interface Normalizer {
  lang: LangCode;
  version: number;                  // stored with norm/phon; bump re-normalizes the library
  norm(text: string): string;       // for text matching
  phon(text: string): string;       // for sound-alike matching
  tokens(text: string): string[];
}
export interface LineFollower {
  load(song: Song, arrangement: Arrangement): void;
  push(seg: TranscriptSegment): SongPosition | null;   // pure, deterministic
  jump(pos: SongPosition): void;                       // operator override
}
export type LineScore = (heard: string, line: SongLine, n: Normalizer) => number;
// default: 0.6 * token-set ratio on norm + 0.4 * Levenshtein ratio on phon
```

## Twi-specific pieces (`lyrics/twi`, Twi engines in `asr`)

- **Language codes.** One closed enum everywhere: `twi-asante`, `twi-akuapem`, `fante` (plus `en`, and `mixed` for songs). Adapters map these to each model's own codes. "Akan" covers all three, so it is never used as a code; where people at the church say "Akan" for Akuapem, the UI label says "Akuapem".
- **Unicode.** Every normalizer first applies Unicode NFD, so tone marks and other combining marks are separate characters, then removes them, then folds case. Stored display text is kept in NFC so it renders correctly.
- **Normalizer rules.** Fold `ɛ` to `e` and `ɔ` to `o` (people type both), drop tone and diacritic marks, collapse apostrophes and hyphens, unify common spelling variants, and lowercase. The variant tables per dialect (Asante, Akuapem and Fante, all three sung at the church) are data in `normalizer_variant`, versioned with the normalizer, not code.
- **Phonetic key.** Map digraphs that ASR output often swaps (`ky`/`gy`, `hw`, `tw`, `ny`) to single symbols, collapse doubled vowels, drop final vowels before a vowel. Tuned on real recordings, not guessed.
- **ASR adapter.** One `AsrEngine` per candidate model, consuming the shared frame stream. Candidates from the Twi note: KASA-42, Khaya DONDO (int8 ONNX), Kasanoma (for English and Twi code-switching), and wav2vec2 Akan. The Khaya cloud SDK (Akuapem Twi, Asante Twi and Fante) is a fallback adapter and may be the fastest way to get Fante working, since cloud services are allowed when they make the feature more reliable. Production engines run in the C++ sidecar (ONNX Runtime) or as cloud adapters; Python runs only in `tools/eval`.
- **Fonts.** Themes must cover ɛ, ɔ, Ɛ, Ɔ and combining tone marks; the theme editor checks glyph coverage against the song library ([08-output-and-integrations.md](08-output-and-integrations.md)).
- **Library entry.** A paste box splits a whole song into sections on blank lines and detects labels ("Chorus", "Nnyeso", "V1"). Normalization runs on save so matching is instant on Sunday. This ships in M4b.
- **Twi Bible.** Out of scope until a license from the publisher (likely the Bible Society of Ghana) is in hand. The schema already supports it via `translation.lang` and Twi `book_alias` rows.

## Go/no-go test before any Twi following code

- [ ] Record two or three real services with Twi worship (mixer feed, plus room mic), using the app's own `AudioSource` recording once M2 is done
- [ ] Hand-label which song and line is sung at each moment (a simple CSV of timestamps)
- [ ] Run KASA-42, DONDO, Kasanoma and the Khaya cloud API on the recordings with `tools/eval`
- [ ] Prototype the identify step against a 50 to 200 song set and measure top-1 song accuracy
- [ ] Decide: build in Phase 3 if the right song is found within 20 s in most cases, otherwise keep Twi as manual-only with fast search (manual songs from M4b already cover this)

The last threshold is a proposed starting point; set the real bar after hearing the recordings.

---

[← 06-transcription-and-scripture.md](06-transcription-and-scripture.md) · [Index](README.md) · [08-output-and-integrations.md →](08-output-and-integrations.md)
