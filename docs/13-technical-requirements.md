# Technical requirements

These are the testable requirements that the code must meet. Functional requirements (FR) say what the system does; non-functional requirements (NFR) set the limits it must stay within. Each one names the user stories it serves ([12-user-stories.md](12-user-stories.md)) and how it is verified ([09-testing.md](09-testing.md)).

Wording: **must** is required for the milestone; **should** is expected unless an ADR says otherwise.

## Platform and environment

| ID | Requirement | Stories | Verified by |
| --- | --- | --- | --- |
| ENV-01 | The app must run on Windows 10 (22H2) and Windows 11, x64, as an Electron app. The code must stay portable to macOS (Apple Silicon): no Windows-only APIs outside adapters, and CI builds and tests on macOS. A Mac installer (signing, notarization) is out of scope until needed. | US-40 | Release checklist |
| ENV-02 | The reference machine is an 8 GB RAM laptop with a 4-core CPU of 2018 or later and no discrete GPU. All performance targets apply to it. | US-40 | Hardware checklist |
| ENV-03 | The app must install per user without admin rights, with auto-update that is paused during a service. The installer should be code-signed once a certificate is available; signing must not block M1. | US-40, US-47 | Manual install test |
| ENV-04 | Models and Bible data must download on first run with progress and checksum checks, and be re-usable offline after that. | US-40, US-42 | Integration test |
| ENV-05 | Audio capture must go through a cross-platform library (miniaudio: WASAPI on Windows, Core Audio on macOS) and accept any input device, including USB mixer feeds. | US-41 | Manual test with a USB interface |

## Functional requirements

### Content and planning

| ID | Requirement | Stories | Verified by |
| --- | --- | --- | --- |
| FR-01 | The store must hold service plans with ordered items of type song, scripture, sermon, slide, media, timer and announcement, each with a listening flag (on by default for sermon and scripture). | US-01, US-02 | Unit + Playwright |
| FR-02 | The app must ship KJV, ASV, WEB and BSB, imported from USFM or OSIS through `tools/bible-import`, each tagged with its versification scheme and mapped to the canonical scheme through `verse_map`. NKJV must be importable from a licensed source file and selectable once `license_ok` is set; it is never bundled in the installer. | US-04 | Import test with verse counts per scheme |
| FR-03 | Each translation must carry a license field; translations with `license = licensed` and `license_ok = 0` must not be selectable or shown. | US-04 | Unit |
| FR-04 | Typed references in the search box must use the same parser as speech. | US-03 | Shared golden tests |
| FR-05 | Songs must be stored as sections and lines with an arrangement and a language (`en`, `twi-asante`, `twi-akuapem`, `fante` or `mixed`); each line has its own language, defaulting to the song's. | US-20, US-21 | Unit |
| FR-06 | Pasted song text must split into sections on blank lines and detect labels in English and Twi. | US-20 | Unit with fixtures |
| FR-07 | Backup must export a consistent copy of the SQLite database and the managed media folder to one file; restore must replace both after confirmation, on any machine. | US-45 | Integration on a second machine |
| FR-08 | Saving a song or slide deck must create a new revision and keep older ones; live content and logs must address lines as `{songId, revision, sectionKey, lineOrd}`. | US-20 | Unit + replay |
| FR-09 | Plan items must reference content through typed foreign keys with a CHECK that exactly one is set; deleting referenced content must be refused or must remove it from plans with confirmation. | US-01 | Unit |
| FR-19 | Imported media must be copied into the managed media folder and referenced by id (content hash), never by absolute path. | US-45 | Unit |

### Transcription

