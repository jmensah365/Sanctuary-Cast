# Architecture review: gaps, limits and risks

An independent review of the design spec (README, 00 to 14, ADRs 0001 to 0004) as of 2026-12-13, against the agreed context: Windows only first, one church, offline preferred with cloud allowed, Twi worship in Asante, Akuapem and Fante, one 8 GB reference laptop.

**Status (2026-12-13).** Every finding has been worked into the spec, and all 30 are addressed. Some items carry a later decision (M0b model, NDI library at M10, Supabase tier at M12, NKJV terms), noted in the status line of each. Each finding below has a status line with links to the changed docs.

**Overall verdict.** The spec is strong on modularity, testability and operator safety (approval by default, replayable pipelines, licensing as data). Its weak spots are where it meets real time and real failure: the process layout puts the projector's control path behind CPU-heavy work, live state is lost on a crash, the ASR design will struggle to hit its own latency and speed targets, and the data model assumes one versification and stable song IDs. None of this needs a rewrite. Most fixes are changes to 01, 04, 05 and 06 before step 5 of the build plan starts.

Severity scale: **Critical** (likely to break a live service or the MVP gate), **High** (will cost real rework if not fixed before the affected step), **Medium** (fix before the relevant milestone), **Low** (tidy-up).

## Summary

| # | Severity | Area | Finding | Fix before | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Critical | Architecture | Projector control path (Go, blackout) runs through the same worker as heavy detection | Step 5 | Addressed |
| 2 | Critical | Architecture | Live state lives only in memory; a crash or restart blanks the screen mid-service | Step 9 | Addressed |
| 3 | Critical | Transcription | A citation is not seen until the segment closes (up to 12 s), so p90 under 2.5 s is not reachable as designed | Step 3 | Addressed |
| 4 | High | Transcription | Partial decoding plus Whisper's fixed 30 s window threatens RTF under 0.5 on a 2018 4-core CPU | Step 3 | Addressed (result pending M0b) |
| 5 | High | Architecture | SQLite (synchronous `better-sqlite3`) and the bus share Electron main; the engine needs store access across a process with no RPC contract | Step 5 | Addressed |
| 6 | High | Contracts | Audio capture is inside the ASR sidecar, so the cloud adapter and a second (Twi) engine have no audio source | Step 12 | Addressed |
| 7 | Low (was High) | Product | Sermons are mainly English (confirmed 2026-12-13); occasional Twi phrases may still trip ASR | Step 1 | Addressed |
| 8 | High | Data model | One shared versification table; translations differ (omitted verses, Psalm titles, Malachi 4) | Step 6 | Addressed |
| 9 | High | Data model | Song line IDs are not stable across edits, which breaks `LiveContent`, `session_log` and replay | M8 | Addressed |
| 10 | High | Contracts | Bus has no "current state" for late joiners (OBS source, reloaded output, restarted worker) | Step 5 | Addressed |
| 11 | Medium | Contracts | Event catalogue is incomplete, events are unversioned, `Detection` is not a discriminated union, `Detector` is sync but semantic search is async | Step 5 | Addressed |
| 12 | Medium | Data model | Mixed-language songs have no per-line language; normalizer output has no version | M8 | Addressed |
| 13 | Medium | Data model | Media stored by absolute path; backup holds "references" only, so restore on another laptop loses media | Step 23 | Addressed |
| 14 | Medium | Licensing | No attribution or copyright-line field for NKJV or songs, and no way to show it on screen | Step 6 | Addressed (NKJV terms pending) |
| 15 | Medium | Data model | Polymorphic `service_item.ref_id` with no integrity; deleted songs leave broken plans | Step 10 | Addressed |
| 16 | Medium | Language codes | `tw-asante`, `tw-akuapem`, `fat` are ad hoc and inconsistent; Fante missing from the `AsrEngine` example | Step 5 | Addressed |
| 17 | Medium | Replay | `transcript.partial` is lossy and not logged, but the lyric follower consumes it, so lyrics cannot be replayed | M8 | Addressed |
| 18 | Medium | Tech stack | Python in the sidecar, plus native Node modules (`better-sqlite3`, `onnxruntime-node`, `grandiose`) under Electron and pnpm, is the riskiest packaging path | Step 11 | Addressed |
| 19 | Medium | Tech stack | `grandiose` (NDI) is fragmented across forks; `sqlite-vec` is still pre-1.0 | M7, M10 | Addressed (NDI choice deferred to M10) |
| 20 | Medium | Operations | Nothing stops Windows sleep, screen saver, notifications or Windows Update during a service | Step 24 | Addressed |
| 21 | Medium | Security | Local WebSocket server has no Origin check or token, even on localhost | Step 9 / M6 | Addressed |
| 22 | Medium | Product | MVP has no songs, so the church runs two presentation apps fighting over the projector for months | M4 | Addressed |
| 23 | Medium | Twi | Theme fonts must cover ɛ and ɔ; normalizer needs Unicode NFD handling | M4, M9 | Addressed |
| 24 | Medium | Testing | Precision gate on one shadow service is too few citations to mean much; confidences are hand-set, not calibrated | Step 20 | Addressed |
| 25 | Medium | Process | ~25 packages and Turborepo for a very small team is heavy on day one | Step 0 | Addressed |
| 26 | Low | Cloud | Supabase free projects pause after inactivity; public read of sermon transcripts needs RLS and a privacy check | M12 | Addressed (tier decision deferred to M12) |
| 27 | Low | Data model | No cross-chapter ranges or whole-chapter refs in `VerseRef` | Step 18 | Addressed |
| 28 | Low | Data model | No `settings`, `media`, `announcement` or timer tables; no `created_at`/`updated_at` | Step 10 | Addressed |
| 29 | Low | Privacy | `session_log` stores full transcripts with no retention rule | Step 20 | Addressed |
| 30 | Low | Docs | Two copies of the docs (`docs/` and `design-spec/docs/`) have drifted; the Claude Doc is stale; FR numbering out of order | Now | Addressed |

