# ADR 0010: Heavy writes run in a maintenance process, never in main

- Status: Accepted
- Date: 2026-12-13
- Amends: [ADR 0007](0007-sqlite-wal-readers-and-rpc.md)
- Addresses: architecture review 2, finding 1 ([16-architecture-review-2.md](../16-architecture-review-2.md))

## Context
ADR 0007 gave main the only writer connection for point reads and small writes. Several planned jobs are large writes or file work: Bible and NKJV import with an FTS5 rebuild, re-normalizing the song library, retention pruning, large migrations, the backup (SQLite backup API plus zipping media) and WAL checkpoints. `better-sqlite3` is synchronous, so running any of them in main would freeze the bus, and Go and blackout with it.

## Decision
- A **maintenance process** (a short-lived Electron `utilityProcess`, started on demand) opens its own writer connection and runs every heavy job: import, backup and media zip, restore preparation, retention pruning, re-normalizing, migrations beyond the first-run schema, `VACUUM` and checkpoints.
- Jobs write in small transactions (at most about 500 rows or 20 ms each) with `busy_timeout = 2000`, so main's small writes interleave and never wait more than one transaction.
- Main's connection sets `wal_autocheckpoint = 0`; the maintenance process runs a `PASSIVE` checkpoint when idle and after each job, and a `TRUNCATE` checkpoint only outside a service.
- Heavy jobs are refused while in-service mode is on, or queued until it ends (the console says which). Retention pruning runs after the service ends.
- Main supervises the process, reports progress as `maintenance.progress` events, and can cancel a job.

## Consequences
- The control-plane budget (handlers under 5 ms) holds during backups and imports.
- Two writers now exist at times; SQLite serialises them, and the small-transaction rule bounds main's wait.
- A fault-injection test starts a backup with a verse live and asserts Go stays under 150 ms and blackout under 100 ms.
