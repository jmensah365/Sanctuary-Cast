# ADR 0004: One typed event bus; feature modules never import each other

- Status: Accepted; amended by [ADR 0006](0006-control-plane-compute-plane.md) (which modules run where; priority and retained topics) and [ADR 0007](0007-sqlite-wal-readers-and-rpc.md) (typed RPC beside events)
- Date: 2026-12-13

## Context
Detection, lyrics, queue, service and output will grow independently. Direct imports between them would make every new feature touch every other.

## Decision
Define all events once in `packages/contracts` as a zod discriminated union. A single bus in Electron main routes them to workers and renderers over `MessagePort`s. Feature modules depend only on `contracts` and `kernel`; a lint rule (`dependency-cruiser` or `eslint-plugin-boundaries`) fails the build on cross-module or adapter imports.

## Consequences
- Modules can move between processes or be removed without changing callers.
- Every event is validated and can be logged and replayed.
- Adding an event means editing `contracts`, which is a deliberate, reviewable step.