---

## Critical

### 1. The projector's control path shares a worker with heavy detection

> **Status: Addressed.** Control plane (service, queue, output-model) moved to main, detectors stay in the engine worker, ONNX on a worker thread, blackout/clear/Go as priority topics applied locally by renderers. See [01](01-architecture.md), [03](03-module-contracts.md), [05](05-event-bus.md), [08](08-output-and-integrations.md), [ADR 0006](adr/0006-control-plane-compute-plane.md), FR-63, FR-65, steps 7 and 22, and the busy-worker fault-injection test in [09](09-testing.md).

**What the spec says.** `service` (live state, timers) and `output-model` (scenes) run in the engine worker alongside `scripture-semantic` (ONNX embeddings) and `lyrics` (n-gram scoring). An operator's Go or blackout travels renderer → main bus → engine worker → `service` → `output-model` → main bus → output renderers, with zod validation at each hop (01, 05).

**Why it matters.** Node runs a worker's JS on one thread. While an embedding batch or a lyric scoring pass runs, Go and blackout wait behind it. NFR-02 (Go under 150 ms) and NFR-03 (blackout under 100 ms) are then only met when the worker is idle. A crash of the engine worker (which the spec treats as survivable) also takes the live state and timers with it.

**Fix.** Split a control plane from a compute plane:
- Move `service`, `queue` and `output-model` into a small "control" process (or into main, since they are cheap), and keep detectors in the engine worker. Detectors only emit `detection.found`; they can never block Go.
- Run ONNX inference on a `worker_thread` or in the sidecar, not on the engine worker's event loop.
- Make blackout and clear a fast path: the output renderer applies it locally the moment it receives `operator.blackout`, before any scene rebuild. Add a test that holds the engine worker busy for 2 s and asserts blackout still lands in under 100 ms.

### 2. Live state is only in memory

> **Status: Addressed.** `live_state` snapshot on every change, "Resume service" within 10 s, outputs hold their last scene, relaunch watchdog. See [04](04-data-model.md), [08](08-output-and-integrations.md), [ADR 0009](adr/0009-persist-live-state.md), US-46, FR-60 to FR-62, step 9.

**What the spec says.** `LiveState` is "not stored, held by `service`" (04).

**Why it matters.** If the app, the engine worker or Windows restarts mid-service, the projector goes blank, the plan position, preview, timers and passage context are gone, and the operator rebuilds from memory in front of the congregation. For a tool whose first principle is trust, this is the most likely Sunday failure.

