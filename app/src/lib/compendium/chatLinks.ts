import { isCompendiumKind, type CompendiumKind } from './kinds'

export type ChatPart =
  | { t: 'text'; v: string }
  | { t: 'link'; kind: CompendiumKind; slug: string; label: string }

const LINK = /\[\[([a-z-]+):([a-z0-9]+(?:[_-][a-z0-9]+)*)\|([^[\]|\n]{1,120})\]\]/g

/** The text the panel sends to the chat for an entry. */
export function formatChatLink(kind: CompendiumKind, slug: string, name: string): string {
  const label = name.replace(/[[\]|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim()
  return `[[${kind}:${slug}|${label}]]`
}

/** Splits a chat message into text and `[[kind:slug|Name]]` links. Anything that is not a well-formed link stays text. */
export function splitChatLinks(body: string): ChatPart[] {
  const parts: ChatPart[] = []
  let last = 0
  const push = (v: string) => {
    if (!v) return
    const prev = parts[parts.length - 1]
    if (prev && prev.t === 'text') prev.v += v
    else parts.push({ t: 'text', v })
  }
  for (const m of body.matchAll(LINK)) {
    const start = m.index ?? 0
    if (!isCompendiumKind(m[1])) continue
    push(body.slice(last, start))
    parts.push({ t: 'link', kind: m[1], slug: m[2], label: m[3].trim() })
    last = start + m[0].length
  }
  push(body.slice(last))
  return parts.length ? parts : [{ t: 'text', v: body }]
}
