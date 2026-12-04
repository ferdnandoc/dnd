import { describe, expect, it } from 'vitest';
import { journalBroadcastTopic, journalListens } from './journalSync';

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
});
