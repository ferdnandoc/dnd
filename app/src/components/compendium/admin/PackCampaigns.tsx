'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export type CampaignOption = { id: string; name: string };

/** The campaigns that can read a `campaigns` pack: link and unlink them. */
export function PackCampaigns({
  packId,
  linkedIds,
  campaigns,
}: {
  packId: string;
  linkedIds: string[];
  campaigns: CampaignOption[];
}) {
  const router = useRouter();
  const [choice, setChoice] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameOf = (id: string) => campaigns.find((c) => c.id === id)?.name ?? `Campaign ${id.slice(0, 8)}`;
  const available = campaigns.filter((c) => !linkedIds.includes(c.id));

  const run = async (op: () => PromiseLike<{ error: { message: string } | null }>) => {
    setError(null);
    setPending(true);
    const { error: err } = await op();
    setPending(false);
    if (err) {
      setError(`Could not save. ${err.message}`);
      return;
    }
    setChoice('');
    router.refresh();
  };

  const link = () => {
    if (!choice) return;
    void run(() => createClient().from('compendium_pack_campaigns').insert({ pack_id: packId, campaign_id: choice }));
  };
  const unlink = (campaignId: string) =>
    void run(() => createClient().from('compendium_pack_campaigns').delete().eq('pack_id', packId).eq('campaign_id', campaignId));

  return (
    <div className="space-y-2 text-xs" data-testid="pack-campaigns">
      <p className="font-medium text-zinc-300">Campaigns that can read this pack</p>
      {linkedIds.length === 0 ? (
        <p className="text-zinc-400">None yet. Only site admins can read it.</p>
      ) : (
        <ul className="space-y-1">
          {linkedIds.map((id) => (
            <li key={id} className="flex items-center gap-2 text-zinc-300">
              <span>{nameOf(id)}</span>
              <button type="button" onClick={() => unlink(id)} disabled={pending} className="text-red-400 hover:text-red-300 disabled:opacity-50">
                Unlink
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2">
        <select
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          aria-label="Campaign to link"
          className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-200"
        >
          <option value="">Choose a campaign</option>
          {available.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button type="button" onClick={link} disabled={!choice || pending} className="rounded-md border border-zinc-700 px-3 py-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-50">
          Link campaign
        </button>
      </div>
      {error && (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
