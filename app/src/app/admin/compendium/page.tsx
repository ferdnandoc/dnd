import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ExportButton } from '@/components/compendium/admin/ExportButton';
import { CompendiumImportForm } from '@/components/compendium/admin/CompendiumImportForm';
import { PackCampaigns } from '@/components/compendium/admin/PackCampaigns';
import { PackForm } from '@/components/compendium/admin/PackForm';
import type { CompendiumPackRow } from '@/lib/compendium';
import { ENTRY_CATEGORIES, KIND_LABEL, TYPED_KINDS, tableOf, type CompendiumKind } from '@/lib/compendium/kinds';

const ALL_KINDS: CompendiumKind[] = [...TYPED_KINDS, ...ENTRY_CATEGORIES];

export default async function AdminCompendiumPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  if (!profile?.is_site_admin) redirect('/campaigns');

  const [{ data: packRows }, { data: linkRows }, { data: campaignRows }, kindCounts] = await Promise.all([
    supabase.from('compendium_packs').select('*').order('name'),
    supabase.from('compendium_pack_campaigns').select('pack_id, campaign_id'),
    supabase.from('campaigns').select('id, name').order('name'),
    // Three typed tables, and the generic table grouped by category.
    Promise.all(
      ALL_KINDS.map(async (kind) => {
        const table = tableOf(kind);
        const { count } =
          table === 'compendium_entries'
            ? await supabase.from('compendium_entries').select('*', { count: 'exact', head: true }).eq('category', kind)
            : await supabase.from(table).select('*', { count: 'exact', head: true });
        return [kind, count ?? 0] as const;
      }),
    ),
  ]);
  const packs = (packRows ?? []) as unknown as CompendiumPackRow[];
  const campaigns = campaignRows ?? [];
  const linkedTo = (packId: string) => (linkRows ?? []).filter((l) => l.pack_id === packId).map((l) => l.campaign_id);
  const counts = kindCounts.filter(([, n]) => n > 0);

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href="/admin" className="text-sm text-zinc-400 hover:text-zinc-300">
        ← Admin
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Structured compendium</h1>
      <p className="mb-6 text-xs text-zinc-400">
        Entries are grouped in packs. Pick a pack, load a JSON file, check the preview and confirm. Records with a{' '}
        <code>slug</code> that already exists in the same pack are updated, not duplicated. See{' '}
        <Link href="/compendium" className="underline hover:text-zinc-300">
          /compendium
        </Link>{' '}
        to browse what&apos;s already loaded.
      </p>

      <div className="mb-6 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400" data-testid="kind-counts">
        {counts.map(([kind, n]) => (
          <span key={kind}>
            {KIND_LABEL[kind]}: <span className="text-zinc-300">{n}</span>
          </span>
        ))}
        {counts.length === 0 && <span>No entries yet.</span>}
      </div>

      <div className="space-y-6">
        <CompendiumImportForm packs={packs} userId={user.id} />

        <section className="space-y-3" data-testid="packs">
          <div className="flex items-center justify-between">
            <h2 className="font-medium text-zinc-300">Packs</h2>
          </div>
          <PackForm userId={user.id} />
          {packs.map((pack) => (
            <details key={pack.id} className="rounded-md border border-zinc-800 p-3 text-sm" data-testid={`pack-${pack.slug}`}>
              <summary className="cursor-pointer text-zinc-300">
                {pack.name}{' '}
                <span className="text-xs text-zinc-400">
                  ({pack.slug}, {pack.license}, {pack.visibility}
                  {pack.slug_prefix ? `, prefix ${pack.slug_prefix}` : ''})
                </span>
              </summary>
              <div className="mt-3 space-y-4">
                <PackForm pack={pack} userId={user.id} />
                <ExportButton pack={pack} />
                {pack.visibility === 'campaigns' ? (
                  <PackCampaigns packId={pack.id} linkedIds={linkedTo(pack.id)} campaigns={campaigns} />
                ) : (
                  <p className="text-xs text-zinc-400">Campaigns can read this pack only when its visibility is campaigns.</p>
                )}
              </div>
            </details>
          ))}
        </section>
      </div>
    </main>
  );
}