**Fix.** Snapshot `LiveState` (and the plan cursor, timer start times as wall-clock, passage context) to a `live_state` row on every change (it is small; SQLite WAL handles this easily). On start, if a service was live in the last few hours, offer "Resume service" which restores the last scene to every output. Output windows should also keep showing their last scene if the bus disconnects, rather than going blank. Add FR "restart restores outputs within 10 s" and a fault-injection test that kills the whole app.

### 3. Citations wait for the segment to close

> **Status: Addressed.** `scripture-ref` runs on partials and makes provisional cards that the final confirms or retracts; only confirmed hits auto-send; segment cap lowered to 8 s; latency measured from the end of the reference words. See [05](05-event-bus.md), [06](06-transcription-and-scripture.md), FR-11, FR-12, FR-27, NFR-01, steps 3 and 15.

**What the spec says.** Segments close at 600 ms of silence or 12 s of speech; `scripture-ref` only consumes `transcript.final` (03, 06).

**Why it matters.** Preachers often cite mid-sentence without pausing: "and Paul says in Romans eight twenty-eight that all things work together...". The citation is not decoded as final until the next pause or the 12 s cap, and then decode time is added. That is often 5 to 13 s, not 2.5 s. The 1.2 s figure in the walkthrough assumes the reference ends the sentence.

**Fix.** Run `scripture-ref` on partials as well. A partial hit makes a card marked "provisional"; the final confirms or removes it, and only confirmed explicit hits may auto-send. Lower the max segment to 6 to 8 s. Measure latency in M0b from the end of the reference words (from the labelled timestamps), not from the end of the segment, so the gate tests the real thing.

## High

### 4. ASR compute budget is optimistic

> **Status: Addressed (result pending M0b).** M0b now compares whisper.cpp with tuned `audio_ctx`, a streaming model via sherpa-onnx (Moonshine or Zipformer) and a split partials/finals setup, measured with partials on and the full app running. See [06](06-transcription-and-scripture.md), [10](10-roadmap.md), FR-17, NFR-06, step 3. The model choice itself is ADR 0005, written at the end of M0b.

**Why it matters.** Re-decoding the last 4 s every 700 ms processes ~5.7 s of audio per second of speech for partials alone, on top of finals. Whisper's encoder also works on a fixed 30 s window by default, so short segments cost about the same as long ones unless `audio_ctx` is reduced. On a 2018 4-core CPU with no GPU, `small.en` plus partials is unlikely to stay under RTF 0.5 while Electron, the renderers and ONNX also run.

**Fix.** Make M0b compare more than Whisper variants: include a model built for streaming or variable-length input (for example a streaming Zipformer or Moonshine via sherpa-onnx or ONNX Runtime) and whisper.cpp with a tuned `audio_ctx`. Measure RTF with partials on, and with the full app running, not the sidecar alone. If needed, make partials console-only on a tiny model and keep finals on the better one. Record the result in ADR 0005 as planned.

### 5. Database and bus share Electron main; no request/response contract

> **Status: Addressed.** WAL, one writer in main, read-only connection in the engine worker, typed RPC with deadlines and `Result` errors. See [03](03-module-contracts.md), [04](04-data-model.md), [ADR 0007](adr/0007-sqlite-wal-readers-and-rpc.md), FR-67, step 5.

**What the spec says.** Main is the "single owner of the database and the event bus"; ports like `BibleStore` return Promises; `service` (in the worker) "loads verse text from the store" (01, 05).

**Why it matters.** `better-sqlite3` is synchronous, so an FTS5 or vector query in main blocks every event the bus is routing, including to the projector. And the bus is pub/sub only, so a worker calling `bible.getVerses()` across processes has no defined mechanism, timeouts or error shape.

**Fix.** Use SQLite in WAL mode and give the worker processes their own read-only connections; keep one writer (main or a store worker). Define a small typed RPC over `MessagePort` in `contracts` (request id, timeout, `Result` error) for port calls that cross processes, separate from events. Update ADR 0003 and 0004 to say so.

### 6. Audio capture belongs to the sidecar, not to a shared source

