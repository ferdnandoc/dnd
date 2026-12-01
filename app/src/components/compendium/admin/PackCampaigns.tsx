'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { selectClasses } from '@/components/ui/styles';
import { describeFailureNow } from '@/lib/formMessages';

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

  const run = async (op: () => PromiseLike<{ error: { code?: string | null; message?: string | null } | null }>) => {
    setError(null);
    setPending(true);
    const { error: err } = await op();
    setPending(false);
    if (err) {
      setError(describeFailureNow(err, 'change the campaigns of this pack'));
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
    <div className="space-y-2 text-aux" data-testid="pack-campaigns">
      <h3 className="text-aux font-semibold text-bone">Campaigns that can read this pack</h3>
      {linkedIds.length === 0 ? (
        <p className="text-mist">None yet. Only site admins can read it.</p>
      ) : (
        <ul className="space-y-1">
          {linkedIds.map((id) => (
            <li key={id} className="flex flex-wrap items-center gap-2 text-bone">
              <span>{nameOf(id)}</span>
              <Button variant="secondary" size="sm" onClick={() => unlink(id)} disabled={pending} aria-label={`Unlink ${nameOf(id)}`}>
                Unlink
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[12rem] flex-1">
          <Field label="Campaign to link">
            {(p) => (
              <select {...p} value={choice} onChange={(e) => setChoice(e.target.value)} className={selectClasses}>
                <option value="">Choose a campaign</option>
                {available.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <Button variant="secondary" onClick={link} disabled={!choice} loading={pending}>
          {pending ? 'Saving...' : 'Link campaign'}
        </Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
