import { describe, expect, it } from 'vitest';
import { checkTokenDetails, creatureSizeOf } from '@/lib/tokenActions';

describe('creatureSizeOf', () => {
  it('uses the stored creature size, else matches the cell size', () => {
    expect(creatureSizeOf({ creature_size: 'large', size_cells: 2 })).toBe('large');
    expect(creatureSizeOf({ creature_size: null, size_cells: 3 })).toBe('huge');
    expect(creatureSizeOf({ creature_size: null, size_cells: 0.5 })).toBe('tiny');
    expect(creatureSizeOf({ creature_size: null, size_cells: 7 })).toBe('medium');
  });
});

describe('checkTokenDetails', () => {
  const ok = { label: ' Goblin Boss ', color: '#3b82f6', creature_size: 'small', owner_user_id: 'u1' };
  it('cleans a valid form and keeps the owner only for player tokens', () => {
    const r = checkTokenDetails(ok, 'player');
    expect(r).toEqual({ ok: true, details: { label: 'Goblin Boss', color: '#3b82f6', creature_size: 'small', owner_user_id: 'u1' } });
    const m = checkTokenDetails(ok, 'monster');
    expect(m.ok && m.details.owner_user_id).toBeNull();
  });
  it('says what to fix', () => {
    expect(checkTokenDetails({ ...ok, label: '  ' }, 'npc')).toEqual({ ok: false, error: 'Give the token a name.' });
    expect(checkTokenDetails({ ...ok, label: 'x'.repeat(61) }, 'npc').ok).toBe(false);
    expect(checkTokenDetails({ ...ok, color: 'red' }, 'npc').ok).toBe(false);
    expect(checkTokenDetails({ ...ok, creature_size: 'colossal' }, 'npc').ok).toBe(false);
  });
});
