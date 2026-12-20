# Sanctuary Cast design docs

Sanctuary Cast (working name) is a local-first desktop app that listens to a live service and puts the right verse, lyric or slide on screen, with the operator always in control. These docs are the design spec, split so each module owner reads only what they need.

## Start here

| File | Read it when you are |
| --- | --- |
| [00-overview.md](00-overview.md) | New to the project: purpose, scope by phase, design principles |
| [01-architecture.md](01-architecture.md) | Working out where code runs: processes, layers, the dependency rule |
| [02-repo-layout.md](02-repo-layout.md) | Adding a package or wondering where something lives |
| [03-module-contracts.md](03-module-contracts.md) | Writing or changing a module, port or adapter |
| [04-data-model.md](04-data-model.md) | Touching the database, content import or runtime state |
| [05-event-bus.md](05-event-bus.md) | Adding or consuming an event; tracing latency |
| [06-transcription-and-scripture.md](06-transcription-and-scripture.md) | Working on ASR, the reference parser, paraphrase search or the queue |
| [07-lyrics-and-twi.md](07-lyrics-and-twi.md) | Working on songs, lyric following or the Twi path |
| [08-output-and-integrations.md](08-output-and-integrations.md) | Working on scenes, themes, windows, the vMix stream output, NDI or the companion app |
| [09-testing.md](09-testing.md) | Writing tests, fixtures or accuracy evals |
| [10-roadmap.md](10-roadmap.md) | Planning work: phases, milestones, exit criteria |
| [11-risks-and-open-questions.md](11-risks-and-open-questions.md) | Checking risks and what is still undecided |
| [12-user-stories.md](12-user-stories.md) | Deciding what to build next or writing acceptance tests |
| [13-technical-requirements.md](13-technical-requirements.md) | Checking what the code must do and the targets it must meet |
| [14-mvp-build-plan.md](14-mvp-build-plan.md) | Starting implementation: the MVP in 28 ordered steps, 0 to 27 (M0a to M4b) |
| [15-architecture-review.md](15-architecture-review.md) | Checking why the architecture changed: 30 review findings, each marked addressed or deferred |
| [16-architecture-review-2.md](16-architecture-review-2.md) | Checking the second review: 28 findings on whether the first fixes hold; all 7 High fixed, the rest open until their build step |
| [adr/](adr/) | Asking why a big technical choice was made (see Decisions below) |

## Decisions (ADRs)

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](adr/0001-electron-over-tauri.md) | Electron over Tauri | Accepted |
| [0002](adr/0002-asr-in-native-sidecar.md) | ASR in a native sidecar | Accepted, amended by 0008 |
| [0003](adr/0003-sqlite-only-local-store.md) | SQLite as the only local store | Accepted, amended by 0007 |
| [0004](adr/0004-event-bus-module-boundaries.md) | One typed event bus; modules never import each other | Accepted, amended by 0006 and 0007 |
| 0005 | Default ASR model and settings | Reserved; written at the end of M0b (build plan step 3) |
| [0006](adr/0006-control-plane-compute-plane.md) | Control plane in main, compute plane in the engine worker | Accepted, amended by 0011 and 0012 |
| [0007](adr/0007-sqlite-wal-readers-and-rpc.md) | SQLite WAL with one writer and read-only readers; typed RPC | Accepted, amended by 0010 |
| [0008](adr/0008-audio-source-and-cpp-sidecar.md) | `AudioSource` owns capture; C++-only production sidecar | Accepted, amended by 0013 |
| [0009](adr/0009-persist-live-state.md) | Persist live state and resume after a crash | Accepted |
| [0010](adr/0010-maintenance-writer.md) | Heavy writes run in a maintenance process, never in main | Accepted |
| [0011](adr/0011-scene-ordering-and-layout.md) | Scene ordering by version; pagination in a layout renderer | Accepted |
| [0012](adr/0012-context-owned-by-service.md) | Passage context and lock are owned by `service` | Accepted |
| [0013](adr/0013-audio-status-and-frame-backpressure.md) | Audio status over the control channel; frames through a bounded ring | Accepted |
| [0014](adr/0014-mac-ready-windows-first.md) | Mac-ready code, Windows-only packaging for now | Accepted |

## Keeping these docs useful

- This folder (`design-spec/docs/`) is the source of truth for the spec. The Claude Doc "Sanctuary Cast: modular design spec" is a summary of 00 to 11 kept in step with this folder (last synced 2026-12-13).

- Each package's `README.md` links to the doc section that defines its contract; the doc stays the source of truth for cross-module rules.
- A change to a port, event or table updates the matching doc in the same pull request.
- A new big choice gets a new ADR (`adr/NNNN-title.md`); old ADRs are superseded, never edited away.
