import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readTemplate } from './testFixtures';

/** The pgTAP file embeds the docs examples. This fails when they drift apart. */
const sql = readFileSync(
  fileURLToPath(new URL('../../../supabase/tests/adventure_install.test.sql', import.meta.url)),
  'utf-8',
);

const between = (open: string, close: string) => {
  const a = sql.indexOf(open) + open.length;
  return sql.slice(a, sql.indexOf(close, a));
};

describe('adventure_install.test.sql fixtures', () => {
  it('embeds the current docs/adventure-templates/adventure.json', () => {
    expect(JSON.parse(between("set_config('fx.adv', $adv$", '$adv$'))).toEqual(readTemplate('adventure.json'));
  });
  it('embeds the current docs/adventure-templates/book.json', () => {
    expect(JSON.parse(between("set_config('fx.book', $bk$", '$bk$'))).toEqual(readTemplate('book.json'));
  });
});
