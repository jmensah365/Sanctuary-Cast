# ADR 0002: Speech recognition in a native sidecar

- Status: Accepted; amended by [ADR 0008](0008-audio-source-and-cpp-sidecar.md) (capture moves to an `AudioSource` port; data flows over a named pipe, stdio carries control only)
- Date: 2026-12-13

## Context
Whisper and Twi ASR models are native or Python code with large memory spikes. A crash or stall must not freeze the console or the projector.

## Decision
Run VAD and ASR in a separate process (`sidecars/asr-server`) that speaks a JSON-lines protocol (`start`, `stop`, `segment`, `metrics`) over stdio. The app talks to it only through the `AsrEngine` port.

## Consequences
- whisper.cpp, faster-whisper, Twi models and cloud proxies are interchangeable.
- The sidecar must be built and shipped per platform.
