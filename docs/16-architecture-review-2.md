# Architecture review 2: do the fixes hold, and what is still open

A second, independent review of the revised design spec (README, 00 to 14, ADRs 0001 to 0009) and of how [15-architecture-review.md](15-architecture-review.md) was addressed, as of 2026-12-13. It checks the agreed context: Windows only first, one church, offline preferred with cloud allowed, sermons mostly in English and never interpreted, Twi worship in Asante, Akuapem and Fante, NKJV under license, no CCLI tracking, and transcript text kept for 90 days.

**Overall verdict.** The revision closes the first review's three Critical findings in principle. Go and blackout no longer queue behind ML. Live state survives a crash. Citations no longer wait for the segment to close. No new Critical issue was found. The fixes did open new seams, though, and most of the findings below sit on them:

- Moving `output-model` to main took it away from the renderer's font metrics.
- The single writer in main now has heavy jobs as well as small writes.
- Parsing partials makes cards flicker.
- Passage context now has two owners.
- Audio status reaches main only through the engine worker.

Seven High findings should be settled before the build plan step named in each one. The rest can be fixed when the milestone that needs them starts.

**Status (2026-12-13).** All seven High findings, and Medium finding 9, are addressed in the spec (ADRs 0010 to 0013, FR-29 and FR-68 to FR-71, NFR-16 and NFR-17, and the files named under each finding). Jeremiah asked that implementation wait until the High findings were fixed; that condition is now met. The remaining Medium and Low findings stay open and should be fixed before the step named in the summary table.

Severity scale (same as review 1): **Critical** (likely to break a live service or the MVP gate), **High** (real rework if not fixed before the named step), **Medium** (fix before the relevant milestone), **Low** (tidy-up).

## Summary

| # | Severity | Area | Finding | Fix before | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | High | Architecture | Heavy writer jobs (import, backup, prune, re-normalize, migrations, checkpoints) run on main's only connection and break the 5 ms control-plane rule | Step 6 | Addressed |
| 2 | High | Output | Verse pagination needs the renderer's font metrics, but `output-model` now runs in main with no layout engine | Step 18 (design at step 8) | Addressed |
| 3 | High | Events | Priority blackout/clear can be overtaken by an older `scene.updated`; renderer override rules and `operator.go` at renderers are undefined | Step 8 | Addressed |
| 4 | High | Detection | Running the parser on every partial produces wrong provisional cards as numbers grow ("Romans 8", then "8:2", then "8:28") | Step 15 | Addressed |
| 5 | High | Contracts | Passage context and lock have two owners (`scripture-ref` in the worker and `LiveState.context` in main), with no event between them; the lock is lost on a worker restart | Step 15 | Addressed |
| 6 | High | Audio path | Audio status and level go to main only through the engine worker, and the frame pipe has no backpressure rule, so a busy worker can stall capture | Step 12 | Addressed |
| 7 | High | Product safety | Detection and auto-send run during worship and announcements; Whisper prompted with book names can make up citations in music | Step 15 / 19 | Addressed |
| 8 | Medium | Contracts | Event catalogue still lacks Phase 1 control and settings events, and nothing says which console actions are RPC and which are events | Step 5 | Open |
| 9 | Medium | Contracts | `Scene.version = LiveState.version` breaks when a theme, page or timer changes the scene without a live-state change | Step 8 | Addressed |
| 10 | Medium | Contracts | Segment ids and timestamps restart with the sidecar; clock domains (audio clock vs wall clock) are not defined | Step 12 | Open |
| 11 | Medium | Contracts | With two engines running (cloud plus warm local, or English plus Twi), nothing says which segments reach detectors; segments carry no engine id | Step 14 | Open |
| 12 | Medium | Detection | Citations split by the 8 s cap or duplicated by the 1 s overlap are not handled | Step 15 | Open |
| 13 | Medium | Engine worker | In-memory indexes and caches in the worker have no way to hear about content changes | Step 16 | Open |
| 14 | Medium | Reliability | "Resume within 10 s" competes with a 10 s cold start; the watchdog and the single-instance lock are not designed | Step 9 / 24 | Open |
| 15 | Medium | Data model | `verse_map` cannot express one-to-many splits; Psalm titles shift whole chapters, not a few rows | Step 6 | Open |
| 16 | Medium | Data | Restore swaps the database under open connections, with no schema-version check | Step 23 | Open |
| 17 | Medium | Privacy / licensing | The 90-day rule misses transcript text inside detections and publish records; publishing NKJV text may go beyond a projection license | Step 20 / M12 | Open |
| 18 | Medium | Security | The local server has a token, but no rule on which topics OBS or LAN clients may read or publish | M5 / M6 | Open |
| 19 | Medium | Output | Electron display ids are not stable across replug and reboot on Windows | Step 8 | Open |
| 20 | Medium | Output (Phase 3) | NDI through offscreen `paint` events routes about 250 MB/s of frames through main | M10 | Open |
| 21 | Low | Data model | `ON DELETE RESTRICT` makes songs used in past services impossible to remove; plan items do not pin a song revision | Step 10 / 26 | Open |
| 22 | Low | Data model | Song search over `norm` has no index, but step 25's "done when" depends on accent-free search | Step 25 | Open |
| 23 | Low | Tech stack | Drizzle migrations do not model FTS5 or `sqlite-vec` virtual tables | Step 6 | Open |
| 24 | Low | Tech stack | "Windows Credential Manager" implies `keytar`, which is archived; Electron `safeStorage` fits better | Step 14 | Open |
| 25 | Low | Tech stack | Auto-update without code signing relies on the update feed alone for integrity | Step 11 | Open |
| 26 | Low | Contracts | `LangCode` has no value for a Twi engine that cannot tell the dialects apart | M9 | Open |
| 27 | Low | Security | The named pipe that carries live audio has no ACL or unguessable name | Step 12 | Open |
| 28 | Low | Docs | Small inconsistencies between 01, 03, 05, 10, 14, README and ADR 0003 | Now | Open |

