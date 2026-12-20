# MVP build plan

The MVP is Phase 0 and Phase 1 (M0a to M4b): live sermon audio becomes verse cards that an operator sends to a projector, on one Windows laptop, offline, with a manual song library so the church can run whole services from this app. This plan builds it in 27 steps, one feature at a time. Every step ends with something that runs and is tested, so the app is usable from step 9 onward and each later step adds one capability to a working whole.

Each step lists the stories (US) and requirements (FR, NFR, ENV) it satisfies, the packages it touches, an ordered task list, and a "done when" check. IDs refer to [12-user-stories.md](12-user-stories.md) and [13-technical-requirements.md](13-technical-requirements.md); packages refer to [02-repo-layout.md](02-repo-layout.md).

The architecture reviews ([15](15-architecture-review.md), [16](16-architecture-review-2.md)) changed several steps: the control/compute split, RPC and scene ordering land in steps 5, 7 and 8, the maintenance process in steps 6 and 7, pagination in the layout renderer in step 8, crash-safe live state in step 9, the sermon item and listening gate in steps 10 and 15, provisional cards from partials in steps 15 and 16, context owned by `service` in step 17, and manual songs in M4b (steps 25 to 27).

## How to work through it

- **One step at a time, one branch per step.** Merge only when "done when" passes. A step that grows past about a week gets split.
- **Vertical slices.** From step 9 on, each step goes all the way from data to screen, so you are never holding a pile of half-wired parts.
- **Pure first, then wiring.** Inside a step, build and test the pure module (no Electron) before connecting it to the bus and UI.
- **Test on the target laptop early.** The installer is proven in step 0 and runs on the church's Windows laptop after every milestone from step 11.
- **Steps marked "parallel"** can be done alongside the step before them if there is a second pair of hands.

## Order at a glance

```mermaid
flowchart LR
  subgraph P0[Phase 0: spikes]
    S0[0 Repo + installer proof] --> S1[1 Fixtures]
    S1 --> S2[2 Parser spike]
    S1 --> S3[3 ASR spike]
  end
  G1{Gate: spikes pass}
  S2 --> G1
  S3 --> G1
  subgraph M1[M1 Skeleton]
    S5[5 Contracts, bus, RPC] --> S6[6 Bible store]
    S6 --> S7[7 Electron shell, two planes] --> S8[8 Output window] --> S9[9 Manual go-live + live-state snapshot]
    S9 --> S10[10 Service plan]
    S9 --> S11[11 Installer]
  end
  subgraph M2[M2 Live transcript]
    S12[12 AudioSource + ASR sidecar] --> S13[13 Audio + transcript UI] --> S14[14 Fallback + offline]
  end
  subgraph M3[M3 Detection + queue]
    S15[15 Detection on partials + finals] --> S16[16 Queue + cards] --> S17[17 Context + lock]
    S17 --> S18[18 Ranges + paging] --> S19[19 Auto-send] --> S20[20 Corpus gate + shadow service]
  end
  subgraph M4[M4 Themes + polish]
    S21[21 Themes] --> S22[22 Blackout fast path] --> S23[23 Backup with media] --> S24[24 Hardening + first live service]
  end
  subgraph M4b[M4b Manual songs]
    S25[25 Song library] --> S26[26 Arrangements] --> S27[27 Songs live by hand]
  end
  G1 --> S5
  S10 --> S12
  S11 --> S12
  S14 --> S15
  S20 --> S21
  S24 --> S25
```

Step 4 (Twi recording test, M0c) runs in parallel with everything and does not block the MVP.

---

## Phase 0: spikes

### Step 0. Repo, tooling and installer proof

**Delivers:** the monorepo with every rule from the architecture already enforced, and proof that native modules package. **Covers:** NFR-13, NFR-14, ENV-03 (proof). **Packages:** root, the day-one packages from [02-repo-layout.md](02-repo-layout.md) (empty).

1. Create the repo with pnpm workspaces (`node-linker=hoisted`); Node LTS, TypeScript strict mode, one shared `tsconfig`. Start with the day-one packages only; Turborepo is optional.
2. Add Vitest, ESLint, Prettier and `dependency-cruiser` with the layer rules, applied per module folder (pure folders may import only `contracts` and `kernel`).
3. Add `docs/` (this folder) and `docs/adr/`.
4. Set up GitHub Actions on `windows-latest` and `macos-latest`: install, lint, type-check, test (the installer is built on Windows only).
5. Add a download script with checksums for audio fixtures and models; nothing large in Git history.
6. Build a throwaway Electron app that loads `better-sqlite3`, package it with electron-builder (NSIS, per-user) and run it on the reference laptop.

