# Risks, decisions and open questions

The two biggest risks are live accuracy (English sermons and sung Twi) and content licensing; both are tested or settled before the features that depend on them.

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Wrong verse on screen | Lost operator and congregation trust | Approval by default, auto-send only for confirmed explicit hits above 0.9 during a sermon item, precision gate in CI; trailing-edge hold and supersede rules keep wrong provisional cards off the queue |
| False citations during worship | A lyric or a hallucinated "Romans 8" replaces the song on screen | Listening only during sermon and scripture items; no book-name prompt during songs; hallucination guard; worship audio as a negative test set |
| Heavy jobs during a service | A backup or import freezes Go and blackout | Heavy jobs run in the maintenance process and are refused or queued during a service ([ADR 0010](adr/0010-maintenance-writer.md)) |
| Slow transcription on old laptops | Verses arrive too late to be useful | M0b compares whisper.cpp with streaming models under full app load; partials feed provisional cards; model picker; warm cloud fallback |
| App crash mid-service | Blank projector, lost place in the service | Control plane isolated from heavy work; live state snapshotted on every change; "Resume service" within 10 s ([ADR 0009](adr/0009-persist-live-state.md)) |
| Windows interrupting a service | Sleep, notifications or an update restart on the projector | In-service mode: power-save blocker, paused updates, pending-restart warning, Do Not Disturb reminder |
| Native packaging | Installer breaks late, antivirus flags the bundle | C++-only sidecar, hoisted `node_modules`, installer proven with one native module in step 0 |
| Sung Twi over music | Twi following may not work | M0c recording test before any Twi code; manual fast search as the fallback |
| Bible licensing | Cannot ship NIV, ESV, NKJV, NLT | Ship KJV, ASV, WEB, BSB; NKJV needed by the church, so get a license from its publisher (Thomas Nelson / HarperCollins Christian Publishing) and import it locally; `license_ok` flag blocks unlicensed imports |
| Lyrics licensing | CCLI obligations for worship songs | The church enters its own lyrics and handles CCLI reporting outside the app (CCLI tracking not needed) |
| Twi Bible text | Needs publisher license | Schema ready; feature waits on a license |
| Two presentation apps during the MVP | Operators juggle two tools fighting over the projector | Manual songs (M4b) right after M4 |
| Scope creep | MVP slips | Phase 1 is fixed to M1 to M4b; new ideas go into an ADR and a later milestone |

**Decisions recorded as ADRs**

- [ADR 0001](adr/0001-electron-over-tauri.md): Electron over Tauri, to keep the stack in Node with NDI bindings.
- [ADR 0002](adr/0002-asr-in-native-sidecar.md): ASR in a native sidecar process, not in Node, behind a JSON-lines protocol.
- [ADR 0003](adr/0003-sqlite-only-local-store.md): SQLite (Drizzle, FTS5, `sqlite-vec`) as the only local store; Supabase only for publishing.
- [ADR 0004](adr/0004-event-bus-module-boundaries.md): One typed event bus in main; feature modules never import each other.
- ADR 0005 (reserved): default ASR model and settings, written at the end of M0b.
- [ADR 0006](adr/0006-control-plane-compute-plane.md): Control plane (service, queue, output-model) in main; compute plane (transcript, detectors) in the engine worker; priority and retained topics.
- [ADR 0007](adr/0007-sqlite-wal-readers-and-rpc.md): SQLite in WAL with one writer and read-only readers; typed RPC for cross-process port calls.
- [ADR 0008](adr/0008-audio-source-and-cpp-sidecar.md): An `AudioSource` port owns capture and fans frames out to engines; the production sidecar is C++ only.
- [ADR 0009](adr/0009-persist-live-state.md): Persist live state and resume after a crash.
- [ADR 0010](adr/0010-maintenance-writer.md): Heavy writes run in a maintenance process, never in main.
- [ADR 0011](adr/0011-scene-ordering-and-layout.md): Scenes ordered by version so blackout cannot be undone by a stale scene; pagination in a hidden layout renderer.
- [ADR 0012](adr/0012-context-owned-by-service.md): Passage context and lock owned by `service`.
- [ADR 0013](adr/0013-audio-status-and-frame-backpressure.md): Audio status over the sidecar's control channel; frames through a bounded ring.

**Answered questions (2026-12-13)**

| Question | Answer | What it changes |
| --- | --- | --- |
| Product name | "Sanctuary Cast" stays a placeholder for now | Nothing yet; keep the name in one constant and the app manifest so a rename is cheap |
| Target platforms | Windows first, Mac-ready | Package and support Windows 10/11 x64. Keep the code portable and build and test on macOS in CI; a signed, notarized Mac installer waits until needed ([ADR 0014](adr/0014-mac-ready-windows-first.md)) |
| Twi dialects | Asante, Akuapem and Fante | Normalizer variant tables for all three; test KASA-42 on Akuapem early, as its reported WER is higher there (41.6%) |
| Companion app audience | Only this church | Single tenant: one Supabase project, no church accounts, no multi-tenant schema |
| Cloud services | Allowed, offline preferred; pick whatever speeds up development and makes it reliable | Offline is the default path; cloud adapters are allowed as fallbacks and dev shortcuts (see [00-overview.md](00-overview.md) principle 2) |
| Transcript retention | Keep sermon transcript text for 90 days; no audio kept unless recorded on purpose | Retention setting defaults to 90 days ([04-data-model.md](04-data-model.md), FR-53) |
| Sermon language | Preached primarily in English | English-only default ASR; Twi citations are a Could item, sized from the labelled corpus ([06](06-transcription-and-scripture.md)) |
| Interpretation | Never used; sermons are not interpreted | No interpreted-sermon recordings needed in the corpus |
| Livestream | Iriun webcams and vMix stream to YouTube (2026-12-14); M6 stays in Phase 2 | The stream output targets a vMix browser input (and NDI in M10) instead of OBS; optional vMix control through its HTTP API |

**Open questions**

- [ ] Does vMix run on the same computer as this app, or on another one? (Same computer: localhost works; another: turn on LAN access, or use NDI.)
- [ ] Final product name and visual identity.
- [ ] Which mixer or audio interface supplies the church's sound? Needed before M0b: it decides whether the app takes a USB line feed from the mixer or a room mic.
- [ ] What are the NKJV license's on-screen attribution terms? Record them in `translation.copyright_text` when the grant arrives.
- [ ] Is a code-signing certificate worth buying? Signing is now a Should, so it cannot block M1.

---

[← 10-roadmap.md](10-roadmap.md) · [Index](README.md) · [12-user-stories.md →](12-user-stories.md)
