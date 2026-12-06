import { describe, expect, it } from 'vitest';
import { deleteConcernsKnownEntry, journalBroadcastTopic, journalListens } from './journalSync';

describe('journalSync', () => {
  it('uses one broadcast topic per campaign', () => {
    expect(journalBroadcastTopic('abc')).toBe('journal-live:abc');
    expect(journalBroadcastTopic('abc')).not.toBe(journalBroadcastTopic('def'));
  });

  it('filters INSERT/UPDATE by campaign but listens to DELETE unfiltered', () => {
    const [all, del] = journalListens('abc');
    expect(all.filter).toBe('campaign_id=eq.abc');
    expect(del.event).toBe('DELETE');
    expect('filter' in del).toBe(false);
  });

  it('reloads on a DELETE only when the id is an entry the client holds', () => {
    const known = new Set(['a', 'b']);
    expect(deleteConcernsKnownEntry({ old: { id: 'a' } }, known)).toBe(true);
    expect(deleteConcernsKnownEntry({ old: { id: 'zzz' } }, known)).toBe(false);
    expect(deleteConcernsKnownEntry({ old: { id: 'a' } }, new Set())).toBe(false);
  });

  it('reloads when the DELETE payload cannot be read', () => {
    const known = new Set(['a']);
    expect(deleteConcernsKnownEntry(null, known)).toBe(true);
    expect(deleteConcernsKnownEntry({}, known)).toBe(true);
    expect(deleteConcernsKnownEntry({ old: {} }, known)).toBe(true);
    expect(deleteConcernsKnownEntry({ old: { id: 5 } }, known)).toBe(true);
  });
});
