# ADR 0008: An AudioSource port owns capture; the production sidecar is C++ only

- Status: Accepted; amended by [ADR 0013](0013-audio-status-and-frame-backpressure.md) (status over the control channel, bounded frame ring)
- Date: 2026-12-13
- Amends: [ADR 0002](0002-asr-in-native-sidecar.md)
- Addresses: architecture review findings 6, 18

## Context
Capture lived inside the whisper sidecar, so a cloud adapter had no audio, a Twi engine beside English would open the device twice, a warm local fallback behind the cloud engine was impossible, and recording fixtures needed a separate tool. Shipping a Python runtime in the sidecar also meant a large bundle, slow starts and antivirus false positives.

## Decision
- Add an `AudioSource` port: miniaudio capture (WASAPI on Windows, Core Audio on macOS), Silero VAD, level meter and optional recording to disk. It opens the device once and fans PCM frames out to every running `AsrEngine`.
- It runs in the native sidecar. Local engines in the sidecar read frames directly; Node-side engines (cloud) read a length-prefixed frame stream over a local named pipe.
- Main supervises the sidecar over stdio with JSON lines for control and health only (`start`, `stop`, `health`, `metrics`). Segments, levels and frames go to the engine worker over the named pipe.
- The production sidecar is C++ only (whisper.cpp, ONNX Runtime, sherpa-onnx). Python is allowed only in `tools/eval`.
- New events: `audio.level`, `audio.status`, `audio.config.changed`.

## Consequences
- Several engines can run at once on one device; the cloud fallback can keep a local engine warm.
- Twi candidates that only exist as Python models must be exported to ONNX or used through a cloud API before they can ship.
- The installer is proven in step 0 with one native module, not discovered at step 11.
