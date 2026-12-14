# Testing strategy

Accuracy is the product, so the test suite measures it on real recordings on every change, alongside the usual unit and UI tests. Reliability is the other half: the projector must keep working while the app is busy or after it crashes, so fault injection is part of the suite, not an afterthought. Pure packages make most of this fast and run without Electron.

| Layer | Tool | What it covers | Runs |
| --- | --- | --- | --- |
| Unit | Vitest | Parser rules, normalizers, line follower, queue policy, scene building, upcasters | Every commit, < 30 s |
| Property | fast-check | Number words round-trip, every valid `VerseRef` parses back from its spoken form, follower never moves backward without a strong score, versification mapping round-trips | Every commit |
| Contract | Vitest + zod | Every adapter passes the same port test suite (all `AsrEngine`s against a recorded frame stream, all `BibleStore`s, the RPC) | Every commit |
| Golden transcripts | Vitest snapshots | Recorded transcript text (partials and finals) run through detectors, including growing partial sequences ("romans eight", "romans eight twenty", "romans eight twenty eight"); diffs of detections reviewed like code | Every commit |
| Accuracy eval | `tools/eval` (Node + Python) | WER per ASR model; detection precision, recall and latency per detector with 95% confidence intervals; song top-1 and line accuracy; confidence calibration | Nightly and on PRs touching ML packages |
| Replay | Session log replayer | A full real service replayed against the new build, through the upcasters; differences in what would go live | Before each release |
| Fault injection | Playwright for Electron + test hooks | Busy engine worker, killed sidecar, killed engine worker, killed app, lost display, lost bus connection in a renderer | PR touching main, service, output or bus; release |
| UI | Playwright for Electron | Operator flows: add service, detect, go live, blackout, switch display, resume service | PR |
| Hardware | Manual checklist | 8 GB Windows laptop (the church's own machine if possible): real-time factor with the full app running, memory, two outputs, in-service mode | Before each release |

**Fault-injection tests that must pass**

- Hold the engine worker's event loop busy for 2 s, then press blackout: a black screen in under 100 ms, and Go in under 150 ms (NFR-02, NFR-03). The level meter and "device lost" must keep updating during the stall.
- Start a backup (and, separately, a Bible import) with a verse live: Go stays under 150 ms and blackout under 100 ms (FR-68).
- Press Go and then blackout within 5 ms, with the Go scene delayed by 200 ms: the verse must never appear on any output (FR-69).
- Restart the engine worker with the passage locked: "verse eighteen" still resolves against the locked passage straight after (FR-70).
- Stall the engine worker for 10 s: the sidecar keeps capturing, drops only the overflow, and reports the count (FR-71).
- Kill the ASR sidecar mid-sermon: restart within 3 s, outputs unchanged (FR-14).
- Kill the engine worker: outputs unchanged; detections resume after restart.
- Kill the whole app with a verse live and a timer running: after relaunch and "Resume service", every output shows the same verse within 10 s and the timer shows the right remaining time (FR-61).
- Drop a renderer's bus connection: it keeps its last scene; on reconnect it shows the current one.

**Fixture corpus (`packages/test-fixtures`)**

- Sermon recordings with hand-labelled citations (timestamp of the end of the reference words, words as spoken, intended reference), from Jeremiah's church with permission. Collect until the corpus holds **200 or more labelled citations** (about 10+ sermons); one service alone (10 to 30 citations) is too few to judge precision.
- Sermons are preached primarily in English (confirmed 2026-12-13). Include any Twi asides and Twi citations as they occur and label them, so the eval shows how often they happen, checks that Twi phrases do not produce false citations, and shows whether Twi citation support is worth building.
- A citation phrase list of at least 300 ways people say references ("John three sixteen", "the third chapter of John", "First Corinthians thirteen", "verse eighteen", mid-sentence citations, cross-chapter ranges).
- Verses whose numbering differs between translations (Malachi 4, Psalm titles, 3 John 14/15, Matthew 17:21), for the versification tests.
- Twi and English worship recordings with song and line labels, from the go/no-go test. They double as a **negative set** for scripture detection: any citation found in them is a false citation.
- Announcement segments with spoken references to future readings ("next week we look at Psalm 23"), as further negatives.
- Audio files stay out of Git; a manifest lists checksums and a script pulls them.

**Quality gates**

- Explicit detection precision on the whole labelled corpus must stay at or above its last released value; a drop beyond the confidence interval fails the PR. The gate uses the corpus, not one shadow service; a shadow service is a sanity check.
- p90 latency from the end of the reference words to the card is tracked per build and charted, so slowdowns are visible.
- **Provisional precision and card churn** are gated separately from confirmed precision (NFR-16): the share of provisional cards that show the right reference, and the number of wrong provisional cards shown per citation.
- **False citations during worship** (NFR-17): with listening off, none may reach the queue; with listening forced on, the rate is reported per hour of music, with the prompt on and off.
- Detector confidences are calibrated on a held-out part of the corpus (for example isotonic regression) before any auto-send threshold is tied to them; recalibrate when a detector or ASR model changes.
- No auto-send policy change ships without an eval run showing its precision and interval.

---

[← 08-output-and-integrations.md](08-output-and-integrations.md) · [Index](README.md) · [10-roadmap.md →](10-roadmap.md)