| ID | Requirement | Stories | Verified by |
| --- | --- | --- | --- |
| FR-10 | Local ASR must run in a separate C++ sidecar process behind the `AsrEngine` port; main controls it with JSON lines over stdio, which also carries audio status, level and local engine status up to main; segments and frames flow to the engine worker over a local named pipe. | US-44 | Contract tests |
| FR-11 | The sidecar must use Silero VAD and close a segment after 600 ms of silence or 8 s of speech. | US-10, US-11 | Unit on recorded audio |
| FR-12 | The engine must emit partial text at least every 700 ms during a segment; partials of one segment share its id with a rising revision. | US-10, US-11 | Integration |
| FR-13 | The sidecar must report real-time factor every 5 s; the console must warn when it stays above 0.8 for 30 s. | US-43 | Integration |
| FR-14 | If the sidecar exits, main must restart it within 3 s and log the event, without affecting renderers. | US-44 | Fault-injection test |
| FR-15 | A cloud ASR adapter (Deepgram) must be available behind the same port, off by default. While it is primary, a local engine must stay warm on the same audio, so a network drop falls back with no gap. | US-42, US-43 | Contract tests + cable-pull test |
| FR-16 | Audio capture must be owned by an `AudioSource` that opens the device once and fans frames out to every running engine, with level metering and optional recording to disk. | US-41 | Contract tests |
| FR-17 | Real-time factor must be measured with partials on and the full app running, not the sidecar alone. | US-43 | Eval harness |

### Detection and queue

| ID | Requirement | Stories | Verified by |
| --- | --- | --- | --- |
| FR-20 | The reference parser must handle book names, abbreviations, ordinals ("first Corinthians"), spoken numbers to 176, ranges (including across chapters), whole chapters, and "chapter X verse Y" forms. | US-11, US-18 | 300-phrase golden set |
| FR-21 | The parser must resolve "verse N", "chapter N" and "the next verse" against the passage context owned by `service` (FR-70), which expires after 10 minutes or a new book. | US-12 | Unit |
| FR-22 | Detections must be validated against the selected translation's versification and carried as canonical refs; a verse missing from that translation must show as "not in this translation", not as nothing. | US-11 | Property tests + versification fixtures |
| FR-23 | The queue must merge the same verse within 60 s, suppress a dismissed verse for 60 s, rank by confidence then recency, and show at most 6 cards. | US-11, US-14 | Unit |
| FR-24 | Auto-send must be off by default and limited to confirmed `verse.explicit` detections at or above a configurable threshold (default 0.9) on calibrated confidences. | US-16 | Unit + calibration report |
| FR-25 | Paraphrase detection must combine vector search (bge-small, ONNX) and BM25 (FTS5) and only emit after two consecutive windows agree. | US-17 | Eval harness |
| FR-26 | Paraphrase detections must never auto-send. | US-17 | Unit |
| FR-27 | The reference parser must run on partials as well as finals; a hit in a partial must produce a provisional card that the final confirms or retracts. A hit whose reference ends in trailing number words must be held until a later revision or about 300 ms; each new revision must retract the segment's superseded provisional detections at once. | US-11 | Golden transcripts with growing partials |
| FR-28 | Detector confidences must be calibrated on held-out labelled data before any threshold uses them, and recalibrated when a detector or ASR model changes. | US-16 | Eval harness |
| FR-29 | Detection cards must appear only while the current plan item is a sermon or scripture item or the operator has turned listening on; auto-send must fire only during a sermon item, never while blackout or clear is on, and never within 5 s of a manual Go or page change. The book-name prompt must be off during songs, and segments flagged as likely hallucinations must be dropped. | US-16, US-19 | Unit + worship negative set |

### Lyrics

| ID | Requirement | Stories | Verified by |
| --- | --- | --- | --- |
| FR-30 | The line follower must be a pure, deterministic function of song, arrangement and segments, with an operator `jump` that resets its state; every partial it consumes must be logged so replay reproduces a live run. | US-22, US-23 | Unit + replay |
| FR-31 | Manual navigation (arrows, section hotkeys) must work with ASR off. | US-22 | Playwright |
| FR-32 | The Twi normalizer must fold ɛ to e and ɔ to o, drop tone marks, and apply per-dialect variant tables for Asante, Akuapem and Fante. | US-24 | Unit with variant fixtures |
| FR-33 | Twi lyric following must only be enabled if the M0c recording test meets its agreed threshold. | US-24 | M0c report |
| FR-34 | Song identification must never put lyrics live without operator confirmation. | US-25 | Unit |
| FR-35 | Normalizers must apply Unicode NFD before removing combining marks, keep display text in NFC, and store a `normalizer_version` with `norm`/`phon` so the library is re-normalized when rules change; Twi variant tables are data, not code. | US-24 | Unit |

