import { describe, expect, it } from 'vitest';
import { deriveFirstSession, mapBanners, type FirstSessionInput } from '@/lib/firstSession';

const CID = 'c1';
const fresh: FirstSessionInput = {
  usernameSet: true,
  invitedOthers: 0,
  players: 0,
  maps: 0,
  map: null,
  ownedCharacters: 0,
  unownedCharacters: 0,
  encounter: null,
};
const map = {
  id: 'm1',
  gridCellSizePx: 64,
  gridOffsetXPx: 0,
  gridOffsetYPx: 0,
  fogEnabled: true,
  revealedCells: 0,
  tokens: 0,
  installed: false,
};
const nextId = (s: FirstSessionInput) => deriveFirstSession(CID, s).next?.id ?? null;

describe('deriveFirstSession', () => {
  it('starts with inviting players on a new campaign (username already set)', () => {
    const r = deriveFirstSession(CID, fresh);
    expect(r.next?.id).toBe('invite');
    expect(r.steps[0].id).toBe('invite');
    expect(r.steps[0].number).toBe(1);
    expect(r.ready).toBe(false);
    expect(r.openMap).toBeNull();
  });

  it('shows step 0 only while the username is not set, and numbers honestly', () => {
    const r = deriveFirstSession(CID, { ...fresh, usernameSet: false });
    expect(r.steps.map((s) => s.number)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r.next?.id).toBe('username');
    expect(r.next?.action?.href).toBe('/welcome?next=%2Fcampaigns%2Fc1');
    expect(deriveFirstSession(CID, fresh).steps.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('invite needs a player and, when readable, an invite beyond the owner', () => {
    expect(nextId({ ...fresh, players: 1, invitedOthers: 0 })).toBe('invite');
    expect(nextId({ ...fresh, players: 0, invitedOthers: 3 })).toBe('invite');
    expect(nextId({ ...fresh, players: 1, invitedOthers: 1 })).toBe('map');
    // not an admin: invites are unreadable, so only players count
    expect(nextId({ ...fresh, players: 1, invitedOthers: null })).toBe('map');
  });

  it('moves to characters once a map exists, and the grid step never blocks', () => {
    const s = { ...fresh, players: 1, invitedOthers: 1, maps: 1, map };
    const r = deriveFirstSession(CID, s);
    expect(r.next?.id).toBe('characters');
    const grid = r.steps.find((x) => x.id === 'grid')!;
    expect(grid.done).toBe(false);
    expect(grid.optional).toBe(true);
    expect(grid.note).toBe('Check that it matches');
    expect(r.openMap?.href).toBe('/campaigns/c1/maps/m1');
  });

  it('treats a changed cell size or offset as a calibrated grid', () => {
    const base = { ...fresh, maps: 1 };
    const grid = (m: Partial<typeof map>) => deriveFirstSession(CID, { ...base, map: { ...map, ...m } }).steps.find((x) => x.id === 'grid')!;
    expect(grid({ gridCellSizePx: 70 }).done).toBe(true);
    expect(grid({ gridOffsetXPx: 5 }).done).toBe(true);
    expect(grid({ gridOffsetYPx: -3 }).done).toBe(true);
    expect(grid({}).done).toBe(false);
    expect(grid({ installed: true }).done).toBe(true);
  });

  it('offers installing an adventure next to the map upload', () => {
    const r = deriveFirstSession(CID, fresh);
    const step = r.steps.find((x) => x.id === 'map')!;
    expect(step.secondaryAction).toEqual({ label: 'Install an adventure', href: '/campaigns/c1/adventures/install' });
  });

  it('characters count only with an owner and warn about the rest', () => {
    const s = { ...fresh, players: 1, invitedOthers: 1, maps: 1, map };
    expect(nextId({ ...s, unownedCharacters: 2 })).toBe('characters');
    const r = deriveFirstSession(CID, { ...s, unownedCharacters: 2, ownedCharacters: 1 });
    expect(r.next?.id).toBe('tokens');
    expect(r.steps.find((x) => x.id === 'characters')?.note).toBe('2 without an owner');
  });

  it('tokens, then reveal (fog off or any revealed cell counts)', () => {
    const s = { ...fresh, players: 1, invitedOthers: 1, maps: 1, ownedCharacters: 1 };
    expect(nextId({ ...s, map })).toBe('tokens');
    expect(nextId({ ...s, map: { ...map, tokens: 1 } })).toBe('reveal');
    expect(nextId({ ...s, map: { ...map, tokens: 1, revealedCells: 4 } })).toBeNull();
    expect(nextId({ ...s, map: { ...map, tokens: 1, fogEnabled: false } })).toBeNull();
  });

  it('is ready when map, characters, tokens and reveal are done, even without invites', () => {
    const r = deriveFirstSession(CID, {
      ...fresh,
      maps: 1,
      map: { ...map, tokens: 2, revealedCells: 1 },
      ownedCharacters: 1,
    });
    expect(r.ready).toBe(true);
    expect(r.next?.id).toBe('invite');
  });

  it('everything done: no next step, encounter and combat reflect the active encounter', () => {
    const all: FirstSessionInput = {
      usernameSet: true,
      invitedOthers: 2,
      players: 2,
      maps: 1,
      map: { ...map, gridCellSizePx: 50, tokens: 3, revealedCells: 10 },
      ownedCharacters: 2,
      unownedCharacters: 0,
      encounter: null,
    };
    const idle = deriveFirstSession(CID, all);
    expect(idle.next).toBeNull();
    expect(idle.ready).toBe(true);
    expect(idle.steps.filter((x) => !x.optional).every((x) => x.done)).toBe(true);
    expect(idle.steps.find((x) => x.id === 'encounter')?.done).toBe(false);

    const prepared = deriveFirstSession(CID, { ...all, encounter: { round: 0, combatants: 3 } });
    expect(prepared.steps.find((x) => x.id === 'encounter')?.done).toBe(true);
    expect(prepared.steps.find((x) => x.id === 'combat')?.done).toBe(false);

    const running = deriveFirstSession(CID, { ...all, encounter: { round: 2, combatants: 3 } });
    expect(running.steps.find((x) => x.id === 'combat')?.done).toBe(true);
    expect(running.steps.find((x) => x.id === 'combat')?.note).toBe('Round 2');
    expect(running.steps.every((x) => x.done)).toBe(true);
  });

  it('map banners: players are told the area is hidden only while fog covers everything', () => {
    expect(mapBanners({ isDm: false, tokens: 0, fogEnabled: true, revealedCells: 0 }).playerBlank).toBe(true);
    expect(mapBanners({ isDm: false, tokens: 0, fogEnabled: true, revealedCells: 3 }).playerBlank).toBe(false);
    expect(mapBanners({ isDm: false, tokens: 0, fogEnabled: false, revealedCells: 0 }).playerBlank).toBe(false);
  });

  it('map banners: the game master gets the warning, never the player notice, and tips only without tokens', () => {
    const dm = mapBanners({ isDm: true, tokens: 2, fogEnabled: true, revealedCells: 0 });
    expect(dm).toEqual({ playerBlank: false, dmFogWarning: true, dmHints: false });
    expect(mapBanners({ isDm: true, tokens: 2, fogEnabled: true, revealedCells: 1 }).dmFogWarning).toBe(false);
    expect(mapBanners({ isDm: true, tokens: 0, fogEnabled: false, revealedCells: 0 }).dmHints).toBe(true);
    expect(mapBanners({ isDm: false, tokens: 0, fogEnabled: false, revealedCells: 0 }).dmHints).toBe(false);
  });

  it('every pending step with an action has a destination', () => {
    for (const s of [fresh, { ...fresh, maps: 1, map }]) {
      for (const step of deriveFirstSession(CID, s).steps) {
        if (step.action) expect(step.action.href).toMatch(/^(#|\/)/);
      }
    }
  });
});
