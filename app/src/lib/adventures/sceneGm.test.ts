import { describe, expect, it } from 'vitest';
import { hasSceneNotes, parseSceneGm } from './sceneGm';

describe('parseSceneGm', () => {
  it('reads notes, pins and the Book section the installer stores', () => {
    const gm = parseSceneGm({
      notes: { intro_md: 'Chegada', outcomes_md: 'Saida' },
      book_section: 'cap-2',
      pins: [
        { key: 'sino', name: 'Sino', cell: [3, 4], note_md: 'Rachado', book_section: 'cap-2-a' },
        { key: 'ruim', name: 'Sem celula', cell: 'x' },
      ],
    });
    expect(gm.intro_md).toBe('Chegada');
    expect(gm.purpose_md).toBeNull();
    expect(gm.book_section).toBe('cap-2');
    expect(gm.pins).toEqual([{ key: 'sino', name: 'Sino', cell: [3, 4], note_md: 'Rachado', book_section: 'cap-2-a' }]);
    expect(hasSceneNotes(gm)).toBe(true);
  });
  it('survives anything else', () => {
    for (const v of [null, undefined, 3, 'x', [], { notes: 5, pins: 'x' }]) {
      const gm = parseSceneGm(v);
      expect(gm.pins).toEqual([]);
      expect(hasSceneNotes(gm)).toBe(false);
    }
  });
});
