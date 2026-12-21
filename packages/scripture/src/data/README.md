# scripture/data

Adapter or wiring module: may import `contracts`, `kernel` and npm packages, but no other feature module.

Import it as `@sanctuary-cast/scripture/data`; deep imports are blocked.

Plain data, the seed for the `versification`, `verse_map` and `book_alias` tables ([docs/04](../../../../docs/04-data-model.md)):

- `BOOKS`: the 66 books, canonical order, names and chapter counts, and which names are also common names or words.
- `BOOK_ALIASES`: spoken names, variants, mis-hearings and written abbreviations. Numbered books are listed by base name with an ordinal.
- `KJV_VERSES`, `SCHEMES`, `TRANSLATION_SCHEMES`: verses per chapter. KJV, ASV, WEB, BSB and NKJV all use the `kjv` scheme for now; differences are checked against the source files at import (step 6).
- `VERSE_MAP`: rows from other schemes to the canonical one (none yet).
