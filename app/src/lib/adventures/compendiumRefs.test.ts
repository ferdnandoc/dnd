import { describe, expect, it } from 'vitest';
import {
  buildMissingReport,
  classifyRef,
  collectCompendiumRefs,
  describeUses,
  formatMissingList,
  groupByKind,
  offlineStatus,
  parseKnownSlugs,
} from './compendiumRefs';
import { clone, readTemplate } from './testFixtures';

const adv = () => clone(readTemplate('adventure.json'));
const book = () => clone(readTemplate('book.json'));

describe('collectCompendiumRefs', () => {
  it('finds monsters, items and where they are used in the template', () => {
    const r = collectCompendiumRefs(adv(), book());
    const slugs = (l: { slug: string }[]) => l.map((x) => x.slug);
    expect(slugs(r.monsters)).toEqual(expect.arrayContaining(['skeleton', 'ghoul', 'giant-rat', 'priest-acolyte', 'zombie']));
    expect(slugs(r.items)).toEqual(expect.arrayContaining(['srd_crowbar', 'potion-of-healing']));
    const rat = r.monsters.find((m) => m.slug === 'giant-rat')!;
    expect(rat.uses.some((u) => u.where.includes('Scene') && u.where.includes('Token'))).toBe(true);
    expect(rat.uses.some((u) => u.where.startsWith('Book / '))).toBe(true);
  });

  it('collects reinforcements, spells, generic entries and links in notes; ignores package links', () => {
    const a = adv();
    a.scenes[0].notes.intro_md = 'See [[spell:bk_zap|Zap]] and [[scene:cripta|Crypt]] and [[feat:bk_lucky]].';
    a.scenes[0].pins = [{ key: 'p', name: 'Pin A', cell: [1, 1], note_md: '[[spell:bk_zap]]' }];
    a.encounters = [
      { key: 'e', name: 'Enc', scene: a.scenes[0].key, tokens: [], reinforcements: [{ monster_slug: 'bk_orc', label: 'Orcs', positions: [[1, 1], [2, 2]] }], notes_md: '[[item:bk_ring]]' },
    ];
    const r = collectCompendiumRefs(a, undefined);
    expect(r.spells.map((s) => s.slug)).toEqual(['bk_zap']);
    expect(r.spells[0].uses).toHaveLength(2);
    expect(r.entries).toEqual([expect.objectContaining({ kind: 'feat', slug: 'bk_lucky' })]);
    const orc = r.monsters.find((m) => m.slug === 'bk_orc')!;
    expect(orc.uses).toEqual([{ where: 'Encounter "Enc" / Reinforcement "Orcs"', count: 2 }]);
    expect(r.items.map((i) => i.slug)).toContain('bk_ring');
    expect([...r.entries, ...r.spells].some((x) => x.kind === 'scene')).toBe(false);
  });

  it('counts a token with several positions and repeated links once per place', () => {
    const r = collectCompendiumRefs(adv(), book());
    const rat = r.monsters.find((m) => m.slug === 'giant-rat')!;
    expect(rat.uses.find((u) => u.where.includes('Token'))!.count).toBe(3);
  });
});

describe('report', () => {
  const refs = collectCompendiumRefs(adv(), book());
  it('classifies by pack visibility and link', () => {
    const packs = new Map([['a', { id: 'a', visibility: 'public' }], ['b', { id: 'b', visibility: 'campaigns' }]]);
    expect(classifyRef(undefined, packs, new Set())).toBe('missing');
    expect(classifyRef({ pack_id: 'a' }, packs, new Set())).toBe('found');
    expect(classifyRef({ pack_id: 'b' }, packs, new Set())).toBe('pack_not_linked');
    expect(classifyRef({ pack_id: 'b' }, packs, new Set(['b']))).toBe('found');
  });
  it('builds missing, not linked and unchecked', () => {
    const rep = buildMissingReport(refs, (r) => (r.kind === 'monster' ? (r.slug === 'ghoul' ? 'pack_not_linked' : 'missing') : r.kind === 'item' ? 'found' : 'unchecked'));
    expect(rep.notLinked.map((m) => m.slug)).toEqual(['ghoul']);
    expect(rep.missing.every((m) => m.kind === 'monster')).toBe(true);
    expect(rep.total).toBe(rep.missing.length + rep.notLinked.length + refs.items.length + refs.entries.length + refs.spells.length);
  });
  it('formats a clean copy list grouped by category', () => {
    const text = formatMissingList([
      { kind: 'item', slug: 'bk_ring' },
      { kind: 'monster', slug: 'bk_orc' },
      { kind: 'monster', slug: 'bk_elf' },
      { kind: 'feat', slug: 'bk_lucky' },
    ]);
    expect(text).toBe('Monsters (2)\nbk_orc\nbk_elf\n\nItems (1)\nbk_ring\n\nCompendium entries: feat (1)\nbk_lucky');
    expect(groupByKind([{ kind: 'spell' }, { kind: 'monster' }]).map((g) => g.kind)).toEqual(['monster', 'spell']);
  });
  it('describes uses with a cap', () => {
    const uses = Array.from({ length: 6 }, (_, i) => ({ where: `W${i}`, count: i === 0 ? 2 : 1 }));
    expect(describeUses(uses, 2)).toBe('W0 (x2); W1; and 4 more');
  });
});

describe('offline slugs', () => {
  it('rejects bad shapes and treats absent kinds as unchecked', () => {
    expect('error' in parseKnownSlugs([])).toBe(true);
    expect('error' in parseKnownSlugs({ monster: 'x' })).toBe(true);
    const p = parseKnownSlugs({ monster: ['skeleton'] });
    if (!('known' in p)) throw new Error('x');
    const st = offlineStatus(p.known);
    expect(st({ kind: 'monster', slug: 'skeleton', uses: [] })).toBe('found');
    expect(st({ kind: 'monster', slug: 'nope', uses: [] })).toBe('missing');
    expect(st({ kind: 'spell', slug: 'x', uses: [] })).toBe('unchecked');
  });
});
