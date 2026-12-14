# Transcription and scripture detection

The audio source turns the room into frames, the transcript module turns frames into timed segments, and two independent detectors turn segments into verse candidates. Rules handle spoken citations in Phase 1, on partial text as well as final text; semantic search adds paraphrases in Phase 2.

**Sermon language.** Jeremiah confirmed (2026-12-13) that sermons are preached primarily in English. The default engine is therefore English-only. Twi asides and the occasional Twi citation are expected but not the main case, so Twi citation support is a Could item ("Twi citations" below), measured on the fixture corpus before it is built.

## Audio source

1. **Capture.** `AudioSource` in the C++ sidecar opens the chosen input once (a line feed from the mixer preferred over a room mic; the church's mixer is not yet known) at 16 kHz mono, through miniaudio (WASAPI on Windows, Core Audio on macOS).
2. **VAD.** Silero VAD marks speech on each frame.
3. **Fan-out.** Frames go to every running engine: local engines inside the sidecar directly, and Node-side engines (the cloud adapter) over a local named pipe as a length-prefixed frame stream. The pipe is fed from a bounded ring buffer (about 5 s) on its own thread: when the engine worker falls behind, the oldest frames are dropped and counted in `asr.metrics`, and capture never blocks. Engines never open the device themselves, so English and Twi engines, or a local engine kept warm behind the cloud one, can run together.
4. **Level and recording.** The source reports `audio.level` (10 per second) and `audio.status` (no signal, device lost) and can record to a WAV file for the fixture corpus and replay.

Main's `sidecar-supervisor` controls the sidecar over stdio (JSON lines: `start`, `stop`, `health`, `metrics`, configuration) and restarts it within 3 s. The same channel carries `audio.status`, `audio.level` and local engine status up to main, which publishes them, so the level meter and "device lost" keep working while the engine worker is busy or restarting. The named pipe carries only frames and segments to the engine worker's `sidecar-stream`, which re-attaches after a worker restart ([ADR 0013](adr/0013-audio-status-and-frame-backpressure.md)).

## Transcription pipeline

1. **Segmenting.** A segment closes at 600 ms of silence or 8 s of speech, whichever comes first (was 12 s; shorter caps bound the wait for a final).
2. **Decode.** The default local model decodes each segment, with a 1 s overlap with the previous segment to avoid cut words. With whisper.cpp, `audio_ctx` is set from the segment length so short segments are not padded to a 30 s window.
3. **Partials.** While a segment is open, the engine emits `isFinal: false` text about every 700 ms. Partials of one segment share its `id` with a rising `revision`. They feed the console, `scripture-ref` (provisional cards) and the lyric follower.
4. **Prompting.** For Whisper-family models, the last 200 characters plus book names in the plan are passed as the initial prompt, which improves book-name recognition. The prompt is used only while listening is on (sermon and scripture items), never during songs, because Whisper can invent prompt text over music.
5. **Hallucination guard.** Segments whose no-speech probability or average log-probability show the model is guessing (thresholds set at M0b) are dropped before they reach detectors, and logged.
6. **Budget.** Real-time factor is measured with partials on and the whole app running, and reported every 5 s as `asr.metrics`.
7. **Fallback.** If the real-time factor stays above 0.8 for 30 s, the console offers a smaller model or the cloud adapter. When the cloud engine is primary, the local engine stays warm on the same frames, so a network drop switches back with no gap.

**Model choice (decided at M0b, recorded in ADR 0005).** The spike compares at least:

- whisper.cpp `small.en` and `distil-small.en` (int8, tuned `audio_ctx`);
- a model built for streaming or variable-length input through sherpa-onnx or ONNX Runtime, for example Moonshine (v2 is a streaming encoder) or a streaming Zipformer;
- a split setup if no single model fits: a small streaming model for partials and a better model for finals;
- Deepgram as a cloud baseline.

Each is measured on the reference laptop with the full app running for RTF, WER and citation latency. RTF under 0.5 is required with partials on, not for the sidecar alone. The spike also runs worship audio through each setup with the book-name prompt on and off, and counts false citations, to set the hallucination thresholds.

## Layer 1: explicit reference parser (`scripture-ref`)

A hand-written tokenizer and grammar, not regex soup, so new phrasings are one rule and one test.

1. **Normalize.** Lowercase, strip filler ("uh", "um"), turn spoken numbers into digits ("three sixteen" to 3 16, "first" to 1, "one hundred and nineteen" to 119).
2. **Book match.** Longest-match against `book_alias`, plus fuzzy match (Damerau-Levenshtein 1 for names of 5+ letters) to catch "Phillipians" or "Jon".
3. **Grammar.** Patterns such as `BOOK CH VS`, `BOOK chapter CH verse VS`, `BOOK CH verses VS to VS`, `BOOK CH VS to CH VS` (cross-chapter), `BOOK chapter CH` (whole chapter), `chapter CH` (book from context), `verse VS` (book and chapter from context), `the next verse`.
4. **Validate.** Reject references that do not exist in the selected translation's versification. Map to the canonical ref for the card, the log and dedupe.
5. **Partials and finals.** Run on every partial revision and on the final.
    - **Trailing-edge hold.** A hit in a partial is held back while its reference ends in the last two tokens and those tokens are number words ("romans eight twenty" may still become 8:28). It is emitted when a later revision adds a non-number word after it, or when about 300 ms of word timing pass with no change.
    - **Supersede per revision.** Each new revision of a segment replaces that segment's provisional detections: refs no longer found are retracted at once with reason `superseded`, not left until the final.
    - A surviving hit is a provisional detection keyed by `(segment id, canonical ref)`. The final confirms it (same id, `status: 'confirmed'`) or retracts it (`unconfirmed`). Provisional cards never auto-send.
6. **Context.** `service` in main owns the passage context and lock ([ADR 0012](adr/0012-context-owned-by-service.md)). `scripture-ref` proposes a change (`scripture.context.proposed`) from each confirmed detection, never from provisional ones; `service` applies it unless locked, also follows `live.changed` and `service.item.changed`, expires it after 10 minutes, and emits a retained `context.changed`. `scripture-ref` resolves "verse N" from its cache of `context.changed`, plus its own pending proposal until the reply arrives.
7. **Score.** Base confidence by pattern (full citation 0.95, context-resolved 0.8, fuzzy book 0.7), lowered when ASR word confidence is low. These starting values are replaced by calibrated ones before auto-send ships (see [09-testing.md](09-testing.md)).

**Twi citations (Could, after M3).** If the fixture corpus shows Twi citations often enough to matter, add Twi book names to `book_alias` (`lang` already allows it) and Twi number words to the normalizer ("Yohane ti abiɛsa nkyekyɛmu dunsia"). Recognising them also needs an engine that hears Twi; until then they are missed, and the operator searches by hand. If a citation is repeated in English and Twi, the queue's 60 s dedupe merges the two into one card.

## Layer 2: paraphrase search (`scripture-semantic`, Phase 2)

1. **Index once.** Embed every verse of one translation with `bge-small-en-v1.5` (384 dims, ONNX int8) at install time, keyed by canonical ref; also embed 2- and 3-verse windows so passages match.
2. **Query.** Every final segment, embed the last ~25 words on the engine worker's inference thread. Run vector top 20 and BM25 (FTS5, read-only connection) top 20.
3. **Fuse.** Reciprocal rank fusion, then a calibrated logistic score using both raw scores and the overlap of rare words.
4. **Gate.** Emit only when the score exceeds 0.6 and the same verse stays top for 2 consecutive windows.
5. **Rerank (optional).** Borderline hits (0.6 to 0.8) can go to a `Reranker` port: a local cross-encoder first, an LLM only if enabled.
6. **Vector fallback.** If `sqlite-vec` (still 0.1.x) causes trouble, brute-force cosine over a `Float32Array` of ~90k vectors in memory is fast enough and needs no extension.

## Queue policy

- **Listening gate.** Cards appear only while the current plan item is a `sermon` or `scripture` item, or while the operator has turned listening on by hand (`operator.listening`). During songs, announcements and other items, detections are logged for evals but not shown.
- Dedupe: the same canonical ref within 60 s merges into one card and raises its confidence. A provisional card and its confirmation are one card.
- Rank by confidence, then recency. Show at most 6 cards. Provisional cards are marked.
- Each card holds the resolved verse text, already paginated by the layout renderer, so Go needs no further lookup or layout.
- Auto-send is off by default. When on, only confirmed `verse.explicit` above the calibrated 0.9 threshold qualifies in Phase 1, and only while the current item is a `sermon` item, never while blackout or clear is on, and never within 5 s of a manual Go or page change; semantic hits never auto-send until evals show precision above 95% with its confidence interval.

---

[← 05-event-bus.md](05-event-bus.md) · [Index](README.md) · [07-lyrics-and-twi.md →](07-lyrics-and-twi.md)
