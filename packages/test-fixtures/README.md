# @sanctuary-cast/test-fixtures

The fixture corpus every accuracy test depends on (step 1 of
[docs/14-mvp-build-plan.md](../../docs/14-mvp-build-plan.md), test plan in
[docs/09-testing.md](../../docs/09-testing.md)), and a loader that validates it. Node only; never
shipped in the app.

```sh
pnpm eval:fixtures    # load every fixture, print counts, exit 1 on any problem
```

## What is here

| Path                                  | What                                                                                                                                                                                 | Used by                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `data/phrases/citation-phrases.csv`   | 300+ ways people say references, each with its expected reference (and the current passage, for "verse 18" style phrases)                                                            | parser golden tests (step 2)                            |
| `data/partials/growing-partials.json` | ASR partial revisions that grow ("romans eight", "romans eight twenty", "romans eight twenty eight"), with the final references and the wrong provisional cards that must never show | trailing-edge hold and supersede tests (step 15)        |
| `data/negatives/text-negatives.csv`   | Announcement and worship lines with book-like words and numbers that are not citations, plus real references that the listening gate must hold back                                  | false-citation tests (steps 15, 19)                     |
| `data/versification/`                 | KJV chapter counts, and verses numbered differently across schemes or missing in some translations                                                                                   | versification tests (step 6)                            |
| `data/recordings/manifest.json`       | Sermon, worship and announcement recordings (audio itself is downloaded, never in Git)                                                                                               | ASR spike (step 3), eval harness, corpus gate (step 20) |
| `data/recordings/labels/`             | One CSV of spoken citations per sermon ([format](data/recordings/labels/README.md))                                                                                                  | precision and recall                                    |
| `data/recordings/transcripts/`        | Hand-checked reference transcripts for WER                                                                                                                                           | ASR spike (step 3)                                      |

References use USFM book codes in the canonical (KJV) scheme: `JHN 3:16`, `PSA 23`,
`1CO 13:4-7`, `JHN 3:16-4:2`.

Versification cases marked `"verified": false` come from general knowledge; check them against the
real Bible source files at step 6 and fix the fixture if they disagree.

The phrase list was seeded from templates over about 100 well-known verses, then hand-written
cases were added; edit it by hand from now on.

## Adding a recording

1. Get permission from the church for the recording.
2. Convert to 16 kHz mono WAV: `ffmpeg -i input.m4a -ac 1 -ar 16000 -c:a pcm_s16le service-2026-12-13.wav`.
3. Put it in `fixtures-audio/` at the repo root. It is stored with Git LFS (`git lfs install` once),
   and `.lfsconfig` keeps clones from downloading it.
4. Add an entry to `tools/fetch-assets/assets.manifest.json`: its LFS media URL
   (`https://media.githubusercontent.com/media/jmensah365/Sanctuary-Cast/main/fixtures-audio/<file>`),
   SHA-256 and dest. `pnpm assets` downloads and checks it into `.assets/`.
5. Add the recording to `data/recordings/manifest.json`. A whole service is `kind: "service"`, with
   `segments` marking the sermon, worship and announcement parts; citation labels go in
   `data/recordings/labels/<id>.csv`.
6. Run `pnpm eval:fixtures`.