### Output

| ID | Requirement | Stories | Verified by |
| --- | --- | --- | --- |
| FR-40 | Each output role (main, stage, stream, NDI) must render from a `Scene` built by `output-model`, using one shared React renderer. | US-30, US-33, US-35 | Snapshot tests |
| FR-41 | Output windows must be frameless and full-screen on the chosen display, and must recover when a display is unplugged and replugged. | US-30 | Manual test |
| FR-42 | Themes must be JSON validated by a zod schema; invalid themes must be rejected with a readable error; the editor must report characters (ɛ, ɔ, Ɛ, Ɔ, tone marks, anything in the library) the theme's fonts cannot draw. | US-32 | Unit |
| FR-43 | Long verses must be split into pages by the hidden layout renderer, with the output fonts, before the content can go live; output renderers must shrink text to fit if their own measurement disagrees; `operator.page` must be bounded by the page count. | US-18 | Snapshot tests + layout cache tests |
| FR-44 | The local web server must bind to 127.0.0.1 by default, require a per-install token on every request and check the WebSocket `Origin`; LAN access (a stage tablet, or vMix on another computer) requires a setting and a pairing code. | US-35, US-48 | Integration |
| FR-45 | NDI output must send 1920x1080 at 30 fps from an offscreen window, through the NDI library chosen at the start of M10. | US-36 | Soak test |
| FR-46 | The console must show a preview pane rendered from the same `Scene` and theme as the main output, updated before Go. | US-15 | Snapshot + Playwright |
| FR-47 | Blackout and clear-text must be single-key actions applied by every output role, locally in each renderer as soon as the event arrives. | US-31 | Playwright + fault injection |
| FR-48 | Themes must have an attribution slot that shows the translation's `copyright_text` and the song's `copyright` line when present. | US-32 | Snapshot tests |

### After the service

| ID | Requirement | Stories | Verified by |
| --- | --- | --- | --- |
| FR-50 | Every event except level, tick and metrics events must be appended to `session_log` with its schema version; each version bump must ship an upcaster so old logs replay against a new build. | US-52 | Replay test |
| FR-51 | Publishing must send only reviewed sermon records to one Supabase project for this church; no multi-tenant schema. | US-52, US-53 | Integration |
| FR-52 | LLM features (AI slides) must go through the `llm` port, be off when offline, and never send content live without review. | US-50 | Unit |
| FR-53 | Transcript text in `session_log` must be pruned after a configurable retention period (default 90 days, confirmed by Jeremiah); detection, operator and live events are kept. | US-52 | Unit |
| FR-54 | Published sermon records must be readable only when published (row-level security), and the review screen must allow redaction before publishing. | US-52, US-53 | Integration |

### Reliability

| ID | Requirement | Stories | Verified by |
| --- | --- | --- | --- |
| FR-60 | `service` must snapshot the live state (live, preview, plan cursor, wall-clock timers, passage context, blackout) to `live_state` on every change. | US-46 | Unit |
| FR-61 | After any restart, "Resume service" must restore the snapshot and show the last scene on every output within 10 s. | US-46 | Fault injection (kill the app) |
| FR-62 | Output renderers must keep their last scene when they lose the bus and pick up the current one on reconnect. | US-46 | Fault injection |
| FR-63 | `service`, `queue` and `output-model` must run in the control plane (main), never beside detectors; every control-plane handler must finish in under 5 ms; heavy writes go to the maintenance process (FR-68). | US-31 | Long-task monitor + fault injection |
| FR-64 | State topics must be retained: a new subscriber must get the last value at once. | US-35, US-46 | Bus contract tests |
| FR-65 | `operator.go` and `live.request` must carry the resolved content and the queue version, so Go needs no lookup and cannot race a queue change. | US-15, US-16 | Unit |
| FR-66 | In-service mode must block display sleep and the screen saver, pause auto-update and downloads, warn about a pending Windows restart, remind about Do Not Disturb and hide the cursor on outputs. | US-47 | Manual checklist |
| FR-67 | Cross-process port calls must use the typed RPC with a deadline and a `Result` error; the engine worker must read the database through its own read-only connection. | US-31 | Contract tests |
| FR-68 | Import, backup, restore, retention pruning, re-normalizing, large migrations and checkpoints must run in the maintenance process, in small transactions, and must be refused or queued during in-service mode. | US-31, US-45 | Fault injection (backup with a verse live) |
| FR-69 | Blackout and clear must carry the live-state version they produce; a renderer must hold the override until a scene with at least that version arrives, and must never draw a scene older than the last one drawn. `operator.go` must reach `service` only. | US-31 | Bus test (Go then blackout, scene delayed) |
| FR-70 | `service` must own the passage context and lock and publish them as a retained `context.changed`; `scripture-ref` must only propose changes and keep a cache. | US-12, US-13 | Fault injection (worker restart with lock on) |
| FR-71 | Audio status, level and local engine status must reach main over the sidecar's control channel; frames must go through a bounded ring that drops the oldest frames, never blocks capture, and reports drops. | US-41, US-44 | Fault injection (worker stall) |

