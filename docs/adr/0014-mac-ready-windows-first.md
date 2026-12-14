# ADR 0014: Mac-ready, Windows first

**Status:** Accepted (2026-12-14)

## Context

The church runs services on a Windows laptop, and the stream PC runs vMix, which is Windows only. Jeremiah develops on a Mac and may want to run the app from a Mac later. Porting a Windows-only codebase later would cost about 2 to 3 weeks, mostly rewriting audio capture; keeping it portable from the start costs a few days. A Mac installer needs an Apple Developer account ($99 a year), signing and notarization, and auto-update on macOS only works for signed apps.

## Decision

- Windows 10/11 x64 stays the only supported, packaged platform.
- The code stays portable: audio capture through miniaudio (WASAPI on Windows, Core Audio on macOS); the C++ sidecar builds with CMake on both; secrets use Electron `safeStorage`; Windows-only behaviour lives behind adapters.
- CI runs install, lint, type-check and tests on `macos-latest` as well as `windows-latest`. Installers are built on Windows only.
- Mac packaging (.dmg), signing, notarization and the microphone-permission entitlement are deferred until a Mac is needed for services.

## Consequences

- Adds a few days across steps 0, 3, 12 and 14. A later Mac release costs about 1 to 1.5 weeks (packaging, signing, notarization, Mac testing).
- Display handling and permissions are not tested on macOS until then.