---

## Did the first review's fixes hold?

| Review 1 | Verdict | Note |
| --- | --- | --- |
| 1 Control path | Holds, with gaps | Two new holes on the same path: heavy writes in main (finding 1) and NDI frames through main (20). The priority ordering rule needs tightening (3) |
| 2 Live state | Holds, with gaps | Context is split across processes (5); resume timing and the watchdog are undefined (14) |
| 3 Partials | Holds, with a new risk | Partials create flickering wrong cards (4) |
| 4 ASR budget | Holds | Correctly left to M0b and ADR 0005. Running two engines doubles the load (11) |
| 5 DB and RPC | Holds, with gaps | Writer jobs (1) and the RPC-vs-event split for console actions (8) |
| 6 AudioSource | Holds, with gaps | Status path and backpressure (6) |
| 7 Sermon language | Holds | Nothing to add |
| 8 Versification | Partly | `verse_map` shape is too simple (15) |
| 9 Song revisions | Holds, with a gap | Plan items do not pin a revision (21) |
| 10 Retained topics | Holds, with a gap | Lock and context are not retained (5) |
| 11 Contract gaps | Partly | Catalogue still incomplete for Phase 1 (8); `Scene.version` (9) |
| 12, 16, 23 Language and Twi text | Holds | Dialect-agnostic engines (26) |
| 13 Media and backup | Partly | Backup runs on main (1); restore under open connections (16) |
| 14 Attribution | Holds | Publishing NKJV text (17) |
| 15 Plan integrity | Holds, with a side effect | Songs used in old plans cannot be deleted (21) |
| 17 Lyric replay | Holds | Replay after 90 days loses transcripts (17) |
| 18 Packaging | Holds | Credential storage (24), update integrity (25) |
| 19 Library maturity | Holds | NDI path also affects main (20) |
| 20 Windows | Holds | Display ids (19) |
| 21 Local server | Partly | Token, but no topic ACL (18) |
| 22 Manual songs | Holds | Search index (22) |
| 24 Accuracy gates | Holds | Add a false-citation measure during music (7) |
| 25, 26, 27, 28, 29, 30 | Holds | 29: retention leaks (17); 30: a few new doc mismatches (28) |

