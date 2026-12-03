import { describe, expect, it } from 'vitest';
import {
  MOVE_MESSAGES,
  actionableRequests,
  cellVisibleToPlayer,
  currentRequest,
  describeMove,
  describeMoveFailure,
  destinationProblem,
  liveRequests,
  moveShortcut,
  needsApproval,
  outcomeNotice,
  removeRequest,
  upsertRequest,
  type MoveRequestRow,
} from '@/lib/moveRequests';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const req = (id: string, over: Partial<MoveRequestRow> = {}): MoveRequestRow => ({
  id,
  campaign_id: 'c',
  map_id: 'm',
  token_id: `t-${id}`,
  requested_by: 'p1',
  from_col: 1,
  from_row: 1,
  to_col: 2,
  to_row: 2,
  status: 'pending',
  created_at: '2026-12-03T11:50:00Z',
  expires_at: '2026-12-03T12:20:00Z',
  resolved_at: null,
  resolved_by: null,
  ...over,
});

describe('needsApproval', () => {
  const map = { require_move_approval: true };
  it('is true for a player moving their own token', () => {
    expect(needsApproval({ isDm: false, map, token: { owner_user_id: 'p1' }, userId: 'p1' })).toBe(true);
  });
  it('is false for the game master, even on a token with an owner', () => {
    expect(needsApproval({ isDm: true, map, token: { owner_user_id: 'p1' }, userId: 'd' })).toBe(false);
  });
  it('is false when the map does not require it', () => {
    expect(needsApproval({ isDm: false, map: { require_move_approval: false }, token: { owner_user_id: 'p1' }, userId: 'p1' })).toBe(false);
  });
  it('is false for a token the player does not own', () => {
    expect(needsApproval({ isDm: false, map, token: { owner_user_id: 'p2' }, userId: 'p1' })).toBe(false);
  });
});

describe('request lists', () => {
  it('keeps pending, unexpired requests, oldest first', () => {
    const rows = [
      req('b', { created_at: '2026-12-03T11:55:00Z' }),
      req('a'),
      req('old', { expires_at: '2026-12-03T11:59:00Z' }),
      req('done', { status: 'approved', resolved_at: '2026-12-03T11:56:00Z' }),
    ];
    expect(liveRequests(rows, NOW).map((r) => r.id)).toEqual(['a', 'b']);
  });
  it('drops a request whose token is no longer on the origin cell', () => {
    const rows = [req('a'), req('b')];
    const tokens = [
      { id: 't-a', grid_col: 1, grid_row: 1 },
      { id: 't-b', grid_col: 5, grid_row: 5 },
    ];
    expect(actionableRequests(rows, tokens, NOW).map((r) => r.id)).toEqual(['a']);
  });
  it('drops a request whose token is not on this list', () => {
    expect(actionableRequests([req('a')], [], NOW)).toEqual([]);
  });
  it('upsert replaces by id and a newer request of the same token', () => {
    const first = req('a', { token_id: 't' });
    const second = req('b', { token_id: 't', created_at: '2026-12-03T11:55:00Z' });
    expect(upsertRequest([first], second).map((r) => r.id)).toEqual(['b']);
    expect(upsertRequest([second], { ...second, status: 'declined' })[0].status).toBe('declined');
  });
  it('remove drops one id', () => {
    expect(removeRequest([req('a'), req('b')], 'a').map((r) => r.id)).toEqual(['b']);
  });
  it('current request is the chosen one if still actionable, else the oldest', () => {
    const list = [req('a'), req('b')];
    expect(currentRequest(list, 'b')?.id).toBe('b');
    expect(currentRequest(list, 'gone')?.id).toBe('a');
    expect(currentRequest([], 'a')).toBeNull();
  });
});

describe('outcomeNotice', () => {
  it('tells the requester when the move was declined', () => {
    expect(outcomeNotice(req('a'), req('a', { status: 'declined' }), 'p1')).toBe('Move declined');
  });
  it('says nothing to anybody else', () => {
    expect(outcomeNotice(req('a'), req('a', { status: 'declined' }), 'p2')).toBeNull();
  });
  it('says nothing twice for a request already resolved', () => {
    expect(outcomeNotice(req('a', { status: 'declined' }), req('a', { status: 'declined' }), 'p1')).toBeNull();
  });
  it('says nothing for a pending update', () => {
    expect(outcomeNotice(undefined, req('a'), 'p1')).toBeNull();
  });
});

