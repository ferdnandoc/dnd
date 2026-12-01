const MAX_TOKENS = 8

// Same map as public.unaccent_basic in the database, so the query and the index agree.
const FROM = 'áàâãäéèêëíìîïóòôõöúùûüçñ'
const TO = 'aaaaaeeeeiiiiooooouuuucn'

function unaccent(text: string): string {
  let out = ''
  for (const ch of text.toLowerCase()) {
    const i = FROM.indexOf(ch)
    out += i >= 0 ? TO[i] : ch
  }
  // Any other accent: decompose and drop the combining marks.
  return out.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/**
 * Builds the `to_tsquery('simple', ...)` text for a typed search: tokens of
 * `[a-z0-9]+` after removing accents, each as a prefix, joined with `&`.
 * Nothing but those tokens reaches the query, so no tsquery syntax can leak.
 * Returns null when there is nothing to search for.
 */
export function buildPrefixQuery(text: string): string | null {
  const tokens = unaccent(text).match(/[a-z0-9]+/g)
  if (!tokens || tokens.length === 0) return null
  return tokens
    .slice(0, MAX_TOKENS)
    .map((t) => `${t}:*`)
    .join(' & ')
}