---

## High

### 1. Heavy writer jobs run on the control plane

**Status: Addressed (2026-12-13).** Heavy jobs run in a separate maintenance process that is refused during a service; main keeps only small writes. See [ADR 0010](adr/0010-maintenance-writer.md), FR-68 in [13](13-technical-requirements.md), [04](04-data-model.md), [01](01-architecture.md) and steps 6, 22 and 23 in [14](14-mvp-build-plan.md).

**What the spec says.** Main holds the only writer connection and "does only point reads and small writes" ([ADR 0007](adr/0007-sqlite-wal-readers-and-rpc.md)). Every handler in main must finish in under 5 ms ([01](01-architecture.md), FR-63). Engine-worker writes go through RPC to main.

**Why it matters.** Several planned jobs are big writes or file work, and the only connection that can do them is in main:

- Bible import: about 31k rows per translation, plus an FTS5 rebuild.
- NKJV import.
- Re-normalizing the whole song library when `normalizer_version` changes.
- Retention pruning of 90 days of `session_log`.
- Drizzle migrations.
- The backup, which uses the SQLite backup API and also zips the media folder, which may hold videos.
- WAL auto-checkpoints after large writes.

`better-sqlite3` is synchronous, so each of these freezes the bus, and Go and blackout with it, for anything from tens of milliseconds to minutes. This reopens review 1's finding 1 for these specific operations.

**Fix.**
- Add a **maintenance writer**: a short-lived `utilityProcess` with its own writer connection. Main hands it a job and pauses its own writes, or the job writes in small transactions using `busy_timeout`.
- Run import, backup, prune, re-normalize and large migrations there.
- Refuse these jobs, or defer them, while in-service mode is on.
- Run the backup's media zip off main as well.
- Set `wal_autocheckpoint` low and run a `PASSIVE` checkpoint from the maintenance process when idle.
- Add a fault-injection test: start a backup with a verse live and assert that Go stays under 150 ms.
- Record this as an amendment to ADR 0007.

### 2. Pagination needs font metrics that main does not have

**Status: Addressed (2026-12-13).** A hidden layout renderer paginates with the real theme fonts over the `layout.paginate` RPC; verse content carries `pages`, `page` and `layoutKey`. See [ADR 0011](adr/0011-scene-ordering-and-layout.md), FR-43 in [13](13-technical-requirements.md), [08](08-output-and-integrations.md) and steps 8 and 18 in [14](14-mvp-build-plan.md).

**What the spec says.** `output/model` (now in main) splits long verses into pages "measured with the same font metrics the renderer uses" ([08](08-output-and-integrations.md), FR-43). `LiveContent.page` lives in `service`, and `operator.page` steps it.

**Why it matters.** Main is Node. It has no DOM, canvas or Chromium text layout, so it cannot measure text the way the renderer draws it. That includes kerning, line breaking and Twi combining tone marks. Without a page count, `service` cannot bound page stepping either. A guess in main will overflow or under-fill boxes, and on the projector that looks like cut-off verses.

**Fix.** Pick one approach now and amend ADR 0006:

- **(a) Renderer-side layout (recommended).** A hidden layout renderer, or the console renderer, paginates `(content, theme, role)` on request over RPC. The result is cached by content hash and stored in `LiveContent` as `pages: string[]` when the card is created, before Go. Go then still needs no lookup. The output renderer shrinks text to fit as a fallback if its own measurement disagrees.
- **(b) Shaping in main.** Paginate in main with a shaping library (for example harfbuzzjs) loading the same font files, keep a safety margin, and use the same auto-shrink fallback.

Either way, `operator.page` is bounded by the stored page count. Pagination must not run on the Go path.

### 3. Priority topics can be overtaken by stale scenes

