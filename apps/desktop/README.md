# @sanctuary-cast/desktop

The Electron app. Empty until build-plan step 7.

| Folder            | Runs in                       | Role                                                                                       |
| ----------------- | ----------------------------- | ------------------------------------------------------------------------------------------ |
| `src/main`        | Electron main (control plane) | lifecycle, windows, bus/RPC router, service, queue, output model, the single SQLite writer |
| `src/engine`      | engine worker (compute plane) | detectors, ASR stream, search                                                              |
| `src/maintenance` | maintenance `utilityProcess`  | import, backup, prune, migrations                                                          |
| `src/renderer`    | operator console renderer     | React + Vite                                                                               |
| `src/outputs`     | output windows                | one bundle, many windows                                                                   |

This is the only place allowed to import across feature modules. See [docs/01-architecture.md](../../docs/01-architecture.md).
