import { writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ABILITY_KEYS, AbilityIcon, BackgroundArt, ClassArt, SpeciesArt } from './index';
import { BACKGROUND_SLUGS, CLASS_SLUGS, SPECIES_SLUGS } from './artSlugs';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe('art components', () => {
  it('render a distinct svg for every slug and a fallback for unknown ones', () => {
    const fallback = html(createElement(ClassArt, { slug: 'nope' }));
    const seen = new Set<string>();
    for (const s of CLASS_SLUGS) seen.add(html(createElement(ClassArt, { slug: s })));
    for (const s of SPECIES_SLUGS) seen.add(html(createElement(SpeciesArt, { slug: s })));
    for (const s of BACKGROUND_SLUGS) seen.add(html(createElement(BackgroundArt, { slug: s })));
    expect(seen.size).toBe(CLASS_SLUGS.length + SPECIES_SLUGS.length + BACKGROUND_SLUGS.length);
    expect(seen.has(fallback)).toBe(false);
  });
  it('is decorative unless labelled', () => {
    expect(html(createElement(ClassArt, { slug: 'wizard' }))).toContain('aria-hidden');
    expect(html(createElement(ClassArt, { slug: 'wizard', label: 'Wizard' }))).toContain('aria-label="Wizard"');
  });
  it('has an icon for each ability', () => {
    for (const a of ABILITY_KEYS) expect(html(createElement(AbilityIcon, { ability: a }))).toContain('<svg');
  });
  it('dumps a contact sheet when asked', () => {
    if (!process.env.ART_SHEET) return;
    const tile = (el: Parameters<typeof renderToStaticMarkup>[0], n: string) => `<figure><div style="width:112px">${html(el)}</div><figcaption>${n}</figcaption></figure>`;
    const all = [
      ...CLASS_SLUGS.map((s) => tile(createElement(ClassArt, { slug: s, className: 'w-full' }), s)),
      ...SPECIES_SLUGS.map((s) => tile(createElement(SpeciesArt, { slug: s, className: 'w-full' }), s)),
      ...BACKGROUND_SLUGS.map((s) => tile(createElement(BackgroundArt, { slug: s, className: 'w-full' }), s)),
      tile(createElement(ClassArt, { slug: 'nope', className: 'w-full' }), 'fallback'),
      ...ABILITY_KEYS.map((a) => tile(createElement(AbilityIcon, { ability: a, className: 'w-full' }), a)),
    ];
    writeFileSync(process.env.ART_SHEET, all.join(''));
  });
});
