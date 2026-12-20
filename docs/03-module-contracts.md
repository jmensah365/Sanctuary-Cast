# Module boundaries and interfaces

Each module owns one job, exposes one port or a pure function set, and only learns about the rest of the app through events or port calls. The table lists the boundaries and the process each module runs in; the code below is the contract that lives in `packages/contracts`.

| Module | Process | Owns | Consumes | Emits | Phase |
| --- | --- | --- | --- | --- | --- |
| audio-source | ASR sidecar (not on the bus) | Device capture, VAD, level meter, optional recording, PCM fan-out to engines through a bounded ring | Control commands from main's `sidecar-supervisor`, which translates `audio.config.changed` | `audio.level`, `audio.status`, local `asr.status` (relayed by main over the control channel) | 1 |
| transcript | Engine worker | ASR sessions over one or more engines, the rolling transcript buffer, engine switching | `audio.status`, `transcript.engine.request` | `transcript.partial`, `transcript.final`, `asr.metrics`, `asr.status`, `transcript.engine.changed` | 1 |
| scripture-ref | Engine worker | Parsing spoken citations; a cache of the passage context (owned by `service`) | `transcript.partial`, `transcript.final`, `context.changed`, `service.item.changed` (listening state) | `detection.found` (`verse.explicit`, provisional or confirmed), `detection.retracted`, `scripture.context.proposed` | 1 |
| scripture-semantic | Engine worker | Paraphrase search over the verse index | `transcript.final` | `detection.found` (`verse.semantic`) | 2 |
| lyrics | Engine worker | Song identification and line following, English and Twi | `transcript.partial`, `transcript.final`, `service.item.changed`, `operator.page`, `context.changed` | `lyrics.position`, `detection.found` (`song`) | 3 (manual songs M4b) |
| queue | Main | Dedupe, provisional and confirmed cards, ranking, the listening gate, auto-send policy; asks the layout renderer to paginate each card | `detection.*`, `operator.*`, `service.item.changed`, `live.changed` | `queue.updated`, `live.request` | 1 |
| service | Main | The plan, the live item, preview, timers, the passage context and lock, the listening state, the live-state snapshot | `live.request`, `operator.*`, `lyrics.position`, `scripture.context.proposed` | `live.changed`, `context.changed`, `timer.tick`, `service.item.changed` | 1 |
| output-model | Main | Turning live content (already paginated) + theme into a scene with `sceneVersion` and `liveVersion` | `live.changed`, `theme.changed`, `operator.blackout`, `operator.clear` | `scene.updated` | 1 |
| layout | Hidden layout renderer | Paginating verse and lyric text with the output fonts, cached by content and theme | RPC `layout.paginate` | none | 1 |
| render / outputs | Renderers | Drawing scenes in windows, the vMix stream output, NDI; applying blackout and clear locally at once and holding them until a scene at least as new arrives; never drawing an older scene | `scene.updated`, `operator.blackout`, `operator.clear` | `output.status` | 1 to 3 |
| store | Main (small writes), engine worker (read-only), maintenance process (heavy jobs) | Persistence of content, settings and the live-state snapshot; import, backup, prune, re-normalize, migrations | Port calls; jobs from main | `maintenance.progress` | 1 |

**Core contract types**

