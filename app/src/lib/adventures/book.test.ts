import { describe, expect, it } from 'vitest';
import { parseMarkdownLite } from '@/lib/compendium/markdownLite';
import { MAX_MESSAGE_LENGTH } from '@/lib/chat';
import {
  buildOutline,
  neighbour,
  queryWords,
  readAloudToLog,
  sectionsForScene,
  sectionText,
  snippet,
  stripMarkdown,
  visibleOutline,
  type SectionHead,
} from './book';

const S = (position: number, section_key: string, level: number, scene_key: string | null = null): SectionHead => ({
  position,
  section_key,
  level,
  title: section_key,
  scene_key,
});

const sections = [
  S(1, 'cap-1', 1),
  S(2, 'cap-1-a', 2),
  S(3, 'cap-1-a-i', 3, 'capela'),
  S(4, 'cap-1-b', 2),
  S(5, 'cap-2', 1, 'cripta'),
  S(6, 'cap-2-a', 2, 'cripta'),
];

describe('buildOutline', () => {
  it('sets parents and children by level, in reading order', () => {
    const o = buildOutline([...sections].reverse());
    expect(o.map((e) => e.section_key)).toEqual(['cap-1', 'cap-1-a', 'cap-1-a-i', 'cap-1-b', 'cap-2', 'cap-2-a']);
    expect(o.map((e) => e.parent)).toEqual([null, 'cap-1', 'cap-1-a', 'cap-1', null, 'cap-2']);
    expect(o.map((e) => e.hasChildren)).toEqual([true, true, false, false, true, false]);
  });
});

describe('visibleOutline', () => {
  const o = buildOutline(sections);
  it('shows everything when nothing is collapsed', () => {
    expect(visibleOutline(o, new Set())).toHaveLength(6);
  });
  it('hides every descendant of a collapsed section', () => {
    expect(visibleOutline(o, new Set(['cap-1'])).map((e) => e.section_key)).toEqual(['cap-1', 'cap-2', 'cap-2-a']);
    expect(visibleOutline(o, new Set(['cap-1-a'])).map((e) => e.section_key)).toEqual([
      'cap-1',
      'cap-1-a',
      'cap-1-b',
      'cap-2',
      'cap-2-a',
    ]);
  });
});

describe('sectionsForScene', () => {
  it('takes the sections of the scene and the one the scene names, once each', () => {
    expect(sectionsForScene(sections, 'cripta', 'cap-2').map((s) => s.section_key)).toEqual(['cap-2', 'cap-2-a']);
    expect(sectionsForScene(sections, 'capela', 'cap-1-b').map((s) => s.section_key)).toEqual(['cap-1-a-i', 'cap-1-b']);
  });
  it('is empty for a map that is not a scene of the package', () => {
    expect(sectionsForScene(sections, null, null)).toEqual([]);
    expect(sectionsForScene(sections, 'torre', null)).toEqual([]);
  });
});

describe('stripMarkdown', () => {
  it('turns links and emphasis into plain words', () => {
    expect(stripMarkdown('Um **sino** [[monster:bk_ghoul|Carnical]] e [[scene:cripta|a cripta]]')).toBe(
      'Um sino Carnical e a cripta',
    );
    expect(stripMarkdown('### Titulo\n\n_dica_ do *mestre*')).toBe('Titulo dica do mestre');
  });
});

describe('search helpers', () => {
  it('folds accents and splits words like the index', () => {
    expect(queryWords('Pórtico  do Sino!')).toEqual(['portico', 'do', 'sino']);
  });
  it('centres the snippet on the first hit and marks the cut sides', () => {
    const text = `${'palavra '.repeat(40)}o sino rachado toca${' fim'.repeat(60)}`;
    const s = snippet(text, 'SINO');
    expect(s.startsWith('… ')).toBe(true);
    expect(s.endsWith(' …')).toBe(true);
    expect(s).toContain('sino rachado');
  });
  it('matches accents either way and falls back to the start', () => {
    expect(snippet('A capela é antiga e escura.', 'capéla')).toContain('capela');
    expect(snippet('Texto curto sem a palavra', 'zzz')).toBe('Texto curto sem a palavra');
    expect(snippet('', 'x')).toBe('');
  });
  it('joins the text of every block', () => {
    expect(
      sectionText([
        { type: 'markdown', md: 'um' },
        { type: 'image', asset: 'a' },
        { type: 'read_aloud', md: 'dois' },
        { type: 'handout', key: 'h', title: 'Carta', md: 'tres' },
      ]),
    ).toBe('um\n\ndois\n\nCarta tres');
  });
});

describe('readAloudToLog', () => {
  it('sends the plain text', () => {
    expect(readAloudToLog('O **sino** soa em [[scene:capela|Capela]].')).toEqual({ ok: true, body: 'O sino soa em Capela.' });
  });
  it('accepts exactly the chat limit and refuses one character more', () => {
    expect(readAloudToLog('a'.repeat(MAX_MESSAGE_LENGTH))).toMatchObject({ ok: true });
    const over = readAloudToLog('a'.repeat(MAX_MESSAGE_LENGTH + 1));
    expect(over).toMatchObject({ ok: false });
    expect(over.ok === false && over.error).toContain('2000');
  });
  it('measures the text that is sent, not the markup', () => {
    const md = `[[monster:bk_ghoul|${'a'.repeat(1990)}]]`;
    expect(md.length).toBeGreaterThan(MAX_MESSAGE_LENGTH);
    expect(readAloudToLog(md)).toMatchObject({ ok: true });
  });
  it('refuses an empty passage', () => {
    expect(readAloudToLog('  ')).toMatchObject({ ok: false });
  });
});

describe('neighbour', () => {
  const o = buildOutline(sections);
  it('walks the reading order and stops at the ends', () => {
    expect(neighbour(o, 'cap-1-a', 1)?.section_key).toBe('cap-1-a-i');
    expect(neighbour(o, 'cap-1-a', -1)?.section_key).toBe('cap-1');
    expect(neighbour(o, 'cap-1', -1)).toBeNull();
    expect(neighbour(o, 'cap-2-a', 1)).toBeNull();
    expect(neighbour(o, 'nope', 1)).toBeNull();
  });
});

type Node = { t: string; kind?: string | null; slug?: string | null; v?: string };
const firstParagraph = (src: string, bookLinks: boolean): Node[] =>
  (parseMarkdownLite(src, { bookLinks })[0] as unknown as { c: Node[] }).c;

describe('Book markdown links', () => {
  const src = 'Veja [[scene:cripta|a cripta]] e [[section:cap-2|o capitulo]] e [[encounter:emboscada|a luta]].';
  it('turns scene, encounter and section links into links only in Book mode', () => {
    const kinds = firstParagraph(src, true)
      .filter((n) => n.t === 'link')
      .map((n) => n.kind);
    expect(kinds).toEqual(['scene', 'section', 'encounter']);
    const plain = firstParagraph(src, false).filter((n) => n.t === 'link');
    expect(plain.every((n) => n.kind === null)).toBe(true);
  });
  it('keeps compendium links working in Book mode and HTML as text', () => {
    const nodes = firstParagraph('[[monster:bk_ghoul|Carnical]] <b>x</b>', true);
    expect(nodes[0]).toMatchObject({ t: 'link', kind: 'monster', slug: 'bk_ghoul' });
    expect(nodes[1]).toMatchObject({ t: 'text', v: ' <b>x</b>' });
  });
});
