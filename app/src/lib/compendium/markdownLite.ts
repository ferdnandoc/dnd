import { isCompendiumKind } from './kinds'

/**
 * Safe Markdown subset for compendium text. It produces a plain tree and
 * never HTML: anything outside the subset (HTML tags, external links, images)
 * stays as literal text, and the React component only builds elements.
 */
export type Inline =
  | { t: 'text'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  | { t: 'link'; kind: string | null; slug: string | null; label: string } // [[Name]] or [[kind:slug|Text]]

/** Link kinds that only exist inside a Book (they point at the package, not at the compendium). */
export const BOOK_LINK_KINDS = ['scene', 'encounter', 'section'] as const

export type ParseOptions = {
  /** Also turn `[[scene:key|Text]]`, `[[encounter:key|Text]]` and `[[section:key|Text]]` into links. */
  bookLinks?: boolean
}

export type Block =
  | { t: 'p'; c: Inline[] }
  | { t: 'h'; level: 3 | 4; c: Inline[] }
  | { t: 'ul'; items: Inline[][] }
  | { t: 'ol'; items: Inline[][] }
  | { t: 'table'; head: Inline[][]; rows: Inline[][][] }

const isSpace = (ch: string | undefined) => ch === undefined || /\s/.test(ch)
const isWordChar = (ch: string | undefined) => ch !== undefined && /[A-Za-z0-9_]/.test(ch)

function parseLink(inner: string, opts: ParseOptions): Inline | null {
  const label = inner.trim()
  if (!label || /[[\]\n]/.test(inner)) return null
  const m = /^([a-z-]+):([a-z0-9_-]+)(?:\|(.+))?$/.exec(label)
  if (m && (isCompendiumKind(m[1]) || (opts.bookLinks && (BOOK_LINK_KINDS as readonly string[]).includes(m[1])))) {
    return { t: 'link', kind: m[1], slug: m[2], label: m[3] ? m[3].trim() : m[2] }
  }
  return { t: 'link', kind: null, slug: null, label }
}

export function parseInline(s: string, opts: ParseOptions = {}): Inline[] {
  const out: Inline[] = []
  let buf = ''
  const flush = () => {
    if (buf) out.push({ t: 'text', v: buf })
    buf = ''
  }

  let i = 0
  while (i < s.length) {
    const ch = s[i]

    if (ch === '[' && s[i + 1] === '[') {
      const end = s.indexOf(']]', i + 2)
      if (end > i + 2) {
        const link = parseLink(s.slice(i + 2, end), opts)
        if (link) {
          flush()
          out.push(link)
          i = end + 2
          continue
        }
      }
    }

    if (ch === '*' && s[i + 1] === '*') {
      const end = s.indexOf('**', i + 2)
      if (end > i + 2 && !isSpace(s[i + 2]) && !isSpace(s[end - 1])) {
        flush()
        out.push({ t: 'strong', c: parseInline(s.slice(i + 2, end), opts) })
        i = end + 2
        continue
      }
    }

    if (ch === '*' && s[i + 1] !== '*' && !isSpace(s[i + 1])) {
      let end = -1
      for (let j = s.indexOf('*', i + 1); j !== -1; j = s.indexOf('*', j + 1)) {
        if (!isSpace(s[j - 1]) && s[j + 1] !== '*' && s[j - 1] !== '*') {
          end = j
          break
        }
      }
      if (end > i + 1) {
        flush()
        out.push({ t: 'em', c: parseInline(s.slice(i + 1, end), opts) })
        i = end + 1
        continue
      }
    }

    if (ch === '_' && !isWordChar(s[i - 1]) && s[i + 1] !== '_' && !isSpace(s[i + 1])) {
      let end = -1
      for (let j = s.indexOf('_', i + 1); j !== -1; j = s.indexOf('_', j + 1)) {
        if (!isSpace(s[j - 1]) && s[j - 1] !== '_' && !isWordChar(s[j + 1])) {
          end = j
          break
        }
      }
      if (end > i + 1) {
        flush()
        out.push({ t: 'em', c: parseInline(s.slice(i + 1, end), opts) })
        i = end + 1
        continue
      }
    }

    buf += ch
    i++
  }
  flush()
  return out
}

const HEADING = /^(#{1,4}) +(.+)$/
const BULLET = /^[-*] +(.*)$/
const ORDERED = /^\d+\. +(.*)$/
const TABLE_SEPARATOR = /^\|\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/

function splitRow(line: string, opts: ParseOptions): Inline[][] {
  let t = line.trim()
  if (t.startsWith('|')) t = t.slice(1)
  if (t.endsWith('|')) t = t.slice(0, -1)
  return t.split('|').map((cell) => parseInline(cell.trim(), opts))
}

function startsBlock(line: string, next: string | undefined): boolean {
  return (
    HEADING.test(line) ||
    BULLET.test(line) ||
    ORDERED.test(line) ||
    (line.startsWith('|') && next !== undefined && TABLE_SEPARATOR.test(next.trim()))
  )
}

export function parseMarkdownLite(src: string, opts: ParseOptions = {}): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim())
  const blocks: Block[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    if (line === '') {
      i++
      continue
    }

    const h = HEADING.exec(line)
    if (h) {
      blocks.push({ t: 'h', level: h[1].length >= 4 ? 4 : 3, c: parseInline(h[2].trim(), opts) })
      i++
      continue
    }

    if (line.startsWith('|') && i + 1 < lines.length && TABLE_SEPARATOR.test(lines[i + 1])) {
      const head = splitRow(line, opts)
      const rows: Inline[][][] = []
      i += 2
      while (i < lines.length && lines[i].startsWith('|')) {
        rows.push(splitRow(lines[i], opts))
        i++
      }
      blocks.push({ t: 'table', head, rows })
      continue
    }

    const bullet = BULLET.exec(line)
    const ordered = bullet ? null : ORDERED.exec(line)
    if (bullet || ordered) {
      const re = bullet ? BULLET : ORDERED
      const items: Inline[][] = []
      while (i < lines.length) {
        const m = re.exec(lines[i])
        if (!m) break
        items.push(parseInline(m[1].trim(), opts))
        i++
      }
      blocks.push({ t: bullet ? 'ul' : 'ol', items })
      continue
    }

    const para: string[] = [line]
    i++
    while (i < lines.length && lines[i] !== '' && !startsBlock(lines[i], lines[i + 1])) {
      para.push(lines[i])
      i++
    }
    blocks.push({ t: 'p', c: parseInline(para.join(' '), opts) })
  }

  return blocks
}