```ts
// packages/contracts/src/ids.ts
export type BookId = 'GEN' | 'EXO' /* ... USFM codes ... */ | 'JHN' | 'REV';
// One canonical reference scheme (KJV-style versification) for logs, embeddings and dedupe.
// A translation's own numbering is mapped to it through verse_map (see 04-data-model.md).
export type VerseRef = {
  book: BookId; chapter: number;
  verse?: number;                    // absent = whole chapter
  end?: { chapter: number; verse: number };   // ranges, including across chapters ("John 3:16 to 4:2")
};
// One closed language enum, used everywhere. Adapters map it to each model's own codes.
// "Akan" covers all three Twi/Fante dialects, so it is not used as a code.
export type LangCode = 'en' | 'twi-asante' | 'twi-akuapem' | 'fante';
export type SongLang = LangCode | 'mixed';

// packages/contracts/src/ports/audio.ts
export interface AudioSource {
  devices(): Promise<AudioDevice[]>;
  open(cfg: AudioConfig): Promise<void>;          // device, channel, gain; one owner of the device
  subscribe(cb: (f: PcmFrame) => void): Unsubscribe;  // 16 kHz mono frames, fanned out to every engine
  record(path: string | null): void;              // null stops; for fixtures and replay
}
export type PcmFrame = { seq: number; startMs: number; samples: Int16Array; speech: boolean };

// packages/contracts/src/ports/asr.ts
export interface AsrEngine {
  readonly id: string;               // 'whisper-small-en', 'moonshine-base-en', 'kasa42-twi', 'deepgram'
  readonly languages: LangCode[];    // ['en'], ['twi-asante', 'twi-akuapem', 'fante']
  start(opts: AsrStartOptions, frames: FrameStream): Promise<AsrSession>;  // consumes frames, never opens a device
}
export interface AsrSession {
  onSegment(cb: (s: TranscriptSegment) => void): Unsubscribe;
  stop(): Promise<void>;
}
export type TranscriptSegment = {
  id: string; revision: number;      // partials of one segment share id; revision increases
  lang: LangCode; text: string;
  startMs: number; endMs: number;
  isFinal: boolean; confidence?: number;
  words?: { w: string; startMs: number; endMs: number; p?: number }[];
};

// packages/contracts/src/ports/detector.ts
export type DetectorInput = { segment: TranscriptSegment; window: TranscriptSegment[] };
export interface SyncDetector<C = unknown> {
  readonly kind: DetectionKind;
  detect(input: DetectorInput, ctx: C): Detection[];               // pure rules, e.g. scripture-ref
}
export interface AsyncDetector<C = unknown> {
  readonly kind: DetectionKind;
  detect(input: DetectorInput, ctx: C, signal: AbortSignal): Promise<Detection[]>;  // embeddings, vector search
}
type DetectionBase = {
  id: string; confidence: number;    // 0..1, calibrated per detector on held-out data (09-testing.md)
  status: 'provisional' | 'confirmed';  // provisional = from a partial; only confirmed may auto-send
  evidence: { text: string; segmentIds: string[]; refWordsEndMs?: number; scores?: Record<string, number> };
  createdAt: number;
};
export type DetectionStatus = 'provisional' | 'confirmed';
// A newer partial of the same segment supersedes that segment's provisional detections at once
// (detection.retracted with reason 'superseded'); the final confirms or retracts what is left.
export type Detection =
  | (DetectionBase & { kind: 'verse.explicit'; payload: { ref: VerseRef; fromContext: boolean } })
  | (DetectionBase & { kind: 'verse.semantic'; payload: { ref: VerseRef } })
  | (DetectionBase & { kind: 'song'; payload: SongHit })
  | (DetectionBase & { kind: 'slide'; payload: SlideRef });

// packages/contracts/src/ports/stores.ts
export type VersesResult =
  | { ok: true; verses: Verse[] }
  | { ok: false; reason: 'not_in_translation' | 'no_such_reference' | 'not_licensed' };
export interface BibleStore {
  listTranslations(): Promise<Translation[]>;
  getVerses(t: TranslationId, ref: VerseRef): Promise<VersesResult>;   // ref is canonical; mapped per translation
  isValid(t: TranslationId, ref: VerseRef): boolean;                   // against that translation's versification
  search(t: TranslationId, query: string, k: number): Promise<VerseHit[]>; // BM25, engine worker only
}
export interface SongStore {
  get(id: SongId, revision?: number): Promise<Song>;    // latest revision when omitted
  search(q: string, opts?: { lang?: SongLang }): Promise<SongSummary[]>;
  save(song: SongInput): Promise<Song>;                 // always writes a new revision; old ones are kept
}
export interface LiveStateStore {
  save(s: LiveStateSnapshot): void;                     // sync, tiny, on every change (main only)
  loadRecent(maxAgeMs: number): LiveStateSnapshot | null;
}
export interface VectorIndex {
  query(vec: Float32Array, k: number, filter?: { model?: string }): Promise<{ key: string; score: number }[]>;
}
export interface Embedder { embed(texts: string[]): Promise<Float32Array[]>; dims: number }
export interface Reranker { rerank(query: string, candidates: VerseHit[]): Promise<VerseHit[]> }
```

**Port calls across processes.** Events are pub/sub; port calls that cross a process boundary (for example the engine worker asking main for a setting) use the typed RPC in `kernel`: `{ rpcId, method, args, deadlineMs }` over the same `MessagePort`, answered with a `Result` (`ok` or `{ error: 'timeout' | 'unavailable' | 'invalid' | string }`). Methods and their zod schemas are listed in `contracts/rpc.ts`. Default deadline 500 ms; the caller decides what to do on timeout. Reads that only need the database use the process's own read-only SQLite connection instead of RPC ([ADR 0007](adr/0007-sqlite-wal-readers-and-rpc.md)). Heavy writes never run in main: main hands them to the maintenance process as jobs ([ADR 0010](adr/0010-maintenance-writer.md)). Pagination is the RPC `layout.paginate`, answered by the hidden layout renderer ([ADR 0011](adr/0011-scene-ordering-and-layout.md)).

**How a module is built and wired.** Every module exports a factory that takes its ports and the bus, and returns a handle with `dispose()`. Each process has its own composition root, and those are the only places that pick concrete adapters.

```ts
// apps/desktop/src/main/compose.ts   (control plane)
const bus = createBus();
const store = createSqliteStore(dbPath, { mode: 'writer' });       // WAL
modules.push(
  createQueue({ bus, policy: settings.queuePolicy }),
  createService({ bus, store: store.service, live: store.liveState, clock }),
  createOutputModel({ bus, themes: store.themes }),
);
spawnEngineWorker(bus);   // supervised; restarted on exit
spawnAsrSidecar(bus);     // sidecar-supervisor: control, status and level over stdio; restart within 3 s
spawnLayoutRenderer(bus); // hidden window answering layout.paginate
const maintenance = createMaintenanceRunner({ bus, dbPath });  // spawns the maintenance process per job

// apps/desktop/src/engine/compose.ts   (compute plane)
const store = createSqliteStore(dbPath, { mode: 'readonly' });
const frames = connectFrameStream(sidecarPipe);   // sidecar-stream; re-attaches after a restart
const engines = [createWhisperSidecarEngine(), ...(settings.cloudAsr ? [createDeepgram(key)] : [])];
modules.push(
  createTranscript({ bus, frames, engines, primary: settings.asrEngine }),
  createScriptureRef({ bus, bible: store.bible, versification: store.versification }),
);
```

Swapping whisper for another local model, adding a Twi engine beside English, or turning on Deepgram as a warm fallback is a change here and no change inside a feature module. Because every engine reads the same frame stream, two engines can run at once on one device.

---

[← 02-repo-layout.md](02-repo-layout.md) · [Index](README.md) · [04-data-model.md →](04-data-model.md)
