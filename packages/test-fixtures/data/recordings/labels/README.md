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
