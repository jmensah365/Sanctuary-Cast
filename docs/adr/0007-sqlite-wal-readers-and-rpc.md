# ADR 0007: SQLite in WAL with one writer, read-only readers, and a typed RPC

- Status: Accepted; amended by [ADR 0010](0010-maintenance-writer.md) (heavy writes move to a maintenance process)
- Date: 2026-12-13
- Amends: [ADR 0003](0003-sqlite-only-local-store.md), [ADR 0004](0004-event-bus-module-boundaries.md)
- Addresses: architecture review findings 5, 19

## Context
`better-sqlite3` is synchronous. With the database only in main, an FTS5 or vector query would block every event the bus routes, including the projector's. The bus was pub/sub only, so a module in the engine worker calling a store port had no defined mechanism, timeout or error shape. `sqlite-vec` is still a 0.1.x release.

## Decision
- Open the database in WAL mode. Main holds the only writer connection and does only point reads and small writes (live-state snapshot, plan edits, `session_log` batches).
- The engine worker opens its own read-only connection for FTS5, vector and verse lookups.
- Port calls that must cross processes use a small typed RPC in `kernel` over the existing `MessagePort`s: `{ rpcId, method, args, deadlineMs }` answered with a `Result`; methods and schemas live in `contracts/rpc.ts`; default deadline 500 ms.
- `sqlite-vec` stays behind `VectorIndex`; the fallback is brute-force cosine over an in-memory `Float32Array` (~90k vectors of 384 dims), which needs no extension.

## Consequences
- Search never blocks the bus.
- Two kinds of cross-process call exist (events and RPC), so `contracts` documents which ports are RPC-able.
- Writes from the engine worker (rare) go through RPC to main.
