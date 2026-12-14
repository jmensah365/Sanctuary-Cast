# Overview, scope and design principles

Sanctuary Cast (working name) is a local-first desktop app that listens to a live service and puts the right verse, lyric or slide on screen, with the operator always in control. It takes ideas from Pewbeam's feature set but has its own name, look and code. This spec turns the earlier build plan and the Twi song note into module contracts that let the app grow without each new feature touching every other.

**Platform.** Windows 10/11 (x64) is the target. The code stays Mac-ready (cross-platform audio, CMake sidecar, a macOS CI job), but a signed Mac installer waits until it is needed ([ADR 0014](adr/0014-mac-ready-windows-first.md)). **Audience.** One church, so there is no multi-tenant design. **Language.** Sermons are preached primarily in English; worship is sung in English and Twi (Asante, Akuapem and Fante).

**Scope by phase.** Phase 1 covers explicit verse detection, the operator queue, one output screen, crash-safe live state and a manual song library (M4b), so the church can run whole services from this app. Phase 2 adds paraphrase detection, stage display, timers and a livestream output for vMix (the church streams to YouTube with Iriun webcams and vMix). Phase 3 adds NDI, English and Twi lyric following, AI slides and the companion app.

**Design principles**

1. **Operator approval by default.** A wrong verse on screen costs more trust than a late one. Nothing goes live without a click unless the operator turns on auto-send above a threshold.
2. **Offline by default, cloud where it helps.** The service must run with the internet down, so every feature has an offline path. Cloud adapters (transcription, LLM calls, Supabase sync) are allowed where they speed up development or improve reliability, for example as a fallback when local transcription falls behind. They are never required for a service to run.
3. **Pure core, thin shells.** Detection, matching and service-state logic live in plain TypeScript packages with no Electron, React or I/O imports. They are testable with recorded text alone.
4. **Modules talk through typed events and ports.** A module never imports another module's internals. It depends on a contract package and receives adapters at startup.
5. **Every pipeline is replayable.** Audio and transcripts can be recorded and replayed through the same code path, so accuracy regressions show up in CI, not on Sunday.
6. **Content is data.** Bibles, songs, themes and service plans are versioned data files or database rows, never code.
7. **Licensing is a first-class field.** Every translation and song carries its license and copyright line, so the app can block what a church is not entitled to show and credit what it shows.
8. **The screen never waits and never forgets.** Go, blackout and clear run on a control plane that no slow work can block, and the live state survives a crash or restart (see [01-architecture.md](01-architecture.md)).

---

[Index](README.md) · [01-architecture.md →](01-architecture.md)
