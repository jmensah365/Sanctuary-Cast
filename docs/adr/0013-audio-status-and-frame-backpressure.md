# ADR 0013: Audio status over the control channel; frames through a bounded ring

- Status: Accepted
- Date: 2026-12-13
- Amends: [ADR 0008](0008-audio-source-and-cpp-sidecar.md)
- Addresses: architecture review 2, finding 6 ([16-architecture-review-2.md](../16-architecture-review-2.md))

## Context
Audio status, level and engine health reached main only through the engine worker, so a busy or restarting worker froze the level meter and delayed "device lost". The frame pipe had no backpressure rule, so a stalled worker could fill it and block the sidecar's capture thread.

## Decision
- The stdio control channel between main and the sidecar carries, besides `start`, `stop`, `health` and `metrics`: `audio.status`, `audio.level` (throttled to 10 per second), local engine status and configuration commands. Main publishes them on the bus and turns `audio.config.changed` into a control command.
- The named pipe carries only PCM frames and segments to the engine worker.
- The sidecar writes to the pipe from a bounded ring buffer (about 5 s of audio) on its own thread. When the ring is full it drops the oldest frames and counts them; capture and local decoding never block. Dropped frames are reported in `asr.metrics`.
- After a restart the engine worker re-attaches to the pipe and resumes from the newest frame.
- The client code splits into `sidecar-supervisor` (main) and `sidecar-stream` (engine worker).

## Consequences
- The tech lead sees "device lost" and the level meter even while the worker is busy or restarting.
- A worker stall loses at most what overflows the ring, and the count shows it.
