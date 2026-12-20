# ADR 0006: Split a control plane from a compute plane

- Status: Accepted; amended by [ADR 0011](0011-scene-ordering-and-layout.md) (priority ordering, versions, pagination) and [ADR 0012](0012-context-owned-by-service.md) (passage context)
- Date: 2026-12-13
- Addresses: architecture review findings 1, 10 ([15-architecture-review.md](../15-architecture-review.md))

## Context
The first design ran `service`, `queue` and `output-model` in the engine worker beside `scripture-semantic` (ONNX) and `lyrics` scoring. Node runs a worker's JavaScript on one thread, so Go and blackout waited behind any embedding batch or scoring pass, and NFR-02 (Go under 150 ms) and NFR-03 (blackout under 100 ms) held only when the worker was idle. Late joiners (a reloaded output, a reconnected OBS source) also had no way to get the current scene.

## Decision
- **Control plane in Electron main:** the bus, `service`, `queue`, `output-model` and the single SQLite writer. Every handler there must finish in under 5 ms; heavy queries and ML are not allowed in main.
- **Compute plane in the engine worker:** `transcript`, all detectors, cloud ASR adapters and search. ONNX inference runs on a `worker_thread` inside it. Detectors only emit events; they can never block Go.
- **Priority topics:** `operator.go`, `operator.blackout` and `operator.clear` go straight to output renderers as well as to `service`; renderers apply blackout and clear locally at once. `operator.go` carries the resolved content, so no lookup sits on the Go path.
- **Retained topics:** state topics (`scene.updated`, `live.changed`, `queue.updated`, `service.item.changed`, `timer.state`, status topics) keep their last value per key and send it to new subscribers.

## Consequences
- Go and blackout latency no longer depend on detection load; a fault-injection test holds the engine worker busy for 2 s and asserts both targets.
- An engine worker crash only delays suggestions.
- Main must stay disciplined; a long-task monitor flags any handler over 5 ms.
- Electron main crashing still closes every window; [ADR 0009](0009-persist-live-state.md) covers recovery from that.
