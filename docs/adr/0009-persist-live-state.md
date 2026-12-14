# ADR 0009: Persist live state and resume after a crash

- Status: Accepted
- Date: 2026-12-13
- Addresses: architecture review finding 2

## Context
`LiveState` was held only in memory. A crash or restart of the app or of Windows mid-service blanked the projector and lost the plan position, preview, timers and passage context, leaving the operator to rebuild from memory in front of the congregation.

## Decision
- `service` writes a snapshot of `LiveState` (live and preview content, plan cursor, timers as wall-clock start times, passage context and lock, blackout and clear) to the single `live_state` row on every change. It is a few kilobytes and a synchronous write under WAL.
- On start, if a snapshot is from the last 6 hours and its service is still marked live, the console offers "Resume service", which restores the snapshot and the last scene to every output. Optional auto-resume when the snapshot is under 5 minutes old.
- Output renderers keep drawing their last scene when they lose the bus, and pick up the retained scene on reconnect.
- A small watchdog relaunches the app if main exits unexpectedly during in-service mode.

## Consequences
- New requirements FR-60 to FR-62; a fault-injection test kills the whole app and checks outputs are restored within 10 s.
- `LiveContent` must hold everything needed to redraw (resolved verse text, song revision), which it does.