**Status: Addressed (2026-12-13).** Scenes carry `sceneVersion` and `liveVersion`; blackout and clear carry the `liveVersion` they produce and stay sticky until a newer scene; renderers never draw an older scene; `operator.go` goes to `service` only. See [ADR 0011](adr/0011-scene-ordering-and-layout.md), FR-69, [05](05-event-bus.md), [08](08-output-and-integrations.md) and step 8.

**What the spec says.** Priority topics (`operator.go`, `operator.blackout`, `operator.clear`) are "sent ahead of anything queued" and applied locally by renderers. `scene.updated` is retained and ordered ([05](05-event-bus.md)). `operator.go` is delivered to renderers, but renderers draw `Scene`s, not `LiveContent`.

**Why it matters.**
- An operator presses Go and then blackout within a few milliseconds. The priority blackout overtakes the queued `scene.updated` for the Go. The renderer goes black, then draws the stale scene, which has no blackout in it. The verse flashes on screen until the next scene arrives.
- The same race un-clears text.
- Nothing says what a renderer does with `operator.go`. Building a scene itself would duplicate `output-model` and break the "one scene" rule. Ignoring it means the renderer fan-out is dead weight.

**Fix.**
- Every priority event carries the `LiveState.version` it will produce.
- A renderer keeps a local override (`blackout`, `clear`) until a scene whose `version` is at least that version arrives.
- A renderer never draws a scene older than the last version it has applied.
- Drop `operator.go` from the renderer fan-out. Go latency is main-only work and fits in 150 ms, since `output-model` is cheap.
- Add a bus test: Go immediately followed by blackout, with the scene delayed, must never show the verse.

### 4. Provisional cards flicker as numbers grow

**Status: Addressed (2026-12-13).** Partials get a trailing-edge hold before a provisional card shows, and each new revision supersedes the earlier card in place (`detection.retracted` with reason `superseded`); golden tests feed growing partials; NFR-16 sets provisional precision targets (starting values, to be checked at M0b). See FR-27, NFR-16, [06](06-transcription-and-scripture.md), [09](09-testing.md) and step 15.

**What the spec says.** `scripture-ref` runs on every partial revision. A hit becomes a provisional detection keyed by `(segment id, canonical ref)`. Only the final confirms or retracts ([06](06-transcription-and-scripture.md), FR-27).

**Why it matters.** Spoken numbers arrive word by word. Successive partials read "Romans eight" (a whole chapter), then "Romans eight twenty" (8:20), then "Romans eight twenty eight" (8:28). Each revision is a different canonical ref, so it becomes a separate provisional card, and the wrong ones stay up until the segment closes, which can take up to 8 s. Whisper partials also rewrite earlier words between revisions.

The queue fills with wrong references at exactly the moment the operator is looking at it, and a hurried Go on "Romans 8:2" puts the wrong verse up. The precision gate (NFR-04) does not see this, because it scores confirmed hits.

**Fix.**
- **Trailing-edge hold.** Do not emit a provisional hit whose reference ends within the last 1 or 2 tokens of the partial while those tokens are number words. Wait one more revision, or about 300 ms of word timing.
- **Supersede per revision.** A new revision of the same segment replaces that segment's provisional detections. Emit `detection.retracted` (or a new `detection.superseded`) at once, not only at the final.
- Measure **provisional precision** and card churn per sermon in `tools/eval`, as a separate gate from confirmed precision.
- Add golden tests with growing partial sequences.

### 5. Passage context has two owners

**Status: Addressed (2026-12-13).** `service` in main is the single owner of context and lock; `scripture-ref` proposes with `scripture.context.proposed` and caches the retained `context.changed`, so a worker restart keeps the lock. See [ADR 0012](adr/0012-context-owned-by-service.md), FR-70, [03](03-module-contracts.md), [04](04-data-model.md), [05](05-event-bus.md) and step 15.

