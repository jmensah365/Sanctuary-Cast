# Architecture overview

The app runs as five kinds of OS process, split into a **control plane** that must always answer within milliseconds and a **compute plane** that may be slow. Heavy ML and search work never shares a thread with the projector's control path, so a slow transcription chunk or embedding batch can delay a suggestion, but it can never delay Go, blackout or the picture on screen. See [ADR 0006](adr/0006-control-plane-compute-plane.md).

```mermaid
flowchart TB
  subgraph R[Renderer processes]
    C[Operator console]
    M[Main output]
    S[Stage output]
    O[vMix stream / NDI output]
  end
  subgraph MAIN[Electron main process: control plane]
    BUS[[Typed event bus + RPC]]
    SV[service + timers]
    Q[queue]
    OM[output-model]
    DBW[(SQLite writer, WAL)]
    WEB[Local web server]
  end
  subgraph ENG[Engine worker - utilityProcess: compute plane]
    TR[transcript]
    SR[scripture-ref]
    SS[scripture-semantic]
    LY[lyrics en + tw]
    DBR[(SQLite read-only)]
    INF[ONNX worker_thread]
  end
  subgraph ASR[ASR sidecar - native C++]
    AS[AudioSource: capture, VAD, level, record] --> MOD[Local ASR engines]
  end
  MW[Maintenance process: import, backup, prune]
  LR[Layout renderer: pagination]
  R <-- scenes down, operator actions up --> BUS
  BUS <-- events + RPC over MessagePort --> ENG
  BUS <-- RPC --> LR
  BUS <-- jobs, progress --> MW
  ASR -- status, level, health over stdio --> BUS
  ASR -- PCM frames and segments, bounded ring --> ENG
```

| Process | Runs | Why it is separate |
| --- | --- | --- |
| Electron main (control plane) | App lifecycle, windows, display picking, event bus and RPC router, `service` (live state, timers, plan cursor), `queue`, `output-model`, the single SQLite writer, local HTTP/WebSocket server | Everything Go, blackout and scene changes depend on lives here, and all of it is cheap. Nothing here may run a heavy query or ML call |
| Engine worker (Node `utilityProcess`, compute plane) | `transcript`, detectors (`scripture-ref`, `scripture-semantic`, `lyrics`), cloud ASR adapters, a read-only SQLite connection for FTS5 and vector search; ONNX inference on a `worker_thread` inside it | CPU-heavy and slow work kept off the control path; a crash or stall only delays suggestions and restarts without touching outputs |
| ASR sidecar (native C++ binary) | `AudioSource` (miniaudio capture: WASAPI on Windows, Core Audio on macOS, Silero VAD, level meter, optional recording), local ASR engines (whisper.cpp, sherpa-onnx models, Twi models) | Native code and memory spikes isolated; engines swap without rebuilding the app. See [ADR 0008](adr/0008-audio-source-and-cpp-sidecar.md) |
| Renderers | Operator console, one window per output (main, stage, NDI offscreen), and a hidden layout renderer that paginates text with the output fonts | Each output can be reloaded or moved to another display alone, and keeps its last scene if it loses the bus. Text layout needs Chromium, which main does not have ([ADR 0011](adr/0011-scene-ordering-and-layout.md)) |
| Maintenance process (`utilityProcess`, on demand) | Heavy database and file jobs: Bible import, backup and media zip, retention pruning, re-normalizing, migrations, checkpoints | Big writes would freeze main's synchronous connection; refused or queued during a service ([ADR 0010](adr/0010-maintenance-writer.md)) |

**Control-plane budget.** Any handler in main must finish in under 5 ms. Main only runs point reads and small writes (WAL keeps both well under 1 ms); FTS5, vector and embedding work go to the engine worker, and every heavy write or file job goes to the maintenance process. A long-task monitor in main logs any handler over 5 ms in development and fails the soak test if one exceeds 20 ms.

**Fast path for screen control.** `operator.blackout` and `operator.clear` are priority topics delivered to the output renderers as well as to `service`, so a renderer blacks out or clears the moment the message arrives. Each carries the live-state version it produces, and a renderer keeps the override until a scene at least that new arrives, so an older scene can never undo it. `operator.go` is a priority message to `service` only; it carries the resolved, already paginated content (see [05-event-bus.md](05-event-bus.md)), so `service` never waits on the engine worker or on layout to put a verse live.

**Crash and restart.** `service` writes a snapshot of the live state to the `live_state` row on every change ([04-data-model.md](04-data-model.md)). After any restart (engine worker, main, or the whole laptop) the console offers "Resume service", which restores the last scene to every output. Output windows keep drawing their last scene if the bus disconnects. See [ADR 0009](adr/0009-persist-live-state.md).

| What fails | What the congregation sees | Recovery |
| --- | --- | --- |
| ASR sidecar | Nothing changes on screen | Main restarts it within 3 s; transcript resumes. Audio status and level reach main over the control channel even while the worker is busy ([ADR 0013](adr/0013-audio-status-and-frame-backpressure.md)) |
| Engine worker | Nothing changes on screen; no new cards for a few seconds | Restarted by main; re-attaches to the frame pipe; `scripture-ref` gets the passage context and lock from the retained `context.changed` ([ADR 0012](adr/0012-context-owned-by-service.md)) |
| A renderer | That one output, briefly | Reloaded; gets the current scene from the retained `scene.updated` topic |
| Electron main or the whole app | Output windows close with the app | Relaunch (watchdog or operator); "Resume service" restores every output within 10 s |

**Layers and the dependency rule.** Code sits in four layers, and imports only point downward.

1. **Apps** (`apps/desktop`, `apps/companion`): wiring only. They create adapters and pass them to modules, and decide which process each module runs in.
2. **Feature modules** (`scripture`, `lyrics`, `output`, `service`): the product logic, written against ports.
3. **Platform adapters** (`asr`, `store`, `ndi`, `llm`): the only code that touches native libraries, files or networks.
4. **Contracts and kernel** (`contracts`, `kernel`): event types, port interfaces, RPC types, IDs, result types, the event bus. No dependencies.

A lint rule (`dependency-cruiser`) fails the build when a feature module imports another feature module or an adapter. Feature modules only meet through events on the bus, or through ports whose calls may cross a process boundary over the typed RPC.

---

[← 00-overview.md](00-overview.md) · [Index](README.md) · [02-repo-layout.md →](02-repo-layout.md)
