'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type { Database } from '@/lib/database.types';
import { cryptoRng } from '@/lib/combat';
import { entriesToText, parseTableText, rollTable, type TableEntry } from '@/lib/rollTable';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { createCoalescer } from '@/lib/coalesce';
import { channelHasName } from '@/lib/tokenSync';
import {
  JOURNAL_CHANGED_EVENT,
  JOURNAL_RELOAD_WAIT_MS,
  deleteConcernsKnownEntry,
  journalBroadcastTopic,
  journalListens,
} from '@/lib/journalSync';

type Entry = Database['public']['Tables']['campaign_journal']['Row'];
type RollTable = { id: string; name: string; entries: TableEntry[] };
type Tab = 'handout' | 'session_note' | 'tables';

const field = 'w-full rounded-md border border-line bg-slate px-2 py-1 text-body';

export function JournalClient({
  campaignId,
  userId,
  isDm,
  initialEntries,
  initialTables,
}: {
  campaignId: string;
  userId: string;
  isDm: boolean;
  initialEntries: Entry[];
  initialTables: RollTable[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<Tab>('handout');
  const [entries, setEntries] = useState<Entry[]>(initialEntries);
  const [tables, setTables] = useState<RollTable[]>(initialTables);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tableName, setTableName] = useState('');
  const [tableText, setTableText] = useState('');
  const [confirming, setConfirming] = useState<{ kind: 'entry' | 'table'; id: string } | null>(null);
  const [rolled, setRolled] = useState<Record<string, string>>({});

  // A handout appears or disappears when the DM adds, shows, hides or deletes it. Every signal only
  // triggers a reload and never trusts the payload (see lib/journalSync.ts for why).
  const channelRef = useRef<RealtimeChannel | null>(null);
  // Ids this client holds, so a DELETE of another campaign (or of an entry hidden from the player) is ignored.
  const knownIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    knownIdsRef.current = new Set(entries.map((e) => e.id));
  }, [entries]);
  useEffect(() => {
    const reload = createCoalescer(() => {
      void (async () => {
        const { data } = await supabase.from('campaign_journal').select('*').eq('campaign_id', campaignId).order('created_at', { ascending: false });
        if (data) setEntries(data);
      })();
    }, JOURNAL_RELOAD_WAIT_MS);
    const [changes, deletes] = journalListens(campaignId);
    // One shared topic per campaign: broadcast only reaches clients on the same topic. A previous channel
    // may still be 'leaving' (singleton client), so drop it first.
    const topic = journalBroadcastTopic(campaignId);
    for (const existing of supabase.getChannels()) {
      if (channelHasName(existing.topic, topic)) void supabase.removeChannel(existing);
    }
    const channel = supabase
      .channel(topic, { config: { private: true } })
      .on('postgres_changes', changes, () => reload.schedule())
      .on('postgres_changes', deletes, (payload) => {
        if (deleteConcernsKnownEntry(payload, knownIdsRef.current)) reload.schedule();
      })
      .on('broadcast', { event: JOURNAL_CHANGED_EVENT }, () => reload.schedule())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') reload.schedule(); // catch up after a reconnect
      });
    channelRef.current = channel;
    return () => {
      reload.cancel();
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, campaignId]);

  // The DM tells the players' browsers to reload; needed because a hide is not delivered to them by RLS.
  const announce = () => {
    void channelRef.current?.send({ type: 'broadcast', event: JOURNAL_CHANGED_EVENT, payload: {} });
  };

  const shown = entries.filter((e) => e.kind === tab);

  const addEntry = async () => {
    if (tab === 'tables' || !title.trim()) return;
    const { data, error: err } = await supabase
      .from('campaign_journal')
      .insert({ campaign_id: campaignId, kind: tab, title: title.trim(), body, created_by: userId })
      .select('*')
      .single();
    if (err || !data) return setError('Could not save. Check your connection and try again.');
    setError(null);
    setEntries((p) => [data, ...p]);
    announce();
    setTitle('');
    setBody('');
  };

  const toggleShown = async (e: Entry) => {
    const next = !e.visible_to_players;
    setEntries((p) => p.map((x) => (x.id === e.id ? { ...x, visible_to_players: next } : x)));
    const { error: err } = await supabase.from('campaign_journal').update({ visible_to_players: next }).eq('id', e.id);
    if (err) {
      setEntries((p) => p.map((x) => (x.id === e.id ? { ...x, visible_to_players: !next } : x)));
      setError('Could not change who sees it.');
      return;
    }
    announce();
  };

  const removeEntry = async (e: Entry) => {
    setConfirming(null);
    const { error: err } = await supabase.from('campaign_journal').delete().eq('id', e.id);
    if (err) return setError('Could not delete it.');
    setEntries((p) => p.filter((x) => x.id !== e.id));
    announce();
  };

  const addTable = async () => {
    const parsed = parseTableText(tableText);
    if (!tableName.trim() || parsed.length === 0) return setError('Give the table a name and at least one line.');
    const { data, error: err } = await supabase
      .from('campaign_roll_tables')
      .insert({ campaign_id: campaignId, name: tableName.trim(), entries: parsed, created_by: userId })
      .select('id, name')
      .single();
    if (err || !data) return setError('Could not save the table.');
    setError(null);
    setTables((p) => [...p, { id: data.id, name: data.name, entries: parsed }].sort((a, b) => a.name.localeCompare(b.name)));
    setTableName('');
    setTableText('');
  };

  const removeTable = async (t: RollTable) => {
    setConfirming(null);
    const { error: err } = await supabase.from('campaign_roll_tables').delete().eq('id', t.id);
    if (err) return setError('Could not delete the table.');
    setTables((p) => p.filter((x) => x.id !== t.id));
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'handout', label: 'Handouts' },
    ...(isDm ? [{ id: 'session_note' as const, label: 'Session notes' }, { id: 'tables' as const, label: 'Rollable tables' }] : []),
  ];

  return (
    <div className="space-y-4">
      <div role="tablist" className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Button key={t.id} variant={tab === t.id ? 'primary' : 'secondary'} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-aux text-danger-soft">
          {error}
        </p>
      )}

      {tab !== 'tables' && (
        <>
          {isDm && (
            <div className="panel space-y-2 p-3">
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Title" aria-label="Title" className={field} />
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={20000} placeholder="Text" aria-label="Text" className={field} />
              <Button onClick={() => void addEntry()}>{tab === 'handout' ? 'Add handout' : 'Add note'}</Button>
            </div>
          )}
          {shown.length === 0 && <p className="text-aux text-mist">{tab === 'handout' ? 'No handouts yet.' : 'No notes yet.'}</p>}
          <ul className="space-y-3">
            {shown.map((e) => (
              <li key={e.id} className="panel p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-section">{e.title}</h2>
                  {isDm && (
                    <div className="flex gap-2">
                      {e.kind === 'handout' && (
                        <Button variant="secondary" size="sm" aria-pressed={e.visible_to_players} onClick={() => void toggleShown(e)}>
                          {e.visible_to_players ? 'Shown to players' : 'Hidden from players'}
                        </Button>
                      )}
                      {confirming?.kind === 'entry' && confirming.id === e.id ? (
                        <ConfirmInline message={`Delete "${e.title}"?`} confirmLabel="Delete" onConfirm={() => void removeEntry(e)} onCancel={() => setConfirming(null)} />
                      ) : (
                        <Button variant="danger" size="sm" onClick={() => setConfirming({ kind: 'entry', id: e.id })}>
                          Delete
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                <p className="mt-2 whitespace-pre-wrap text-body">{e.body}</p>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === 'tables' && isDm && (
        <>
          <div className="panel space-y-2 p-3">
            <input value={tableName} onChange={(e) => setTableName(e.target.value)} maxLength={80} placeholder="Table name" aria-label="Table name" className={field} />
            <textarea value={tableText} onChange={(e) => setTableText(e.target.value)} rows={6} placeholder={'One result per line. Start a line with "3:" to make it three times as likely.'} aria-label="Table entries" className={field} />
            <Button onClick={() => void addTable()}>Save table</Button>
          </div>
          <ul className="space-y-3">
            {tables.map((t) => (
              <li key={t.id} className="panel p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-section">{t.name}</h2>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setRolled((r) => ({ ...r, [t.id]: rollTable(t.entries, cryptoRng)?.text ?? '' }))}>
                      Roll
                    </Button>
                    {confirming?.kind === 'table' && confirming.id === t.id ? (
                      <ConfirmInline message={`Delete the table "${t.name}"?`} confirmLabel="Delete" onConfirm={() => void removeTable(t)} onCancel={() => setConfirming(null)} />
                    ) : (
                      <Button variant="danger" size="sm" onClick={() => setConfirming({ kind: 'table', id: t.id })}>
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
                {rolled[t.id] && (
                  <p className="mt-2 text-body font-semibold" data-testid="roll-result">
                    {rolled[t.id]}
                  </p>
                )}
                <pre className="mt-2 whitespace-pre-wrap text-aux text-mist">{entriesToText(t.entries)}</pre>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
