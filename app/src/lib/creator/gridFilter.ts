import { filterOptions, type PickOption } from '../characterOptions';
import { bookName } from '../compendium/sourceBooks';

export const BOOKS_PREF_KEY = 'creator:books';

/** Book codes present in the options, sorted by short name. Options without a source are skipped. */
export function booksIn(options: PickOption[]): string[] {
  const codes = new Set<string>();
  for (const o of options) if (o.source) codes.add(o.source);
  return [...codes].sort((a, b) => bookName(a, 'short').localeCompare(bookName(b, 'short')));
}

/** Options from the chosen books (none chosen = all) whose name matches the query. */
export function filterGrid(options: PickOption[], f: { query: string; books: string[] }): PickOption[] {
  const inBooks = f.books.length === 0 ? options : options.filter((o) => o.source !== undefined && f.books.includes(o.source));
  return filterOptions(inBooks, f.query);
}

/** Stored book choice, minus codes no longer available. Bad input gives an empty choice (all books). */
export function parseBooksPref(raw: string | null, available: string[]): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is string => typeof c === 'string' && available.includes(c));
  } catch {
    return [];
  }
}
