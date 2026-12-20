# ADR 0012: Passage context and lock are owned by service

- Status: Accepted
- Date: 2026-12-13
- Amends: [ADR 0006](0006-control-plane-compute-plane.md)
- Addresses: architecture review 2, finding 5 ([16-architecture-review-2.md](../16-architecture-review-2.md))

## Context
Passage context lived in two places: `scripture-ref` in the engine worker, and `LiveState.context` in main. No event carried detection-driven changes to main, the lock was an unretained topic, and after a worker restart or "Resume service" the worker had no way to get the context back.

## Decision
- `service` in main is the single owner of `{ passage, passageLocked, setAt }` (and the song context).
- `scripture-ref` sends `scripture.context.proposed` when a confirmed detection would change the passage. `service` applies it unless the context is locked or the proposal is older than the current context.
- `service` emits a retained `context.changed` on every change, including those from `live.changed`, `service.item.changed`, `operator.lock` and expiry (10 minutes).
- `operator.lock` goes to `service`. The worker keeps only a cache rebuilt from `context.changed`, so a restarted worker gets the current context and lock at once, and so does a resumed service.

## Consequences
- One round trip (a few milliseconds) between a confirmed citation and the context update; "verse eighteen" said in the same breath still resolves, because `scripture-ref` uses its own pending proposal until `context.changed` arrives.
- The context is in the live-state snapshot and survives every restart.
