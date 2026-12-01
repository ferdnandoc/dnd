import { describe, expect, it } from 'vitest'
import { parseMarkdownLite, type Block } from './markdownLite'

const text = (v: string) => ({ t: 'text', v })

describe('parseMarkdownLite', () => {
  it('parses a simple paragraph', () => {
    expect(parseMarkdownLite('Hello world')).toEqual([{ t: 'p', c: [text('Hello world')] }])
  })

  it('parses an empty string as no blocks', () => {
    expect(parseMarkdownLite('')).toEqual([])
    expect(parseMarkdownLite('\n\n  \n')).toEqual([])
  })

  it('splits two paragraphs on a blank line', () => {
    expect(parseMarkdownLite('One\n\nTwo')).toEqual([
      { t: 'p', c: [text('One')] },
      { t: 'p', c: [text('Two')] },
    ])
  })

  it('joins consecutive lines into one paragraph', () => {
    expect(parseMarkdownLite('One\nTwo')).toEqual([{ t: 'p', c: [text('One Two')] }])
  })

  it('parses headings, folding # and ## into level 3', () => {
    expect(parseMarkdownLite('### Title')).toEqual([{ t: 'h', level: 3, c: [text('Title')] }])
    expect(parseMarkdownLite('#### Sub')).toEqual([{ t: 'h', level: 4, c: [text('Sub')] }])
    expect(parseMarkdownLite('# Big')).toEqual([{ t: 'h', level: 3, c: [text('Big')] }])
    expect(parseMarkdownLite('## Mid')).toEqual([{ t: 'h', level: 3, c: [text('Mid')] }])
  })

  it('parses a list with bold text', () => {
    expect(parseMarkdownLite('- **Rage**: ends early\n* second')).toEqual([
      {
        t: 'ul',
        items: [[{ t: 'strong', c: [text('Rage')] }, text(': ends early')], [text('second')]],
      },
    ])
  })

  it('parses a numbered list', () => {
    expect(parseMarkdownLite('1. one\n2. two')).toEqual([{ t: 'ol', items: [[text('one')], [text('two')]] }])
  })

  it('parses a 2x2 table', () => {
    const src = '| A | B |\n|---|---|\n| 1 | 2 |\n| 3 | *4* |'
    expect(parseMarkdownLite(src)).toEqual([
      {
        t: 'table',
        head: [[text('A')], [text('B')]],
        rows: [
          [[text('1')], [text('2')]],
          [[text('3')], [{ t: 'em', c: [text('4')] }]],
        ],
      },
    ])
  })

  it('does not treat pipes without a separator row as a table', () => {
    const out = parseMarkdownLite('| A | B |\n| 1 | 2 |')
    expect(out).toHaveLength(1)
    expect(out[0].t).toBe('p')
  })

  it('keeps HTML as literal text', () => {
    expect(parseMarkdownLite('<script>alert(1)</script>')).toEqual([
      { t: 'p', c: [text('<script>alert(1)</script>')] },
    ])
    expect(parseMarkdownLite('<b>x</b> and <img src=x onerror=alert(1)>')).toEqual([
      { t: 'p', c: [text('<b>x</b> and <img src=x onerror=alert(1)>')] },
    ])
  })

  it('parses a name link', () => {
    expect(parseMarkdownLite('See [[Fireball]].')).toEqual([
      { t: 'p', c: [text('See '), { t: 'link', kind: null, slug: null, label: 'Fireball' }, text('.')] },
    ])
  })

  it('parses a kind:slug link with and without a label', () => {
    expect(parseMarkdownLite('[[spell:fireball|Bola de Fogo]]')).toEqual([
      { t: 'p', c: [{ t: 'link', kind: 'spell', slug: 'fireball', label: 'Bola de Fogo' }] },
    ])
    expect(parseMarkdownLite('[[spell:fireball]]')).toEqual([
      { t: 'p', c: [{ t: 'link', kind: 'spell', slug: 'fireball', label: 'fireball' }] },
    ])
  })

  it('treats a link with an unknown kind as a name link', () => {
    expect(parseMarkdownLite('[[weapon:sword]]')).toEqual([
      { t: 'p', c: [{ t: 'link', kind: null, slug: null, label: 'weapon:sword' }] },
    ])
  })

  it('keeps external links as literal text', () => {
    expect(parseMarkdownLite('[x](http://a)')).toEqual([{ t: 'p', c: [text('[x](http://a)')] }])
  })

  it('keeps a stray asterisk as text', () => {
    expect(parseMarkdownLite('5 * 3 = 15')).toEqual([{ t: 'p', c: [text('5 * 3 = 15')] }])
    expect(parseMarkdownLite('a * b * c')).toEqual([{ t: 'p', c: [text('a * b * c')] }])
  })

  it('parses emphasis with asterisks and underscores', () => {
    expect(parseMarkdownLite('*a* and _b_')).toEqual([
      { t: 'p', c: [{ t: 'em', c: [text('a')] }, text(' and '), { t: 'em', c: [text('b')] }] },
    ])
  })

  it('does not italicize snake_case words', () => {
    expect(parseMarkdownLite('use snake_case_name here')).toEqual([
      { t: 'p', c: [text('use snake_case_name here')] },
    ])
  })

  it('leaves unclosed markers as text', () => {
    expect(parseMarkdownLite('**open')).toEqual([{ t: 'p', c: [text('**open')] }])
    expect(parseMarkdownLite('[[open')).toEqual([{ t: 'p', c: [text('[[open')] }])
  })

  it('ends a paragraph at a heading or list', () => {
    const out: Block[] = parseMarkdownLite('Intro\n### H\n- a')
    expect(out.map((b) => b.t)).toEqual(['p', 'h', 'ul'])
  })
})