**What the spec says.** `scripture-ref` (engine worker) owns "the current-passage context" and updates it from confirmed detections, `live.changed` and `service.item.changed` ([03](03-module-contracts.md), [06](06-transcription-and-scripture.md)). `LiveState.context` in main holds `passage`, `passageLocked`, `songId` and `songPos`, and step 17 says the context survives "Resume service". `operator.lock` is an ordered topic, not a retained one. After a worker restart, "detectors rebuild context from retained topics" ([01](01-architecture.md)).

**Why it matters.**
- Main never hears about context changes that come from confirmed detections. No event carries them, so the snapshot holds a stale passage.
- After an engine worker restart, the lock is lost (not retained), and so is the detection-derived context. "Verse eighteen" then resolves wrongly, or not at all, until the next Go.
- After "Resume service", nothing pushes the restored context into the new worker.

**Fix.** Make `service` in main the single owner of context and lock:

- `scripture-ref` proposes a change with `scripture.context.proposed`.
- `service` applies it, unless the context is locked, and emits a retained `context.changed` that the worker consumes.
- The worker keeps only a cache that it rebuilds from `context.changed`.
- `operator.lock` goes to `service`, and the lock state travels in `context.changed`.

Update the 03 module table, the 05 catalogue and the step 17 tasks to match.

### 6. Audio status takes the long way round, and the frame pipe has no backpressure rule

**Status: Addressed (2026-12-13).** Audio status, level and local engine status go from the sidecar to main over the stdio control channel; frames go to the worker through a bounded ring of about 5 s that drops the oldest frames and counts them in `asr.metrics`, so capture never blocks. See [ADR 0013](adr/0013-audio-status-and-frame-backpressure.md), FR-10, FR-71, [06](06-transcription-and-scripture.md) and step 12.

**What the spec says.** Main controls the sidecar over stdio (control and health only). Segments, levels and frames go to the engine worker over a named pipe ([06](06-transcription-and-scripture.md), [ADR 0008](adr/0008-audio-source-and-cpp-sidecar.md)). `audio-source` "consumes `audio.config.changed`", but the sidecar is not on the bus.

**Why it matters.**
- `audio.status` (device lost, no signal) and `audio.level` reach main only through the engine worker. During the 2 s busy-worker fault test, or a worker restart, the console's level meter freezes and "device lost" arrives late or not at all, which is exactly when the tech lead needs it.
- If the worker stalls, the pipe fills. A blocking write in the sidecar then stalls its own capture thread, so ASR loses audio even though the local engines did not need the worker.
- `asr/sidecar-client` is described as living in both processes.

**Fix.**
- Send `audio.status`, `audio.level` (throttled to 10 per second), sidecar health and `asr.status` over the stdio control channel to main, which publishes them on the bus.
- Keep the named pipe for segments and PCM frames only.
- In the sidecar, write frames to the pipe through a bounded ring buffer that drops the oldest frames, and never block capture. Count dropped frames in `asr.metrics`.
- Have the engine worker re-attach to the pipe after a restart.
- Split `sidecar-client` into `sidecar-supervisor` (main) and `sidecar-stream` (worker).
- Main translates `audio.config.changed` into a control command.

### 7. Detection runs during worship; book-name prompts can invent citations

**Status: Addressed (2026-12-13).** Plan items gain a `sermon` type and a `listening` flag; detection cards appear only while listening, auto-send only during a sermon item (never in blackout or clear, not within 5 s of a manual Go); Whisper gets book-name prompts only while listening; a hallucination guard drops segments where the model is guessing (no-speech or low log-probability); M0b and M3 measure worship false citations (NFR-17). See FR-29, NFR-17, US-19, [04](04-data-model.md), [06](06-transcription-and-scripture.md), [10](10-roadmap.md) and steps 15 and 19.

**What the spec says.** Detectors run on every segment. Auto-send fires on confirmed explicit hits at 0.9 or above. The Whisper initial prompt includes the book names in the plan ([06](06-transcription-and-scripture.md)). Plan item types are song, scripture, slide, media, timer and announcement, with no sermon item.

