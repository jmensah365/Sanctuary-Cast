# Event bus and end-to-end flow

One typed event bus in the main process carries every state change. The target for spoken citation to on-screen card is under 2.5 seconds at the 90th percentile, measured from the end of the reference words. The bus is the seam that lets modules be added, removed or moved to another process without callers noticing.

**Bus design**

- Events are defined once in `contracts` as a zod discriminated union, so every message crossing a process boundary is validated.
- The bus runs in Electron main. The engine worker and renderers connect through `MessagePort`s; the bus forwards by topic subscription, so a renderer only receives what it subscribed to.
- Every event carries `{ type, v, ts, source, corrId }`. `v` is the event's schema version; each version bump ships an upcaster from the previous version, so an old `session_log` replays on a new build.
- `corrId` starts where the action starts: a transcript segment for detections, or an operator action for manual changes. It follows the chain through queue, live and scene, so "why did this go live" works for a manual Go as well as an auto-send.
- Port calls that cross processes use the typed RPC on the same ports (see [03-module-contracts.md](03-module-contracts.md)), not events. Pagination (`layout.paginate`) and maintenance jobs are RPC.
- Renderers never draw a scene with a lower `sceneVersion` than the last one drawn, so a late scene cannot replace a newer one.

**Delivery semantics per topic.** Each topic declares one of these in `contracts`:

| Semantics | Meaning | Topics |
| --- | --- | --- |
| Priority | Sent ahead of anything queued. Blackout and clear also go straight to output renderers, stamped with the `liveVersion` they produce; a renderer holds the override until a scene with at least that `liveVersion` arrives ([ADR 0011](adr/0011-scene-ordering-and-layout.md)). Go goes to `service` only | `operator.blackout`, `operator.clear`, `operator.go` |
| Retained | The bus keeps the last value per key and sends it at once to a new subscriber, so a reloaded output, a reconnected vMix browser input or a restarted worker is never blank | `scene.updated` (per output role), `live.changed`, `context.changed`, `queue.updated`, `service.item.changed`, `timer.state`, `asr.status`, `audio.status`, `transcript.engine.changed`, `theme.changed` |
| Lossy | Coalesced to at most 10 per second for renderer subscribers. Module subscribers (in main and the engine worker) get every event | `transcript.partial`, `timer.tick`, `audio.level`, `asr.metrics` |
| Ordered | Delivered once, in order per topic | Everything else |

**Logging.** Every event except `audio.level`, `timer.tick` and `asr.metrics` is appended to `session_log` in batches, including `transcript.partial` at the source before any coalescing, because the lyric follower consumes partials and replay must see what it saw.

**Event catalogue (Phase 1 to 3)**