> **Status: Addressed.** `AudioSource` port owns capture and fans frames out to every engine, local or cloud; new audio events. See [03](03-module-contracts.md), [06](06-transcription-and-scripture.md), [ADR 0008](adr/0008-audio-source-and-cpp-sidecar.md), FR-15, FR-16, step 12.

**What the spec says.** The sidecar opens the WASAPI device; `AsrEngine` hides everything (06). The compose root swaps `createDeepgram` for `createWhisperSidecar`.

**Why it matters.** If capture lives inside the whisper sidecar, a Deepgram adapter has no audio, a Twi engine running beside English (07 "both engines can run") would open the same device twice, and "fall back to local when the network drops" needs a warm local engine fed the same audio. Recording audio for the fixture corpus and replay also needs a tap.

**Fix.** Add an `AudioSource` port (capture, VAD, level meter, optional recording to disk) that fans out PCM frames to one or more `AsrEngine`s. Keep it native (in the sidecar process is fine), but make engines consumers of frames, not owners of the device. Add `audio.level` and `audio.config.changed` to the catalogue.

### 7. Twi or bilingual preaching is not covered

> **Status: Addressed.** Jeremiah confirmed on 2026-12-13 that sermons are preached primarily in English, so Phase 1 stays English-only. Twi citations (book names and number words) are a Could item, sized from Twi citations labelled in the corpus; the queue's dedupe already merges a citation repeated in two languages. Jeremiah also confirmed that sermons are never interpreted. See [06](06-transcription-and-scripture.md), [09](09-testing.md).

**Why it matters.** The spec treats Twi as a worship (singing) problem. If sermons are partly in Twi, cited in Twi ("Yohane ti abiɛsa nkyekyɛmu dunsia"), or interpreted sentence by sentence, Phase 1's English Whisper will miss or garble those citations, and interpretation will produce each citation twice in two languages. This could decide whether Phase 1 is useful at all.

**Fix.** Ask Jeremiah how sermons are delivered (English only, Twi, mixed, or interpreted) and add it to the open questions now. Include sermon audio of that kind in the step 1 fixture corpus. If Twi citations are common, add Twi number words and book names to `scripture-ref` (the `book_alias.lang` column already allows it) and include a Twi-capable model in M0b.

**Update 2026-12-13:** Jeremiah confirmed sermons are preached primarily in English, so this drops to Low. The English-first Phase 1 stands. Keep a few sermons with occasional Twi phrases in the step 1 corpus to check they don't produce false citations, and leave Twi book names and numbers in `book_alias` as a later option.

### 8. One versification for all translations

> **Status: Addressed.** `translation.versification`, per-scheme `versification` table, `verse_map` to a canonical scheme, embeddings and logs keyed by canonical ref, `getVerses` returns `not_in_translation`. See [03](03-module-contracts.md), [04](04-data-model.md), FR-02, FR-22, steps 1, 2 and 6.

**What the spec says.** `book.chapters` and one versification table validate every reference; `verse_embedding` is shared across translations by `verse_key` (04, 06).

**Why it matters.** Translations differ: some omit verses that KJV and NKJV include (for example Matthew 17:21 in several modern texts), Psalm superscriptions are verse 1 in some traditions, Malachi has 3 or 4 chapters, 3 John 14/15 splits differently. Validation will drop real references in one translation and accept missing ones in another, and the embedding join will point at the wrong verse.

**Fix.** Add `translation.versification` (KJV, original, etc.) and a `verse_map` table to a canonical scheme. Validate against the selected translation's scheme; key embeddings and `session_log` by canonical ref. Have `getVerses` return an explicit "not in this translation" result rather than nothing.

### 9. Song line IDs are not stable

> **Status: Addressed.** Song and slide revisions are kept; lines are addressed as `{songId, revision, sectionKey, lineOrd}`. See [04](04-data-model.md), [07](07-lyrics-and-twi.md), FR-08, step 25.

**Why it matters.** `LiveContent` and `lyrics.position` reference `sectionId` and `lineIds`; `SongStore.upsert` gives no rule for IDs when a song is edited. If edits regenerate rows, every logged service and replay that references the song breaks, and the follower loses its place if a song is edited between services.