**Why it matters.**
- Songs and announcements contain citation-like phrases, such as a lyric that quotes John 3:16 or "turn to Psalm 23 next week".
- Whisper is known to hallucinate text from its prompt during music or noise. A prompt full of book names makes invented "Romans 8" segments more likely.
- With auto-send on, a confirmed hit during worship replaces the lyrics on screen. The fixture corpus only labels sermons, so the gates never measure false citations during music.

**Fix.**
- Add a `sermon` plan item type, or a "listening" switch tied to the current item.
- Detection cards appear only while the current item is a sermon or scripture item, or when the operator turns listening on by hand.
- Auto-send is allowed only during a sermon item, never while blackout is on, and never within a few seconds of a manual Go or page.
- In M0b, measure false citations on worship audio with the book-name prompt on and off. Drop segments whose no-speech or average log-probability scores show hallucination.
- Add worship audio to the corpus as a negative set.

---

## Medium

### 8. Event catalogue still incomplete; RPC vs events undefined for console actions

The 05 catalogue has no events for several Phase 1 actions:

- selecting a service and marking it live or done (this drives in-service mode and the content snapshot);
- moving the plan cursor;
- changing settings at runtime: the auto-send toggle and threshold (`createQueue` reads `settings.queuePolicy` once at compose time), the translation, and output display or role;
- starting and stopping a test recording;
- in-service mode on and off;
- timer start, pause and reset (Phase 2).

Plan, song and theme editing is also not assigned to either mechanism.

**Fix.** State the rule in 03 and 05:

- Content CRUD from the console is RPC to main (`plan.*`, `song.save`, `theme.save`, `settings.set`), and each successful write emits a small change event (`content.changed`, `settings.changed`).
- Live-path actions are events.

Add `service.status.changed`, `settings.changed`, `content.changed`, `inService.changed`, `operator.plan.move` and `operator.timer.*` to the catalogue with their delivery semantics.

### 9. `Scene.version` cannot equal `LiveState.version`

**Status: Addressed (2026-12-13)** with finding 3, in [ADR 0011](adr/0011-scene-ordering-and-layout.md) and FR-69.

Scenes change when the theme, page or timer layer changes, or when a display moves, none of which bumps `LiveState.version`. Two different scenes then share a version, which breaks the stale-scene rule in finding 3.

**Fix.** Give `Scene` its own monotonic `sceneVersion` per role. Have it also carry `liveVersion` (the `LiveState.version` it reflects), and use `liveVersion` for the priority-override check.

### 10. Segment identity and clocks across restarts

`PcmFrame.seq` and `startMs`, segment ids and word times come from the sidecar's audio clock. Event `ts` comes from main's wall clock, and `refWordsEndMs` is compared with card time. After a sidecar restart, seq and ids can repeat, which collides `(segment id, ref)` keys and `session_log` entries.

**Fix.**
- Segment ids are `<sidecarRunId>:<counter>`.
- The sidecar reports `{ runId, audioEpochWallMs }` on start, and the transcript module maps audio time to wall time with it.
- Document the two clock domains in 05, and which one each field uses.

### 11. Two engines at once: which segments count?

The spec runs cloud and warm local engines together, or English and Twi together. `TranscriptSegment` has no `engineId`, and nothing says whether detectors see both streams. Duplicate segments would double cards, and switching engines mid-segment would orphan provisional detections.

**Fix.**
- Add `engineId` and `role: 'primary' | 'shadow'` to segments.
- Only primary segments reach detectors and the lyric follower. Shadow segments are logged for evals.
- On an engine switch, retract open provisional detections from the old primary.

Running two engines also roughly doubles the RTF budget, so M0b should measure that setup on the reference laptop as well.

### 12. Citations across segment boundaries

The 8 s cap can cut "Romans eight | twenty-eight" in two. The 1 s overlap repeats words at the start of the next segment, so a citation can be detected twice or half-parsed.

