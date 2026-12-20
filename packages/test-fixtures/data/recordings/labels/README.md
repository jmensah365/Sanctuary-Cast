# Citation labels

One CSV per recording, named `<recording id>.csv`, with these columns:

| Column     | Example                     | Meaning                                                                                                               |
| ---------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `end_time` | `754.2` or `12:34.2`        | When the reference words end, from the start of the recording                                                         |
| `spoken`   | `romans eight twenty eight` | The words as spoken, lowercase, no punctuation                                                                        |
| `ref`      | `ROM 8:28`                  | The intended reference, canonical (KJV) scheme                                                                        |
| `lang`     | `en`                        | `en`, `twi-asante`, `twi-akuapem` or `fante`                                                                          |
| `kind`     | `explicit`                  | `explicit` (full reference), `context` (needs the current passage, e.g. "verse 29") or `allusion` (quoted, not cited) |
| `notes`    | `said twice`                | Anything else                                                                                                         |

Reference format: `BOOK C`, `BOOK C:V`, `BOOK C:V-V2` or `BOOK C:V-C2:V2`, with USFM book codes.

Worship and announcement segments in a service are the negative set. A quotation that is spoken there anyway (for example "cast your bread upon the water" in the 2026-12-13 announcements) is still labelled, as an `allusion`.

The three services from 2026-11-22, 2026-11-29 and 2026-12-13 were labelled from a whisper.cpp large-v3-turbo transcript. Their end times come from its token timestamps and are good to about ±1 s.