describe('cellVisibleToPlayer', () => {
  const base = { cols: 4, rows: 3, fogEnabled: true, revealed: [[1, 1]] as number[][], paint: null };
  it('manual: only revealed cells when the fog is on', () => {
    expect(cellVisibleToPlayer({ ...base, col: 1, row: 1 })).toBe(true);
    expect(cellVisibleToPlayer({ ...base, col: 2, row: 1 })).toBe(false);
  });
  it('manual: the order of col and row matters', () => {
    expect(cellVisibleToPlayer({ ...base, revealed: [[2, 1]], col: 1, row: 2 })).toBe(false);
  });
  it('manual: everything when the fog is off', () => {
    expect(cellVisibleToPlayer({ ...base, fogEnabled: false, col: 3, row: 2 })).toBe(true);
  });
  it('outside the grid is never visible', () => {
    expect(cellVisibleToPlayer({ ...base, fogEnabled: false, col: 4, row: 0 })).toBe(false);
    expect(cellVisibleToPlayer({ ...base, fogEnabled: false, col: 0, row: -1 })).toBe(false);
  });
  it('dynamic: black and memory cells are not visible, gray and dim ones are', () => {
    const n = 12;
    const black = new Uint8Array(n);
    const memory = new Uint8Array(n);
    black[1] = 1; // col 1 row 0
    memory[5] = 1; // col 1 row 1
    const paint = { black, memory };
    expect(cellVisibleToPlayer({ ...base, paint, col: 1, row: 0 })).toBe(false);
    expect(cellVisibleToPlayer({ ...base, paint, col: 1, row: 1 })).toBe(false);
    expect(cellVisibleToPlayer({ ...base, paint, col: 2, row: 1 })).toBe(true);
  });
  it('dynamic: null masks (everything seen) are visible', () => {
    expect(cellVisibleToPlayer({ ...base, paint: { black: null, memory: null }, col: 3, row: 2 })).toBe(true);
  });
  it('dynamic: a finer mask (sub 2) is read at the centre of the cell, and unseen counts as hidden', () => {
    const fine = new Uint8Array(4 * 2 * 3 * 2);
    fine[(1 * 2 + 1) * (4 * 2) + 2 * 2 + 1] = 1; // col 2 row 1
    const paint = { sub: 2, black: null, memory: null, unseen: fine };
    expect(cellVisibleToPlayer({ ...base, paint, col: 2, row: 1 })).toBe(false);
    expect(cellVisibleToPlayer({ ...base, paint, col: 1, row: 1 })).toBe(true);
  });
  it('destinationProblem gives the short messages', () => {
    expect(destinationProblem({ ...base, col: 2, row: 1 })).toBe(MOVE_MESSAGES.notVisible);
    expect(destinationProblem({ ...base, col: 9, row: 1 })).toBe(MOVE_MESSAGES.outside);
    expect(destinationProblem({ ...base, col: 1, row: 1 })).toBeNull();
  });
});

describe('describeMoveFailure', () => {
  it('maps the database codes to short text and never shows the raw message', () => {
    expect(describeMoveFailure({ message: 'move_destination_hidden' }, 'x')).toBe(MOVE_MESSAGES.notVisible);
    expect(describeMoveFailure({ message: 'move_request_expired' }, 'x')).toBe(MOVE_MESSAGES.expired);
    expect(describeMoveFailure({ message: 'move_request_not_pending' }, 'x')).toBe(MOVE_MESSAGES.alreadyDone);
    expect(describeMoveFailure({ message: 'move_map_unavailable' }, 'x')).toBe('This map is not available right now.');
    expect(describeMoveFailure({ message: 'move_request_not_applied' }, 'x')).toBe(MOVE_MESSAGES.tryAgain);
    expect(describeMoveFailure({ message: 'boom: secret detail' }, 'fallback')).toBe('fallback');
    expect(describeMoveFailure(null, 'fallback')).toBe('fallback');
  });
});

describe('moveShortcut', () => {
  const press = (key: string, extra: Partial<Parameters<typeof moveShortcut>[0]> = {}) =>
    moveShortcut({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, ...extra });
  it('maps A, D and Shift+A', () => {
    expect(press('a')).toBe('approve');
    expect(press('d')).toBe('decline');
    expect(press('A', { shiftKey: true })).toBe('approveAll');
  });
  it('ignores typing in fields and browser shortcuts', () => {
    expect(press('a', { target: { tagName: 'INPUT' } })).toBeNull();
    expect(press('a', { target: { tagName: 'TEXTAREA' } })).toBeNull();
    expect(press('a', { target: { tagName: 'DIV', isContentEditable: true } })).toBeNull();
    expect(press('a', { ctrlKey: true })).toBeNull();
    expect(press('x')).toBeNull();
  });
});

describe('describeMove', () => {
  it('counts cells from 1', () => {
    expect(describeMove(req('a'))).toBe('(2, 2) to (3, 3)');
  });
});
