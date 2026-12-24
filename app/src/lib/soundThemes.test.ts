import { expect, it } from 'vitest';
import { isSoundTheme, SOUND_THEMES, soundThemeLabel } from './soundThemes';

it('has unique keys that the database accepts', () => {
  const keys = SOUND_THEMES.map((t) => t.key);
  expect(new Set(keys).size).toBe(keys.length);
  for (const key of keys) expect(key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
});

it('knows its keys and shows an unknown one as it is', () => {
  expect(isSoundTheme('dungeon')).toBe(true);
  expect(isSoundTheme('disco')).toBe(false);
  expect(isSoundTheme(null)).toBe(false);
  expect(soundThemeLabel('dark-streets')).toBe('Dark streets');
  expect(soundThemeLabel('disco')).toBe('disco');
});