## Non-functional requirements

| ID | Requirement | Target | Verified by |
| --- | --- | --- | --- |
| NFR-01 Latency | Time from the end of the spoken reference words (from labelled word timings, not the end of the segment) to its card in the queue, provisional cards included | p90 under 2.5 s on the reference machine with the full app running | Eval harness |
| NFR-02 Go-live speed | Time from clicking Go to pixels on the main output, including while the engine worker is busy | under 150 ms | Playwright timing + fault injection |
| NFR-03 Blackout | Time from blackout key to a black screen, including while the engine worker is busy | under 100 ms | Playwright timing + fault injection |
| NFR-04 Precision | Explicit-reference detection precision on the whole labelled corpus (200+ citations), reported with a 95% confidence interval | 95% or better, never lower than the last release beyond the interval | CI quality gate |
| NFR-05 Recall | Explicit-reference detection recall on the labelled corpus | 85% or better | Eval harness |
| NFR-06 ASR speed | Real-time factor of the default local model, with partials on and the full app running | under 0.5 on the reference machine | M0b spike, nightly eval |
| NFR-07 Memory | Total app memory during a 2-hour service with ASR running | under 3 GB, no steady growth | Soak test |
| NFR-08 Stability | Crash-free operation | Two-hour soak test with recorded audio and no renderer restarts | Release checklist |
| NFR-09 Offline | Phase 1 and 2 features with the network unplugged | All work; cloud features show a clear offline state | Manual test |
| NFR-10 Startup | Cold start to a ready console | under 10 s on the reference machine | Manual timing |
| NFR-11 Privacy | Audio and transcripts stay on the machine unless a cloud adapter is turned on; publishing needs review | Enforced in code and settings | Code review + test |
| NFR-12 Accessibility | Console usable by keyboard alone; output text meets WCAG AA contrast with built-in themes | Every console action has a shortcut | Playwright + contrast check |
| NFR-13 Maintainability | Module boundaries enforced; feature packages depend only on `contracts` and `kernel` | Lint fails on violations | CI |
| NFR-14 Test speed | Unit test suite runtime | under 30 s | CI |
| NFR-15 Licensing | No unlicensed Bible text or lyrics are shipped in the installer | KJV, ASV, WEB, BSB only | Release checklist |
| NFR-16 Provisional precision | Share of provisional cards that show the right reference, and wrong provisional cards shown per citation, on the labelled corpus | 90% or better, and at most 0.2 wrong cards per citation (starting targets, to be set at M0b) | Eval harness |
| NFR-17 Worship false citations | Cards reaching the queue during songs with listening off; false citations per hour of music with listening forced on | None with listening off; reported with listening on | Eval harness on the worship negative set |

## Traceability

Every story in [12-user-stories.md](12-user-stories.md) with priority Must maps to at least one FR or NFR above. When a story or requirement changes, update both files in the same pull request and keep the IDs stable; retire an ID rather than reuse it.

---

[← 12-user-stories.md](12-user-stories.md) · [Index](README.md) · [14-mvp-build-plan.md →](14-mvp-build-plan.md)
