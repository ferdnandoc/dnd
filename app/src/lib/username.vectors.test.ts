import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import vectors from './username.vectors.json';
import { foldUsername, validateUsername } from './username';

type Vector = { input: string; expect: string };
const list = vectors as Vector[];

describe('shared username vectors (the same list is run by pgTAP)', () => {
  it.each(list)('$input -> $expect', ({ input, expect: want }) => {
    const r = validateUsername(input);
    expect(r.ok ? `ok:${r.name}` : r.code).toBe(want);
  });

  it('folds accents and dotted/dotless i the same way as the database', () => {
    expect(foldUsername('ADMİN')).toBe('admin');
    expect(foldUsername('Admın')).toBe('admin');
    expect(foldUsername('Àdmín')).toBe('admin');
    expect(foldUsername('Øre')).toBe('ore');
  });

  it('the generated pgTAP file is up to date (UPDATE_VECTORS=1 rewrites it)', () => {
    const hex = (s: string) => Buffer.from(s, 'utf8').toString('hex');
    const lines = list.map(({ input, expect: want }, i) => {
      const n = `public.normalize_username(convert_from(decode('${hex(input)}', 'hex'), 'UTF8'))`;
      return `select is(case when public.username_problem(${n}) is null then 'ok:' || ${n} else public.username_problem(${n}) end, '${want.replace(/'/g, "''")}', 'vector ${i + 1}');`;
    });
    const body = [
      '-- GENERATED from src/lib/username.vectors.json by src/lib/username.vectors.test.ts. Do not edit.',
      '-- Regenerate: UPDATE_VECTORS=1 npx vitest run src/lib/username.vectors.test.ts',
      'begin;',
      'create extension if not exists pgtap with schema extensions;',
      'set local search_path = public, extensions;',
      `select plan(${lines.length});`,
      ...lines,
      'select * from finish();',
      'rollback;',
      '',
    ].join('\n');
    const path = fileURLToPath(new URL('../../supabase/tests/usernames_vectors.test.sql', import.meta.url));
    if (process.env.UPDATE_VECTORS) writeFileSync(path, body);
    expect(readFileSync(path, 'utf8')).toBe(body);
  });
});
