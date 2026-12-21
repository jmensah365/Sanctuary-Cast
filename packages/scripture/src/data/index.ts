// Public entry point of scripture/data: the book table, book aliases, versification schemes and
// verse_map rows. Plain data; scripture/ref is handed these by its composition root.
export { BOOKS } from './books.ts';
export { BOOK_ALIASES } from './aliases.ts';
export { KJV_VERSES } from './kjv-verses.ts';
export { KJV_SCHEME, SCHEMES, TRANSLATION_SCHEMES, VERSE_MAP } from './schemes.ts';