**Fix.** Give songs a `revision` and keep old revisions (or use content-hashed line IDs). Log `{songId, revision, sectionId, lineOrd}` rather than raw row IDs. Same for `slide` content.

### 10. No current-state delivery on the bus

> **Status: Addressed.** State topics are retained and replay their last value to new subscribers; each topic declares its semantics. See [05](05-event-bus.md), FR-64, step 5.

**Why it matters.** An OBS browser source that reconnects, an output window that is reloaded, or a restarted worker all join after the last `scene.updated` or `live.changed`. Pub/sub alone leaves them blank until the next change.

**Fix.** Mark state topics (`scene.updated`, `live.changed`, `queue.updated`, `service.item.changed`, timers) as retained: the bus keeps the last value per key and sends it on subscribe. Document per topic which semantics apply (retained, lossy, ordered).

## Medium

### 11. Contract gaps in events and ports

> **Status: Addressed.** Catalogue completed; events carry a schema version with upcasters; `Detection` is a discriminated union; sync and async detectors; `corrId` starts at operator actions too; `operator.go` carries resolved content and `queueVersion`. See [03](03-module-contracts.md), [05](05-event-bus.md), FR-50, FR-65.
- Missing from the catalogue though used elsewhere: `audio.level`, `audio.config.changed`, `theme.changed`, `operator.blackout`, `operator.clear`, `operator.undo`, `operator.page`, `asr.metrics` (RTF), `asr.status` (restarting, offline), `transcript.engine.changed`.
- No `schemaVersion` on events, yet `session_log` must replay across builds. Add a version and an upcaster per event.
- `Detection` pairs `kind` with a `payload` union that is not tied to it. Make it a discriminated union so `kind: 'song'` can only carry a `SongHit`.
- `Detector.detect` is synchronous and "pure", but `scripture-semantic` needs async embedding and vector queries. Allow an async detector variant.
- `corrId` only starts at a transcript segment. Operator actions need their own, so "why did this go live" works for manual Go too.
- `operator.go` by detection id can race with queue merges and expiry. Include the queue version and the resolved content in the event.

### 12. Mixed-language songs and normalizer versioning

> **Status: Addressed.** `song_line.lang`, `normalizer_version` with re-normalization on upgrade, variant tables as data in `normalizer_variant`. See [04](04-data-model.md), [07](07-lyrics-and-twi.md), FR-05, FR-35.
`song.lang = mixed` but `norm` and `phon` are computed "for the line's language" and lines have no language. Add `song_line.lang` (default from the song). Store `normalizer_version` with `norm`/`phon` and re-normalize on upgrade, since the Twi rules will change after the M0c recordings. Keep dialect variant tables as data (a table or versioned JSON), not code.

### 13. Media and backup