**Done when:** CI is green on an empty package, a deliberate cross-module import fails lint, and the throwaway installer runs on the reference laptop.

### Step 1. Fixture corpus

**Delivers:** the data every later accuracy test depends on. **Covers:** test plan in [09-testing.md](09-testing.md). **Packages:** `test-fixtures`, `tools/eval`.

1. Collect sermon recordings (your church's, with permission); store as 16 kHz mono WAV with a checksum manifest. Start with 3 to 5 for the spikes and keep adding until the corpus holds 200+ labelled citations (about 10+ sermons) by step 20.
2. Hand-label each spoken citation: timestamp of the end of the reference words, words as spoken, intended reference. A CSV per sermon is enough. Label Twi asides and Twi citations too (sermons are primarily English; this measures how often Twi citations happen).
3. Write the citation phrase list: at least 300 spoken forms with their expected `VerseRef`, including mid-sentence citations, cross-chapter ranges and whole chapters.
4. Add worship recordings and announcement segments as a **negative set** (no citation should be found in them), and growing partial sequences for the golden tests ("romans eight", "romans eight twenty", "romans eight twenty eight").
5. Add versification fixtures: verses numbered differently across the shipped translations (Malachi 4, Psalm titles, 3 John 14/15, Matthew 17:21).
6. Write a short reference transcript for 10 minutes of one sermon, for WER.

**Done when:** `tools/eval` can load every fixture and print counts.

### Step 2. Reference parser spike (M0a)

**Delivers:** `scripture/ref` as a pure module, good enough to keep. **Covers:** FR-20, FR-21, FR-22, NFR-04 (first measurement). **Packages:** `scripture` (`ref/`, `data/` book and versification tables only).

1. Add the book table (66 books, USFM codes), the versification schemes for the shipped translations, and `verse_map` rows to the canonical scheme in `scripture/data`.
2. Write the alias list: full names, abbreviations, ordinals ("first", "1st", "I"), common mis-hearings ("Jon", "Phillipians").
3. Build the normalizer: lowercase, strip filler words, spoken numbers to digits up to 176.
4. Build the tokenizer and grammar for the patterns in [06-transcription-and-scripture.md](06-transcription-and-scripture.md), one rule and one test at a time.
5. Add validation against the selected translation's versification, mapping to canonical refs, and the confidence scores per pattern.
6. Add the context tracker (`verse N`, `chapter N`, `the next verse`, 10-minute expiry).
7. Run the 300-phrase list and the labelled sermon transcripts; fix the top failures.

**Done when:** 95%+ of the phrase list parses correctly, under 5 ms per segment, all as Vitest golden tests.

### Step 3. Transcription spike (M0b)

**Delivers:** a decision on the default ASR setup and proof it is fast enough with the whole app running. **Covers:** NFR-01, NFR-06, ENV-02, FR-17. **Packages:** `sidecars/asr-server` (prototype), `tools/eval`.

1. Build whisper.cpp for Windows x64 (CPU, AVX2); run `small.en` and `distil-small.en` int8 with `audio_ctx` set from segment length.
2. Run at least one streaming model through sherpa-onnx (for example Moonshine or a streaming Zipformer), and, if neither family fits alone, a split setup (small streaming model for partials, better model for finals).
3. Add Silero VAD segmentation (600 ms silence, 8 s max) and partials every 700 ms.
4. Measure real-time factor and memory on the 8 GB reference laptop with partials on and a synthetic load running beside it (an Electron window rendering at 60 fps plus an ONNX embedding loop), not the sidecar alone. Measure WER against the step 1 transcript.
5. Run the same audio through Deepgram as a baseline (cloud is allowed for comparison).
6. Feed partials and finals into the step 2 parser and measure precision, recall, provisional precision, card churn and latency from the end of the reference words.
7. Run the worship negative set through each setup with the book-name prompt on and off; count false citations and set the hallucination-guard thresholds (no-speech probability, average log-probability).
8. Record the decision as ADR 0005 (default setup, settings, numbers).

**Done when:** a setup runs with real-time factor under 0.5 under load, p90 latency from the reference words is under 2.5 s, and the ADR is written.

### Step 4. Twi recording test (M0c, parallel)

Follow the go/no-go list in [07-lyrics-and-twi.md](07-lyrics-and-twi.md) for Asante, Akuapem and Fante worship. It decides Phase 3 work and does not block the MVP.

**Gate before step 5:** steps 2 and 3 pass. If either fails, fix it or revisit the approach before building the app around it.

---

## M1: Skeleton

### Step 5. Contracts, kernel, event bus and RPC

**Delivers:** the typed spine every module plugs into. **Covers:** ADR 0004, ADR 0006, ADR 0007, FR-50 (log format), FR-64, FR-67. **Packages:** `contracts`, `kernel`.

1. In `contracts`: IDs (`VerseRef` with ranges and whole chapters, `BookId`, `TranslationId`, the `LangCode` enum), the Phase 1 event union as versioned zod schemas with each topic's semantics (priority, retained, lossy, ordered), including `context.changed`, `scripture.context.proposed`, `operator.listening` and `maintenance.progress`, `Scene` with `sceneVersion` and `liveVersion`, the `Detection` discriminated union, and the port interfaces (`AudioSource`, `AsrEngine`, `SyncDetector`, `AsyncDetector`, `BibleStore`, `LiveStateStore`).
2. In `kernel`: the bus (publish, subscribe by topic, validation, priority delivery, retained last value per key, lossy coalescing for renderer subscribers only), the typed RPC (request id, deadline, `Result` errors), `Result`, logger, clock, config loader.
3. Add `corrId` propagation (from segments and from operator actions) and a tiny in-memory recorder for tests.
4. Add the upcaster registry and one test upcaster.
5. Write the bus contract tests: validation rejects bad events, lossy topics coalesce to 10 per second for renderers but not modules, retained topics replay to a late subscriber, priority topics overtake a full queue, order is kept per topic, RPC times out cleanly, and a renderer stub never shows content after Go then blackout with the scene delayed.

**Done when:** bus and RPC tests pass; both packages have no dependencies.

### Step 6. Bible store and import

**Delivers:** verse text on disk, licensed and numbered correctly. **Covers:** FR-02, FR-03, FR-22, US-04, ADR 0007. **Packages:** `store`, `scripture` (`data/`), `tools/bible-import`.

1. Define tables `translation` (with `versification`, `copyright_text`), `book`, `versification`, `verse_map`, `book_alias`, `verse`, `setting`, and the FTS5 `verse_fts` with Drizzle migrations; `created_at`/`updated_at` everywhere; WAL mode.
2. Build `tools/bible-import` for USFM and OSIS, run as a maintenance-process job (small transactions, FTS5 rebuild off main); import KJV, ASV, WEB and BSB; check verse counts against each translation's scheme.
3. Implement `BibleStore` (`listTranslations`, `getVerses` returning `VersesResult`, `isValid`, `search`) with a writer mode and a read-only mode.
4. Add the license fields; add the NKJV import path that only enables NKJV when `license_ok` is set and records its copyright text.
5. Run the `BibleStore` contract tests, including the versification fixtures.

**Done when:** an import runs while the bus stays responsive (no main handler over 5 ms), `getVerses('KJV', John 3:16)` returns the right text in under 10 ms, a verse missing from a translation returns `not_in_translation`, and an unlicensed translation cannot be listed as selectable.

### Step 7. Electron shell, console and the two planes

**Delivers:** the app opens a console window wired to the bus, with the control plane in main and an empty engine worker beside it. **Covers:** ENV-01, part of NFR-10, FR-63, FR-67. **Packages:** `apps/desktop`, `ui-kit`.

1. Create Electron main, preload and the React + Vite console renderer.
2. Write the main composition root (control plane: bus, store writer for small writes), the engine worker entry (`utilityProcess`, its own read-only store connection, supervised and restarted by main) and the maintenance process entry (started per job, own writer, progress events, refused during in-service mode).
3. Bridge the bus and RPC to renderers and the engine worker over `MessagePort` with topic subscriptions.
4. Add a long-task monitor in main that logs any handler over 5 ms.
5. Add the settings store and a settings screen (translation default, data folder).
6. Add the Playwright-for-Electron harness with one smoke test and a test hook that can busy-loop or kill the engine worker.

**Done when:** the app starts on Windows in under 10 s, the smoke test passes in CI, and killing the engine worker leaves the console running while main restarts it.

### Step 8. Output window and display picker

**Delivers:** a full-screen output on the chosen display showing a test scene. **Covers:** US-30, FR-40, FR-41, FR-62. **Packages:** `output` (`model/`, `render/`), `apps/desktop`.

1. Define the `Scene` and `Layer` types; build `output/model` with one plain built-in theme.
2. Build the `render` React components for background and text layers.
3. Create the output window: frameless, full-screen, on a chosen display, loading the outputs bundle with `?role=main`; subscribe to the retained `scene.updated` so a reload shows the current scene at once.
4. Keep the last scene when the bus connection drops; never draw a scene with a lower `sceneVersion` than the last one drawn; hold blackout and clear overrides until a scene with at least their `liveVersion` arrives.
5. Add the hidden layout renderer (`?role=layout`) answering `layout.paginate` with the theme's fonts, with a cache by content, theme and role; output renderers shrink to fit if their own measurement disagrees.
6. Add the display picker in settings; remember the choice; handle unplug and replug.
7. Snapshot-test scene rendering and layout results.

**Done when:** the output shows a test scene on the second display, survives the display being unplugged and replugged, and keeps its picture when its bus connection is cut.

### Step 9. Manual verse search, go live and live-state snapshot (first usable slice)

**Delivers:** an operator can type a reference, preview it and send it to the projector, and a crash does not lose it. **Covers:** US-03, US-15, US-46 (first part), FR-04, FR-46, FR-60, FR-61, FR-65, NFR-02. **Packages:** `service`, console UI, `scripture` (`ref/`).

1. Build `service` (in main) with `LiveState` (live, preview, previous live, version) and the `operator.preview` and `operator.go` handlers; `operator.go` goes to `service` only and carries the resolved, paginated verses.
2. Add the `live_state` table and `LiveStateStore`; snapshot on every change.
3. On start, offer "Resume service" when a recent snapshot exists, and restore it to every output.
4. Add the console search box using `scripture/ref` for parsing; show matches in under 200 ms.
5. Add the preview pane rendered from the same scene as the output.
6. Wire Go: `live.changed` to `output/model` to `scene.updated` to the output window, with a fade.
7. Add Playwright tests for search, preview and go live; measure go-live time with the engine worker busy; add the kill-the-app test.

**Done when:** "jn 3 16" goes from typing to the projector by hand in under 150 ms even with the engine worker busy, and after killing the app and choosing "Resume service", the verse is back on the projector within 10 s.

### Step 10. Service plan

**Delivers:** a plan of items the operator follows. **Covers:** US-01, US-02, FR-01, FR-09. **Packages:** `service`, `store`, console UI.

1. Add the `service`, `service_item` (one typed FK column per item type plus a CHECK, the `sermon` type and the `listening` flag), `timer_preset` and `announcement` tables and the store methods.
2. Build the plan panel: add, drag to reorder, remove, autosave.
3. Add scripture items that go live from the plan, and "duplicate last week's plan".
4. Emit `service.item.changed` when the operator moves through the plan, and include the plan cursor in the live-state snapshot.
5. Snapshot item content into the plan when a service is marked live.

**Done when:** a plan survives restart, its scripture items go live from the plan, and "Resume service" returns to the same plan item.

### Step 11. Windows installer and first run (parallel with step 10)

**Delivers:** an installer the tech lead can run on the church laptop. **Covers:** US-40, ENV-03, ENV-04. **Packages:** `apps/desktop` packaging.

1. Package with electron-builder (NSIS, per-user, no admin), reusing the step 0 setup.
2. Sign the installer if a certificate is available; if not, note it and carry on (signing is a Should).
3. Add first-run download of Bible databases and the chosen ASR model, with progress and checksums.
4. Add auto-update with a "do not update during service" switch (in-service mode turns it on in step 24).
5. Install on the church's laptop and run the step 9 flow there.

**Done when:** a clean Windows laptop installs the app and shows a verse on the projector with no developer tools.

---

## M2: Live transcript

### Step 12. AudioSource and ASR sidecar for production

**Delivers:** the spike turned into a supervised, swappable engine fed by a shared audio source. **Covers:** FR-10, FR-11, FR-12, FR-13, FR-14, FR-16, US-44, ADR 0008. **Packages:** `sidecars/asr-server`, `asr` (`transcript/`, `sidecar-client/`).

1. Define the control protocol (JSON lines over stdio: `start`, `stop`, `health`, `metrics`, configuration, and upward `audio.status`, `audio.level`, local engine status) and the data protocol (segments and length-prefixed frames over a named pipe) in `contracts`.
2. Build `AudioSource` in the C++ sidecar (CMake, builds on Windows and macOS): miniaudio capture (WASAPI on Windows, Core Audio on macOS), VAD, level, optional recording, frame fan-out through a bounded ring (about 5 s) that drops the oldest frames and counts them, never blocking capture.
3. Harden the default engine from ADR 0005: 8 s segment cap, partials every 700 ms with revisions, 1 s overlap, the initial prompt with book names (Whisper family).
4. Build `asr/sidecar-supervisor` (main: spawns and supervises the sidecar, relays status and level, turns `audio.config.changed` into commands) and `asr/sidecar-stream` (engine worker: reads the pipe, re-attaches after a worker restart) behind `AsrEngine`.
5. Build `asr/transcript` in the engine worker: sessions over one or more engines, rolling buffer, `transcript.partial` and `transcript.final` events, partials logged at the source.
6. Add restart within 3 s on crash; fault-injection test.
7. Run the `AsrEngine` contract tests against a fake engine (recorded frame stream) and the real one.

**Done when:** a recorded sermon replayed as an input produces partials and finals, killing the sidecar mid-run recovers within 3 s with outputs unaffected, and stalling the engine worker for 10 s leaves capture running, the level meter live and the dropped-frame count reported.

### Step 13. Audio input, level meter and transcript panel

**Delivers:** the operator can see and trust what the app hears. **Covers:** US-10, US-41, ENV-05. **Packages:** console UI, `asr`.

1. List Windows input devices; save the choice; add a test-recording button (uses `AudioSource` recording).
2. Add the level meter (lossy `audio.level`, relayed by main) and `audio.status` warnings (no signal, device lost).
3. Add the transcript panel: partials in grey, finals in black, auto-scroll with pause.
4. Add a latency readout (speech end to final segment) and the real-time factor from `asr.metrics`.

**Done when:** a 60-minute run shows the live transcript with no steady memory growth.

### Step 14. Slow-machine warning, cloud fallback and offline behaviour

**Delivers:** the app degrades gracefully. **Covers:** US-42, US-43, FR-15, NFR-09. **Packages:** `asr` (`cloud/`), console UI.

1. Show the real-time-factor warning when it stays above 0.8 for 30 s, with "smaller model" and "use cloud" actions.
2. Build the Deepgram adapter behind `AsrEngine`, reading the frame stream; off by default; key stored with Electron `safeStorage` (works on Windows and macOS).
3. While cloud is primary, keep the local engine running on the same frames; switch back automatically when the network drops; show an offline badge.
4. Test with the network unplugged.

**Done when:** pulling the network cable mid-service keeps the transcript running locally with no gap.

---

## M3: Detection and queue

### Step 15. Detection on partials and finals

**Delivers:** spoken references become detections quickly, even mid-sentence. **Covers:** US-11, FR-27, NFR-01. **Packages:** engine worker in `apps/desktop`, `scripture` (`ref/`).

1. Run `scripture/ref` in the engine worker on each partial revision and each final, only while listening is on; pass the book-name prompt only then; drop segments flagged by the hallucination guard.
2. Emit provisional detections from partials with the trailing-edge hold; retract superseded ones at each new revision; confirm or retract the rest on the final; include `refWordsEndMs` from word timings and the `corrId`.
3. Add latency tracing from the end of the reference words to the card; chart p90 per build in `tools/eval`.
4. Replay the labelled sermons and the worship negative set end to end in CI; report provisional precision and card churn.

**Done when:** p90 latency from the end of the spoken reference words to a card is under 2.5 s on the reference laptop, mid-sentence citations included, growing partials never show a wrong card past the hold, and no card appears from the worship set with listening off.

### Step 16. Queue and cards

**Delivers:** detections the operator can act on. **Covers:** US-11, US-14, FR-23, FR-65. **Packages:** `service` (`queue/`), console UI.

1. Build `queue` as a pure module in main: merge by canonical ref within 60 s (a provisional card and its confirmation are one card), suppress dismissed verses for 60 s, rank, cap at 6, carry `queueVersion`.
2. Resolve verse text into each card when it is created and paginate it through `layout.paginate`, so Go needs no lookup or layout.
3. Apply the listening gate: show cards only during sermon and scripture items or when listening is switched on; add the listening switch and indicator to the console.
4. Build the cards UI: reference, verse preview, confidence, provisional marker, Preview, Go, Dismiss, keyboard shortcuts.
5. Unit-test the policy; Playwright-test the card flow.

**Done when:** a replayed sermon fills the queue with the right cards, provisional cards confirm or disappear, and each card goes live in one click.

### Step 17. Passage context and lock

**Delivers:** "verse eighteen" works. **Covers:** US-12, US-13, FR-21. **Packages:** `scripture` (`ref/`), `service` (`queue/`), console UI.

1. Make `service` the owner of the passage context and lock: apply `scripture.context.proposed` from confirmed detections unless locked, follow `live.changed` and `service.item.changed`, expire after 10 minutes, emit retained `context.changed`; keep it in the live-state snapshot. `scripture-ref` keeps only a cache.
2. Mark context-resolved cards "from context".
3. Add the lock and unlock control; `operator.lock` goes to `service`.

**Done when:** after "John 3:16" goes live, "look at verse eighteen" produces a John 3:18 card, and the context and lock survive both "Resume service" and an engine worker restart.

### Step 18. Ranges and paging

**Delivers:** long readings fit the screen. **Covers:** US-18, FR-20, FR-43. **Packages:** `output` (`model/`, `render/`).

1. Support verse ranges (including across chapters) and whole chapters in `LiveContent` and the store.
2. Split text into pages in the layout renderer, with the theme's fonts, and store `pages` in `LiveContent`.
3. Add page stepping (`operator.page`, bounded by the page count) with arrow keys and a page indicator in the console.

**Done when:** "Psalm 119 verses 1 to 8" and "John 3:16 to 4:2" page correctly with the default theme.

### Step 19. Auto-send with undo

**Delivers:** an operator can run alone. **Covers:** US-16, FR-24, FR-28. **Packages:** `service` (`queue/`, `service/`), console UI, `tools/eval`.

1. Calibrate `scripture/ref` confidences on a held-out part of the corpus.
2. Add the auto-send setting (off by default) and threshold (default 0.9), confirmed explicit references only, only during a sermon item, never while blackout or clear is on, and never within 5 s of a manual Go or page change.
3. Emit `live.request` with resolved content from `queue`; `service` honours it.
4. Add an undo key (`operator.undo`) that restores the previous live content.

**Done when:** with auto-send on, a replayed sermon sends only confirmed explicit references at or above the calibrated threshold, never a provisional one, and undo works.

### Step 20. Corpus gate, shadow service and replay

**Delivers:** real-world accuracy numbers before the app touches the projector. **Covers:** FR-50, FR-53, NFR-04, NFR-05. **Packages:** `service`, `store`, `tools/eval`.

1. Append events to `session_log` in batches with their schema version; add transcript retention pruning (default 90 days, setting) as a maintenance-process job that runs after a service ends.
2. Build the replay tool that runs a saved log through the upcasters against a new build and diffs what would have gone live.
3. Bring the labelled corpus to 200+ citations; report precision and recall with 95% confidence intervals, provisional precision and card churn (NFR-16), and false citations on the worship set (NFR-17).
4. Run one real Sunday service in shadow mode (console only, output off) as a sanity check; label it and add it to the corpus.

**Done when:** precision is at least 95% and recall at least 85% on the whole corpus, NFR-16 and NFR-17 are met, and the shadow service shows no surprises.

---

## M4: Themes and polish

### Step 21. Themes

**Delivers:** readable text in your room, with the credits licenses require. **Covers:** US-32, FR-42, FR-48, part of NFR-12. **Packages:** `output` (`themes/`, `model/`, `render/`), console UI.

1. Define the theme zod schema with an attribution slot; ship three original built-in themes with fonts that cover ɛ, ɔ, Ɛ, Ɔ and tone marks.
2. Build the theme editor with live preview: font, size, colours, background, text box, attribution.
3. Add the glyph coverage check.
4. Check WCAG AA contrast for built-in themes.

**Done when:** the operator can create a theme and see it on the projector, invalid themes are rejected with a clear message, and a font missing ɛ is flagged.

### Step 22. Blackout and clear text (fast path)

**Delivers:** instant control over the screen, whatever else is running. **Covers:** US-31, FR-47, FR-63, NFR-03. **Packages:** `service`, `output`, console UI.

1. Add blackout and clear-text states to `LiveState` and scenes.
2. Make `operator.blackout` and `operator.clear` priority topics that each output renderer applies locally on arrival, stamped by `service` with the `liveVersion` they produce and held until a scene at least that new arrives.
3. Map single keys; make them work from anywhere in the console.
4. Fault-injection tests: hold the engine worker busy for 2 s and press blackout; press Go then blackout within 5 ms with the scene delayed.

**Done when:** both take effect in under 100 ms, including with the engine worker busy, and the verse never flashes back after blackout.

### Step 23. Backup and restore

**Delivers:** content survives a laptop failure. **Covers:** US-45, FR-07, FR-19. **Packages:** `store`, console UI.

1. Add the `media` table and managed media folder (files copied in, named by content hash).
2. Export a consistent database copy plus the media folder to one backup file as a maintenance-process job; restore with confirmation; both refused during in-service mode.
3. Fault-injection test: start a backup with a verse live; Go stays under 150 ms.
4. Test a restore on a second machine.

**Done when:** a backup from one laptop restores on another with the same plans, settings and media.

### Step 24. Hardening and first live service

**Delivers:** the MVP verse workflow, used for a real service. **Covers:** US-46, US-47, NFR-07, NFR-08, NFR-10, NFR-15, FR-61, FR-66, gate "MVP in real use".

1. Add in-service mode: power-save blocker, paused auto-update and downloads, pending Windows restart warning, Do Not Disturb reminder, hidden cursor on outputs, and the relaunch watchdog.
2. Run a 2-hour soak test with recorded audio; check memory stays under 3 GB with no growth and no control-plane handler over 20 ms.
3. Run every fault-injection test in [09-testing.md](09-testing.md) on the reference laptop.
4. Walk the release checklist: installer, licensed texts only, offline test, keyboard-only test.
5. Train one or two media team volunteers; write a one-page operator guide, including "Resume service".
6. Run a full live service with approval mode (auto-send off); keep the session log.
7. Review the log together and list fixes for the first patch.

**Done when:** a full service runs live without a developer present. This is the MVP gate for verses; M4b follows straight away.

---

## M4b: Manual songs

### Step 25. Song library

**Delivers:** songs in the app, entered fast. **Covers:** US-20, FR-05, FR-06, FR-08, FR-35. **Packages:** `lyrics` (`core/`), `store`, `tools/song-import`, console UI.

1. Add `song`, `song_revision`, `song_section`, `song_line` (with `lang`), `song_alias` and `normalizer_variant` tables.
2. Build the paste box: split on blank lines, detect labels ("Chorus", "V1", "Nnyeso"), edit before save; each save makes a new revision.
3. Add the English normalizer (NFD, versioned) and a first Twi normalizer so search works with ɛ/e and ɔ/o; re-normalizing the library after a normalizer change runs as a maintenance-process job.
4. Add song search and a `copyright` line field.

**Done when:** a pasted English or Twi song saves as sections and lines, and searching "nyame ye" finds "Nyame yɛ".

### Step 26. Arrangements

**Delivers:** repeats shown in the right order. **Covers:** US-21. **Packages:** `lyrics` (`core/`), console UI.

1. Add `song_arrangement` and the drag editor; default to the order entered.
2. Add song items to the service plan.

**Done when:** a song with arrangement v1 c v2 c b c c plays through in that order from the plan.

### Step 27. Songs live by hand

**Delivers:** the church can run whole services from this app. **Covers:** US-22, FR-31. **Packages:** `service`, `output`, console UI.

1. Add lyric `LiveContent` addressed by `{songId, revision, sectionKey, lineOrds}`; render with the theme and the attribution slot.
2. Arrow keys move one slide; V1, C, B hotkeys jump; all of it in the live-state snapshot.
3. Run a full service with songs and verses from this app alone.

**Done when:** a full service runs songs and verses from this app with ASR off for songs, and the old presentation tool is not needed.

---

## Not in the MVP

Paraphrase detection, stage display, timers on a stage screen, the vMix stream output, NDI, automatic lyric following (English and Twi), Twi citations, AI slides, lexicon and the companion app. They follow in Phases 2 and 3 ([10-roadmap.md](10-roadmap.md)).

---

[← 13-technical-requirements.md](13-technical-requirements.md) · [Index](README.md) · [15-architecture-review.md →](15-architecture-review.md)
