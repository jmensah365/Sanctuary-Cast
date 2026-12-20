# Repo and package layout

One pnpm monorepo, TypeScript everywhere except the native ASR sidecar (C++) and the Python eval scripts. The package count starts small: modules begin as folders inside a few packages, and the boundary lint runs on folders, so splitting one out later is a move, not a redesign. The dependency rule is what matters, not the number of packages.

```text
sanctuary-cast/
  apps/
    desktop/              Electron main + preload + window wiring
      src/main/           lifecycle, windows, bus/RPC router, http/ws server, control plane wiring
      src/engine/         engine worker entry (compute plane wiring)
      src/maintenance/    maintenance process entry (import, backup, prune, migrations)
      src/renderer/       operator console (React + Vite)
      src/outputs/        output window entry (React), one bundle, many windows
    companion/            web app (Phase 3), reads published sermons from Supabase
  packages/
    contracts/            event types + versions, port interfaces, RPC types, zod schemas, IDs  (no deps)
    kernel/               event bus, RPC, clock, logger, Result, config loader
    scripture/            ref/       explicit reference parser + context tracker (pure)
                          semantic/  paraphrase search: hybrid BM25 + vector, rerank port  (Phase 2)
                          data/      book, alias and versification tables, verse maps
    service/              service/   plan, live state machine, timers, live-state snapshot (pure + port)
                          queue/     detection queue, confidence policy, auto-send rules (pure)
    output/               model/     scene graph from live content + theme (pure)
                          render/    React components that draw a scene
                          layout/    pagination with the renderer's fonts (runs in the hidden layout renderer)
                          themes/    theme schema, built-in themes, glyph coverage check
    lyrics/               core/      song model, normalizer, line follower (pure)  (M4b manual, M8 following)
                          twi/       Twi normalizer, phonetic keys, variant tables as data  (M9)
    store/                SQLite adapter (better-sqlite3 + Drizzle), migrations, WAL, read-only readers, maintenance jobs
    asr/                  transcript/ ASR + AudioSource ports, rolling buffer
                          sidecar-supervisor/ main: spawns the sidecar, control channel, audio status and level
                          sidecar-stream/     engine worker: reads frames and segments from the pipe
                          cloud/     Deepgram adapter (optional), Khaya adapter (M9)
    integrations/         vmix/, ndi/  (Phase 2 and 3)
    llm/                  LLM port + provider adapters (Phase 3)
    sync-supabase/        publish sermons (Phase 3)
    ui-kit/               shared console components
    test-fixtures/        recorded transcripts, audio manifests, golden files
  sidecars/
    asr-server/           C++ process (CMake, Windows and macOS): AudioSource (miniaudio, VAD, level, record) + local engines
  tools/
    eval/                 accuracy harness (WER, precision/recall with intervals, latency, calibration); Python allowed here only
    bible-import/         USFM/OSIS/JSON to SQLite, with versification mapping
    song-import/          paste, text, ProPresenter/OpenLP import
  docs/                   this spec; docs/adr/ for decisions
```

**Day-one packages (step 0):** `contracts`, `kernel`, `scripture`, `service`, `output`, `store`, `asr`, `ui-kit`, `test-fixtures`, `apps/desktop`. The rest are added when the milestone that needs them starts. A folder becomes its own package when it grows a second consumer or slows builds, not before.

**Rules that keep it fast as it grows**

- A package's `package.json` `exports` field lists only its public entry points (one per module folder); deep imports fail.
- Pure module folders (`scripture/ref`, `service/service`, `service/queue`, `output/model`, `lyrics/core`, `lyrics/twi`) may import only `contracts` and `kernel`. `dependency-cruiser` enforces this per folder, so the rule holds inside a package too.
- Each module folder has a `README.md` with its port list and the events it emits and consumes.
- `pnpm` uses `node-linker=hoisted` so electron-builder and native modules (`better-sqlite3`, `onnxruntime-node`) package cleanly; step 0 proves this with one native module in a real installer.
- Turborepo is optional on day one; plain `pnpm -r` scripts are enough until CI time hurts.
- Large data (Bible databases, ONNX models, audio fixtures) lives in a download step with checksums, never in package source.

---

[← 01-architecture.md](01-architecture.md) · [Index](README.md) · [03-module-contracts.md →](03-module-contracts.md)
