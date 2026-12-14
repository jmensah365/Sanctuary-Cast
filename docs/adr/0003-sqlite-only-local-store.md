# ADR 0003: SQLite as the only local store

- Status: Accepted; amended by [ADR 0007](0007-sqlite-wal-readers-and-rpc.md) (WAL, one writer in main, read-only readers in workers; `sqlite-vec` has an in-memory fallback)
- Date: 2026-12-13

## Context
A service must run with the internet down. The app needs relational content, full-text search (BM25) and vector search over about 31k verses.

## Decision
Use one SQLite file per church with Drizzle migrations, FTS5 for keyword search and `sqlite-vec` for embeddings. Supabase is used only to publish sermons and for accounts (Phase 3).

## Consequences
- No server to install; backups are one file.
- Multi-machine sync is out of scope until Phase 3.
