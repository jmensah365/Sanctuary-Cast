# Data models and storage

All content lives in one local SQLite file per church, in WAL mode, managed by Drizzle migrations. Main holds a writer connection for small writes only; the engine worker opens its own read-only connection for search ([ADR 0007](adr/0007-sqlite-wal-readers-and-rpc.md)); heavy jobs (import, backup, prune, re-normalize, migrations, checkpoints) run in the maintenance process with its own writer, in small transactions, and never during a service ([ADR 0010](adr/0010-maintenance-writer.md)). Imported media lives in a managed folder next to the database. Supabase holds only what is published (Phase 3), so the app never needs the network to run a service.

Every table has `created_at` and `updated_at` (UTC milliseconds), for backup diffs and any future sync.

**Scripture**

| Table | Key columns | Notes |
| --- | --- | --- |
| `translation` | `id`, `name`, `lang`, `versification`, `license`, `license_ok`, `copyright_text` | `license` is `public_domain`, `open` or `licensed`; licensed rows need `license_ok = 1`. `versification` names the scheme (`kjv`, `original`, `lxx`, ...). `copyright_text` is the notice the license requires on screen (for NKJV, taken from the actual grant once it arrives) |
| `book` | `id` (USFM code), `ord` | 66 rows, shared by all translations |
| `versification` | `scheme`, `book_id`, `chapter`, `verse_count` | One row set per scheme; validation uses the selected translation's scheme |
| `verse_map` | `scheme`, `book_id`, `chapter`, `verse`, `canon_book`, `canon_chapter`, `canon_verse` | Only rows that differ from the canonical (KJV) scheme: Malachi 4, Psalm titles, 3 John 14/15 and similar |
| `book_alias` | `alias`, `book_id`, `lang` | "jn", "john", "first corinthians", "1 cor", and Twi book names (see [06](06-transcription-and-scripture.md)) |
| `verse` | `translation_id`, `book_id`, `chapter`, `verse`, `text` | PK on all four, in the translation's own numbering; FTS5 virtual table `verse_fts` for BM25. A verse a translation omits (for example Matthew 17:21 in some texts) simply has no row |
| `verse_embedding` | `canon_key`, `model`, `vec` (blob) | One translation embedded (BSB or WEB), keyed by canonical ref so every translation joins to the right verse; queried with `sqlite-vec`, or brute-force cosine in memory as the fallback |
| `lexicon_entry` | `strongs`, `lemma`, `gloss`, `lang` | Phase 3, from open Strong's data |

`getVerses` takes a canonical ref, maps it to the translation's numbering, and returns `not_in_translation` when the translation has no such verse, so the card can say so instead of showing nothing.

**Songs and lyrics**

| Table | Key columns | Notes |
| --- | --- | --- |
| `song` | `id`, `title`, `lang`, `authors`, `copyright`, `license`, `source`, `current_revision` | `lang` is a `SongLang`: `en`, `twi-asante`, `twi-akuapem`, `fante` or `mixed`. `copyright` is a free-text line shown on screen when the theme has an attribution slot (no CCLI tracking) |
| `song_revision` | `song_id`, `revision`, `saved_at` | Every save makes a new revision; old revisions are kept, so logs and replays always resolve |
| `song_section` | `song_id`, `revision`, `key`, `kind`, `label`, `ord` | `key` (for example `v1`, `c`, `b`) is stable across revisions; `kind` = verse, chorus, bridge, tag, call, response |
| `song_line` | `song_id`, `revision`, `section_key`, `ord`, `lang`, `text`, `norm`, `phon`, `normalizer_version` | `lang` defaults to the song's language and can differ per line in mixed songs. `norm` and `phon` are recomputed when `normalizer_version` changes |
| `song_arrangement` | `song_id`, `name`, `section_order` (JSON of section keys) | e.g. v1 c v2 c b c c; the follower uses it to predict the next section |
| `song_alias` | `song_id`, `text` | Alternate titles and first lines, for search |
| `normalizer_variant` | `lang`, `from`, `to`, `version` | Twi spelling variant tables per dialect, as data not code ([07](07-lyrics-and-twi.md)) |

A song line is addressed everywhere (live content, logs, follower state) as `{ songId, revision, sectionKey, lineOrd }`, never by a row id. Slides follow the same rule: `{ deckId, revision, slideOrd }`.

**Service, output and settings**