**Fix.**
- Remove overlap duplicates in `transcript` by aligning word timings before emitting a final.
- Let `scripture-ref` parse across the end of the previous final plus the current text (the `window` field already exists), with dedupe by canonical ref.
- Prefer closing the 8 s cap at a VAD low-energy frame rather than a hard cut.
- Add boundary cases to the golden set.

### 13. Engine-worker caches go stale

The worker holds alias tables, the TF-IDF song index (M8), the in-memory vector array (the fallback) and normalizer tables. A song saved, an alias added or an NKJV import in main does not reach them.

**Fix.** The `content.changed` event (finding 8) carries the table and ids. Worker modules subscribe to it and rebuild incrementally. Add it to the module table.

### 14. Resume timing, watchdog and single instance

- NFR-10 allows 10 s for a cold start, and FR-61 asks for every output back within 10 s "after any restart". It does not say whether that is measured from the crash, from relaunch or from the Resume click.
- The watchdog is "a small watchdog", with no process named. Child processes may die with main.
- A second instance would open a second writer.

**Fix.**
- Measure FR-61 from the moment the console is shown after relaunch.
- Open output windows and draw the snapshot scene before starting the engine worker and sidecar.
- Make the watchdog a separate detached helper process (or a Windows scheduled task) started with in-service mode, which relaunches on an abnormal exit code.
- Use `app.requestSingleInstanceLock()`.

### 15. `verse_map` shape

`verse_map` maps one verse to one canonical verse. Real differences include one-to-many and many-to-one splits (3 John 14 against 14 and 15, some Romans 16 endings) and partial verses. Psalm superscriptions in the "original" scheme shift every verse in about 100 psalms, so the table holds thousands of rows, not "a few". All four shipped translations and NKJV use KJV-style numbering, so Phase 1 barely needs the map. A wrong shape will hurt when a Twi or other Bible arrives.

**Fix.**
- Allow ranges with `canon_verse_end` and an optional `part` ('a'/'b').
- Generate rows from a published versification mapping rather than by hand.
- Add a test that every shipped translation round-trips through the map.

### 16. Restore under open connections

Restore "replaces both" the database and the media folder. Main's writer and the worker's reader are open at that point, and the backup may come from an older or newer schema.

**Fix.**
- Restore only from a "Restore" screen that is refused during in-service mode.
- Stop the engine worker and close the writer before replacing the files.
- Store `schema_version` in the backup manifest. Run migrations for older backups and refuse newer ones.
- Write to a temporary path and rename it into place, so a failed restore keeps the old data.

### 17. Retention and licensing leaks

- **Transcript text outside `transcript.*` events.** Detection events keep `evidence.text`, a transcript snippet, "indefinitely". Published sermon records keep the whole reviewed transcript.
- **Replay after 90 days.** Replays of logs older than 90 days lose their transcripts, so fixtures must be exported on purpose.
- **NKJV text in published records.** "Verses shown" in a public companion app may go beyond a church projection license.

**Fix.**
- Prune `evidence.text` with the transcripts after 90 days, or store only segment ids in evidence.
- Add an "export to fixture corpus" action that copies a session's log, with consent, before pruning.
- Publish verse references and public-domain text only, unless the NKJV grant allows digital publication.
- Add the publication question to the NKJV open question in 11.

### 18. No topic ACL for local-server clients

OBS sources and paired LAN tablets connect to the bus through the local server with a token. Nothing limits what they can subscribe to or publish, so a stage tablet could publish `operator.go`, or read the full transcript.

**Fix.** Give each token a role:

- `obs`: may subscribe to `scene.updated` for its own role only.
- `stage`: `scene.updated` (stage) and `timer.state`.
- `console`: the in-app renderer only.

The server enforces the role list, and publishing from the local server is refused unless a future remote-control role is designed.

### 19. Display ids are not stable

`output.display_id` stores Electron's `Display.id`. On Windows this can change after a replug, a driver update or a reboot, so a remembered projector choice can be lost or end up on the wrong screen.