| Event | Producer | Main consumers | Payload |
| --- | --- | --- | --- |
| `audio.config.changed` | console | main (`sidecar-supervisor`), which sends a control command to the sidecar | device, channel, gain |
| `audio.status` | main, relayed from the sidecar's control channel | console, transcript | open / no signal / device lost |
| `audio.level` | main, relayed from the sidecar (10 per second) | console | RMS and peak, lossy |
| `asr.status` | main for local engines (from the sidecar), transcript for cloud engines | console | running / restarting / offline, per engine |
| `asr.metrics` | transcript | console, log | real-time factor, decode ms, dropped frames, lossy |
| `transcript.engine.request` / `transcript.engine.changed` | console / transcript | transcript / console | primary engine id |
| `transcript.partial` | transcript | console, scripture-ref, lyrics | segment (not final), with `revision` |
| `transcript.final` | transcript | scripture-ref, scripture-semantic, lyrics | segment |
| `detection.found` | detectors | queue | Detection (provisional or confirmed) |
| `detection.retracted` | scripture-ref | queue | id and reason: `superseded` (a newer partial of the same segment replaced it) or `unconfirmed` (the final did not contain it) |
| `scripture.context.proposed` | scripture-ref | service | passage from a confirmed detection, with its time |
| `context.changed` | service | scripture-ref, lyrics, console | passage, lock, song context (retained) |
| `queue.updated` | queue | console | ranked cards plus `queueVersion` |
| `operator.preview` | console | service | resolved `LiveContent` |
| `operator.go` | console | service (priority) | resolved and paginated `LiveContent`, source card id, `queueVersion` |
| `operator.dismiss` | console | queue | card id |
| `operator.page` | console | service, lyrics | next / previous page, line or section key |
| `operator.undo` | console | service | none (restores `previousLive`) |
| `operator.blackout` / `operator.clear` | console | renderers, service, output-model | on / off, plus the `liveVersion` it produces (stamped by `service` before forwarding) |
| `operator.lock` | console | service | lock or release song or passage; the result goes out in `context.changed` |
| `operator.listening` | console | service | turn detection on or off by hand for the current item |
| `live.request` | queue (auto-send) | service | resolved `LiveContent`, detection id, reason |
| `live.changed` | service | output-model, scripture-ref, lyrics, log | LiveContent, `LiveState.version` |
| `service.item.changed` | service | lyrics, scripture-ref, queue | current plan item, its type and whether listening is on |
| `lyrics.position` | lyrics | console, service | song, revision, section key, line, confidence |
| `theme.changed` | console | output-model | theme id per output role |
| `scene.updated` | output-model | renderers, vMix stream output, NDI | Scene per output role, with `sceneVersion` and `liveVersion` |
| `timer.state` / `timer.tick` | service | stage output | timer states (retained) / tick (lossy) |
| `output.status` | renderers, NDI | console | ok / error per output |
| `maintenance.progress` | main (maintenance runner) | console | job, percent, done / failed / refused during service |

`operator.go` and `live.request` carry the resolved content (verse text, song lines) taken from the card the operator saw, plus the `queueVersion`. `service` puts exactly that on screen, so Go never races a queue merge or expiry, and never waits for a lookup.

**Walkthrough: "and Paul says in Romans eight twenty-eight that all things..."**

1. The ASR sidecar emits a partial roughly every 700 ms while the sentence goes on. The current plan item is the sermon, so listening is on.
2. A partial ending "romans eight twenty" holds no card: its last tokens are number words, so `scripture-ref` waits for the next revision (the trailing-edge hold).
3. About 0.7 to 1.2 s after "twenty-eight" is spoken, a partial reads "romans eight twenty eight that all". The reference no longer ends the text, so `scripture-ref` emits `detection.found` for `8:28` with `status: 'provisional'` and `refWordsEndMs` from the word timings. If a later revision reads differently, the old provisional card is retracted at once as `superseded`.
4. `queue` asks the layout renderer to paginate the verse and shows a provisional card (marked as such). The operator can already preview or Go it by hand.
5. When the segment closes (at a pause, or 8 s at most) the final arrives. `scripture-ref` re-runs: if the citation is still there it emits the same detection as `confirmed` and the card loses its marker; if not, it emits `detection.retracted` and the card goes. Only confirmed explicit hits may auto-send.
6. The operator clicks Go (or auto-send fires on the confirmed card, which it may only do during a sermon item). `operator.go` reaches `service` ahead of queued events; `service` sets the live state, snapshots it, and emits `live.changed`.
7. `output-model` builds a scene with the active theme and emits `scene.updated`. Each output window renders it with a cross-fade.
8. `scripture-ref` proposes Romans 8 as the passage; `service` applies it and emits `context.changed`. Later, "look at verse thirty" resolves to Romans 8:30 through the context, with no book name spoken.

Latency for NFR-01 is measured from `refWordsEndMs` (the end of the reference words) to the card appearing, not from the end of the segment.

---

[← 04-data-model.md](04-data-model.md) · [Index](README.md) · [06-transcription-and-scripture.md →](06-transcription-and-scripture.md)
