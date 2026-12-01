import { describe, expect, it } from 'vitest'
import { formatChatLink, splitChatLinks } from './chatLinks'

describe('formatChatLink', () => {
  it('builds [[kind:slug|Name]]', () => {
    expect(formatChatLink('spell', 'fireball', 'Fireball')).toBe('[[spell:fireball|Fireball]]')
  })
  it('removes characters that would break the link', () => {
    expect(formatChatLink('item', 'x', 'A|B]] [[c\nd')).toBe('[[item:x|A B c d]]')
  })
})

describe('splitChatLinks', () => {
  it('returns one text part when there is no link', () => {
    expect(splitChatLinks('hello there')).toEqual([{ t: 'text', v: 'hello there' }])
  })
  it('splits text around links', () => {
    expect(splitChatLinks('Cast [[spell:fireball|Fireball]] now, or [[monster:goblin|Goblin]]!')).toEqual([
      { t: 'text', v: 'Cast ' },
      { t: 'link', kind: 'spell', slug: 'fireball', label: 'Fireball' },
      { t: 'text', v: ' now, or ' },
      { t: 'link', kind: 'monster', slug: 'goblin', label: 'Goblin' },
      { t: 'text', v: '!' },
    ])
  })
  it('keeps unknown kinds and malformed links as text', () => {
    expect(splitChatLinks('[[nope:x|Y]] [[spell:Bad Slug|Y]] [[spell:ok]] [[Fireball]]')).toEqual([
      { t: 'text', v: '[[nope:x|Y]] [[spell:Bad Slug|Y]] [[spell:ok]] [[Fireball]]' },
    ])
  })
  it('round-trips with formatChatLink', () => {
    const body = formatChatLink('class-option', 'e2e-agonizing-blast', 'Agonizing Blast')
    expect(splitChatLinks(body)).toEqual([{ t: 'link', kind: 'class-option', slug: 'e2e-agonizing-blast', label: 'Agonizing Blast' }])
  })
})