**Fix.**
- Store a display fingerprint (label, size, scale factor and position).
- Match on the fingerprint at start and on hot-plug.
- If nothing matches, never open an output full-screen on the console's own display. Show it in the preview pane and flag it.

### 20. NDI via offscreen paint goes through main (Phase 3)

Electron delivers offscreen `paint` frames in the main process. At 1920x1080, 30 fps and 4 bytes per pixel, that is about 250 MB/s of bitmaps crossing main, which breaks ADR 0006's budget.

**Fix.** When M10 starts, evaluate the options in this order:

1. Electron's shared-texture offscreen mode, if the Electron version in use offers it, with the NDI send in a separate process.
2. Capturing frames in the output renderer itself and sending them to a native NDI sender in the sidecar.
3. Running a dedicated NDI renderer and sender outside Electron.

Write the choice as an ADR, and add an NDI-on soak test with the Go and blackout timing checks.

---

## Low

21. **Deleting songs and pinning revisions.** `ON DELETE RESTRICT` blocks deleting any song used in a finished service. Add `archived_at` (soft delete, hidden from search) and restrict only for draft or live plans. Add `service_item.song_revision` (and `deck_revision`) so a plan pins the revision it was built with, instead of relying only on the snapshot JSON.
22. **Song search index.** Step 25's check ("nyame ye" finds "Nyame yɛ") needs search over `norm`. FTS5's `unicode61` tokenizer does not fold ɛ to e, because ɛ is a letter, not a diacritic. Add `song_fts` over `song_line.norm` and `song_alias`, with queries normalized by the same normalizer.
23. **Virtual tables in migrations.** Drizzle does not model FTS5 or `sqlite-vec` virtual tables or their triggers. Keep them in hand-written SQL migrations next to the Drizzle ones, and test a migration from an empty database and from the previous release.
24. **Secret storage.** "Windows Credential Manager" suggests `keytar`, which is archived. Use Electron `safeStorage` (DPAPI on Windows) to encrypt the Deepgram key, and later the Khaya and Supabase keys, inside `setting`.
25. **Update integrity.** Without code signing, `electron-updater` trusts whatever its feed serves. For one church, prefer manual updates by default: the console shows "update available" and the tech lead installs it outside a service. If auto-update stays, use a private GitHub Releases feed and plan signing before turning it on.
26. **Dialect-agnostic engines.** Some Twi models output "Akan" without a dialect. Allow `TranscriptSegment.lang` to be the engine's configured language and add an optional `langFamily: 'akan'`, or let an engine declare a fallback code. Otherwise adapters will guess.
27. **Pipe hardening.** Give the named pipe a random per-run name and a current-user-only ACL, so another local process cannot read live audio.
28. **Doc mismatches.**
    - README says the build plan has "27 ordered steps", but steps run 0 to 27, which is 28.
    - ADR 0003 still says Supabase is "for accounts", while 08 has members reading without accounts.
    - 10 says gate G1 runs "with the full app running", but step 3 uses a synthetic load, because the app does not exist yet.
    - In 03, the `lyrics` row omits `operator.lock`, which 05 lists, and `queue` does not consume `live.changed`, which it needs to mark the live card.
    - In 03, `audio-source` "consumes" an event although the sidecar is not on the bus (see 6).
    - `created_at` and `updated_at` on every `verse` row add bulk for no use. Exempt imported reference tables.

---

## Suggested order

1. Before step 5: decide findings 3, 5, 8 and 9. They change `contracts`, and amending ADR 0006 settles them together.
2. Before step 6: finding 1 (maintenance writer, as an amendment to ADR 0007), 15 and 23.
3. Before step 8: findings 2 (pick the pagination approach) and 19.
4. Before step 12: findings 6, 10 and 27. Feed findings 7 and 11 into the M0b spike now, because they change what it measures.
5. Before step 15: findings 4, 7 and 12.
6. The rest at the milestone named in the summary.

---

[← 15-architecture-review.md](15-architecture-review.md) · [Index](README.md)