| Table | Key columns | Notes |
| --- | --- | --- |
| `service` | `id`, `date`, `title`, `status`, `translation_id` | A plan for one gathering; `status` = draft, live, done |
| `service_item` | `id`, `service_id`, `ord`, `type` (song, scripture, sermon, slide, media, timer, announcement), `listening`, `song_id`, `deck_id`, `media_id`, `scripture_ref`, `timer_preset_id`, `announcement_id`, `options`, `snapshot` | One nullable FK column per type with a CHECK that exactly the one matching `type` is set, so a deleted song cannot leave a broken plan silently (FK `ON DELETE RESTRICT`; the UI offers to remove it from plans). `snapshot` (JSON) freezes the content when a service is marked live. `listening` (default on for `sermon` and `scripture` items, off for the rest) decides whether detection cards appear while the item is current |
| `slide_deck` / `slide` | `id`, `deck_id`, `revision`, `ord`, `content` (JSON) | Manual and AI-generated slides share this model |
| `media` | `id`, `sha256`, `filename`, `mime`, `bytes` | Imported files are copied into `media/<sha256>` beside the database; everything refers to `media.id`, never to a path on disk |
| `announcement` | `id`, `title`, `body`, `media_id` | |
| `timer_preset` | `id`, `name`, `kind` (countdown / countup / to-time), `duration_ms`, `target_time` | |
| `theme` | `id`, `name`, `spec` (JSON) | Validated by the theme zod schema, including glyph coverage ([08](08-output-and-integrations.md)) |
| `output` | `id`, `role`, `display_id`, `theme_id`, `enabled` | role = main, stage, stream (vMix browser input), ndi |
| `setting` | `key`, `value` (JSON) | App settings, validated by a zod schema per key |
| `live_state` | `id = 1`, `service_id`, `snapshot` (JSON), `saved_at` | One row, rewritten on every live-state change. Read at start to offer "Resume service" |
| `session_log` | `id`, `service_id`, `ts`, `type`, `schema_version`, `event` (JSON) | Append-only record of events, including the transcript partials the follower consumed. Replays across builds through per-event upcasters ([05](05-event-bus.md)) |

**Backup.** One `.sccbackup` file (a zip) holds a consistent copy of the database (SQLite backup API) and the `media/` folder. The maintenance process builds it, so main is never blocked; it is refused during a service. Restore on any laptop replaces both after confirmation (FR-07).

**Retention.** `session_log` keeps detection, operator and live events indefinitely (they are small and drive evals). Transcript text (`transcript.*` events) is kept for a configurable period, 90 days by default (confirmed by Jeremiah, 2026-12-13), then pruned by the maintenance process after the service ends; a sermon that is published keeps its reviewed transcript in the publish record. Audio is not stored by default: it is transcribed live and discarded. Audio is only saved when someone starts a recording on purpose (the test-recording button, or recording a service for the test corpus), and those files are kept until deleted by hand. Nothing leaves the machine unless a cloud adapter or publishing is turned on (NFR-11).

**Runtime state (held by `service` in main, snapshotted to `live_state`)**

```ts
type LiveState = {
  serviceId: string | null;
  planCursor: { itemId: string; page?: number } | null;
  live: LiveContent | null;      // what is on main output now
  preview: LiveContent | null;   // what the operator has staged
  previousLive: LiveContent | null;   // for undo
  blackout: boolean; clearText: boolean;
  timers: Record<string, { presetId: string; startedAtWallMs: number | null; pausedElapsedMs: number }>;
  context: { passage?: VerseRef; passageLocked: boolean; setAt: number; songId?: string; songPos?: SongPosition };  // owned here, sent as retained context.changed
  listening: boolean;            // from the current item, or the operator's manual switch
  version: number;               // increases on every change
};
type LiveContent =
  | { type: 'verse'; translation: TranslationId; ref: VerseRef; verses: Verse[]; pages: string[]; page: number; layoutKey: string; attribution?: string }
  | { type: 'lyric'; songId: string; revision: number; sectionKey: string; lineOrds: number[]; attribution?: string }
  | { type: 'slide'; deckId: string; revision: number; slideOrd: number }
  | { type: 'media'; mediaId: string };
```

`pages` comes from the layout renderer before the content can go live (`layoutKey` = content hash, theme and role), so Go needs no layout and `operator.page` is bounded by `pages.length`. Timers store wall-clock start times, so a restored timer shows the right remaining time after a restart. The snapshot is a few kilobytes and is written synchronously in main; with WAL this costs well under a millisecond.

The `session_log` doubles as a test fixture: replaying a real service's log against a new build shows exactly where behaviour changed.

---

[← 03-module-contracts.md](03-module-contracts.md) · [Index](README.md) · [05-event-bus.md →](05-event-bus.md)