> **Status: Addressed.** Managed media folder named by content hash, `media` table, backup zip with database and media. See [04](04-data-model.md), FR-07, FR-19, step 23.
`LiveContent.media.path` is an absolute path and FR-07 backs up "media references". A restore on another laptop (US-45's whole point) loses images and videos. Copy imported media into a managed folder, reference by content hash, and include it in the backup file (a zip with the DB and media).

### 14. License attribution on screen

> **Status: Addressed (NKJV terms pending).** `translation.copyright_text`, `song.copyright` and a theme attribution slot. See [04](04-data-model.md), [08](08-output-and-integrations.md), FR-48, step 21. The NKJV grant's actual terms are an open question in [11](11-risks-and-open-questions.md).
NKJV and most published songs come with terms that usually include showing a copyright notice; `license_ok` is only a yes/no. Add `translation.copyright_text` and a free-text `song.copyright` line (no CCLI tracking, as agreed), and a theme slot that shows them. Check the actual NKJV grant once it arrives and record its terms in the row.

### 15. Plan items have no referential integrity

> **Status: Addressed.** One nullable FK per item type with a CHECK, `ON DELETE RESTRICT`, and a content snapshot when a service goes live. See [04](04-data-model.md), FR-09, step 10.
`service_item.type` + `ref_id` cannot have a foreign key. Use one nullable FK column per type (`song_id`, `deck_id`, ...) with a CHECK that exactly one is set, or snapshot the content into the plan item when the service is locked.

### 16. Language codes

> **Status: Addressed.** One closed enum `en`, `twi-asante`, `twi-akuapem`, `fante` (plus `mixed` for songs), mapped per adapter; Fante added to the `AsrEngine` example; "Akan" not used as a code. See [03](03-module-contracts.md), [07](07-lyrics-and-twi.md), FR-05.
Pick one scheme and use it everywhere. Suggestion: BCP 47 with `tw` for Twi plus private-use dialect subtags (`tw-x-asante`, `tw-x-akuapem`) and `fat` for Fante, or a closed internal enum (`en`, `twi-asante`, `twi-akuapem`, `fante`) mapped to model codes in each adapter. Add Fante to the `AsrEngine.languages` example. Note that "Akan" covers all three dialects, so avoid using it to mean Akuapem only.

### 17. Lyric replay

> **Status: Addressed.** Partials are logged at the source, before coalescing, and modules receive every partial. See [05](05-event-bus.md), [07](07-lyrics-and-twi.md), FR-30.
The follower reads `transcript.partial`, which is lossy and not logged, so FR-30's "replay" cannot reproduce a live run. Log partials (they are small text) or have the follower use finals plus word timings only.

### 18. Packaging risk

> **Status: Addressed.** Production sidecar is C++ only; Python only in `tools/eval`; `node-linker=hoisted`; installer proven in step 0; code signing is a Should. See [02](02-repo-layout.md), [ADR 0008](adr/0008-audio-source-and-cpp-sidecar.md), ENV-03, US-40, steps 0 and 11.
Per-user NSIS install with a Python runtime inside the sidecar means a large bundle, slow starts and antivirus false positives. Native Node modules must be rebuilt for Electron's ABI, and pnpm's symlinked `node_modules` needs `node-linker=hoisted` or similar for electron-builder. Fixes: keep the production sidecar C++ only (whisper.cpp, ONNX Runtime, sherpa-onnx); use Python only in `tools/eval`. Prove the installer in step 0 with one native module, not at step 11. For a single church, code signing is nice but not essential; treat it as Should, not Must, so it cannot block M1.

### 19. Library maturity

> **Status: Addressed (NDI choice deferred to M10).** Brute-force in-memory cosine is the `sqlite-vec` fallback ([ADR 0007](adr/0007-sqlite-wal-readers-and-rpc.md), [06](06-transcription-and-scripture.md)). The NDI library is chosen at the start of M10, since the options will have moved by then ([08](08-output-and-integrations.md), FR-45).
`grandiose` has several forks with no clear maintained line, and NDI SDK redistribution has its own license terms. `sqlite-vec` is still a 0.1.x release. Both are fine to try, but keep them behind their ports (they already are) and pick a fallback: for vectors, brute-force cosine over a Float32Array in memory is fast enough for ~90k vectors; for NDI, re-check the options at M10.

### 20. Windows getting in the way

> **Status: Addressed.** In-service mode: power-save blocker, paused updates and downloads, pending-restart warning, Do Not Disturb reminder, hidden cursor. See [08](08-output-and-integrations.md), US-47, FR-66, step 24.
Add an "In service" mode that calls Electron's `powerSaveBlocker`, warns if Windows Update has a pending restart, asks the tech lead to turn on Do Not Disturb, hides the cursor on outputs and pauses auto-update. Add to the release checklist.

### 21. Local server security

> **Status: Addressed.** Per-install token on every request, `Origin` check on WebSocket upgrades, pairing for LAN. See [08](08-output-and-integrations.md), US-48, FR-44.
Any web page open on the laptop can try to reach `ws://127.0.0.1:<port>`. Check the `Origin` header, require a per-install token in the OBS URL, and use the pairing code for LAN clients as planned.

### 22. MVP with no songs

> **Status: Addressed.** New milestone M4b (steps 25 to 27): song library, arrangements and songs by hand, right after M4. See [07](07-lyrics-and-twi.md), [10](10-roadmap.md), [14](14-mvp-build-plan.md), US-20 to US-22.
Until M8, the church must run its current tool for songs and this app for verses, both wanting the projector. Move a "manual songs" slice (paste, sections, arrangement, arrow keys: US-20, US-21, US-22 without following) into M4 or a new M4b. It is mostly UI over tables the spec already has, and it lets the app replace the current tool.

### 23. Twi text rendering

> **Status: Addressed.** Glyph coverage check in the theme editor and built-in themes with Twi-capable fonts; normalizers apply NFD, display text stays NFC. See [07](07-lyrics-and-twi.md), [08](08-output-and-integrations.md), FR-35, FR-42, step 21.
Theme fonts must include ɛ, ɔ (and capitals Ɛ, Ɔ) and any combining tone marks, or Twi lyrics show boxes. Validate glyph coverage in the theme editor. The normalizer should apply Unicode NFD before removing combining marks, then NFC for display.

### 24. Accuracy gates need more data

> **Status: Addressed.** Gate on the whole corpus (200+ citations) with confidence intervals; shadow service is a sanity check; confidences calibrated on held-out data before auto-send. See [09](09-testing.md), NFR-04, FR-28, steps 19 and 20.
A single shadow service may hold 10 to 30 citations, so 95% precision there is within noise. Gate on the whole labelled corpus (target 200+ citations) and report confidence intervals. Calibrate detector confidences on held-out data (for example with isotonic regression) before tying auto-send to a 0.9 threshold.

### 25. Package count

> **Status: Addressed.** Day-one set of about ten packages with module folders inside; boundary lint per folder; Turborepo optional. See [02](02-repo-layout.md), step 0.
Twenty-five packages with per-package READMEs and Turborepo is a lot of ceremony for one or two developers. Start with fewer packages (for example `contracts`, `kernel`, `scripture`, `service`, `output`, `store`, `asr`, `desktop`) and keep the boundary lint on folders; split when a folder grows. The dependency rule is what matters, not the count.

## Low

26. **Supabase.** Free projects pause after a period of inactivity, so a weekly publish may find it paused; budget for the paid tier or a keep-alive. If members read without accounts, sermon transcripts become public: add RLS for published rows only and a review step that can redact names and prayer requests. **Status: Addressed (tier decision deferred to M12).** Pause risk, RLS and redaction noted in [08](08-output-and-integrations.md); FR-54. Paid tier or keep-alive is decided at M12.
27. **Ranges.** `VerseRef` cannot express "John 3:16 to 4:2" or a whole chapter. Add `chapterEnd` or a `{start, end}` pair. **Status: Addressed.** `VerseRef` has `end` for ranges across chapters and an optional verse for whole chapters ([03](03-module-contracts.md), FR-20, step 18).
28. **Missing tables and columns.** Settings, media, announcements and timer presets have no tables; add `created_at`/`updated_at` everywhere for backup diffing and future sync. **Status: Addressed.** `setting`, `media`, `announcement`, `timer_preset` tables and `created_at`/`updated_at` everywhere ([04](04-data-model.md)).
29. **Retention.** `session_log` holds every sermon transcript indefinitely. Add a retention setting and say what leaves the machine. **Status: Addressed.** Transcript retention setting, proposed default 90 days; what leaves the machine is stated ([04](04-data-model.md), FR-53). Jeremiah confirmed 90 days on 2026-12-13; audio is not kept unless recorded on purpose.
30. **Docs drift.** `docs/` and `design-spec/docs/` differ (04 and 11 sizes differ), and the Claude Doc predates the split. Pick one source of truth. FR-45 sits after FR-47, and FR-05 has a stray " ." at the end. **Status: Addressed.** FR-45 moved into order and the stray " ." removed from FR-05. `design-spec/docs/` is now the single source of truth (README says so). The older `docs/` copy in project files was deleted with Jeremiah's OK. The Claude Doc was updated to match this folder on 2026-12-13, including its two diagrams.

## Suggested next steps

1. Decide the process split (finding 1) and the live-state snapshot (2), and update 01, 04 and ADR 0004 before step 5.
2. Widen M0b: measure latency from the reference words, include a streaming model, run with the full app load (3, 4).
3. Sermons are primarily English (answered), so Phase 1 stays English-first; include a few sermons with Twi phrases in the step 1 corpus (7).
4. Add versification, song revisions and the `AudioSource` port to the data model and contracts (6, 8, 9).

---

[← 14-mvp-build-plan.md](14-mvp-build-plan.md) · [Index](README.md) · [adr/ →](adr/)
