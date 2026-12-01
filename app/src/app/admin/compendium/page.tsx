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
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <Link href="/admin" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to admin
      </Link>
      <h1 className="mb-2 text-title">Compendium admin</h1>
      <p className="mb-6 text-aux text-mist">
        Entries are grouped in packs. Pick a pack, load a JSON file, check the preview and confirm. Records with a{' '}
        <code>slug</code> that already exists in the same pack are updated, not duplicated. See{' '}
        <Link href="/compendium" className="underline hover:text-bone">
          /compendium
        </Link>{' '}
        to browse what&apos;s already loaded.
      </p>

      <div className="mb-6 flex flex-wrap gap-x-4 gap-y-1 text-aux text-mist" data-testid="kind-counts">
        {counts.map(([kind, n]) => (
          <span key={kind}>
            {KIND_LABEL[kind]}: <span className="text-bone">{n}</span>
          </span>
        ))}
        {counts.length === 0 && <span>No entries yet.</span>}
      </div>

      <div className="space-y-6">
        <CompendiumImportForm packs={packs} userId={user.id} />

        <section className="space-y-3" data-testid="packs">
          <div className="flex items-center justify-between">
            <h2 className="font-medium text-bone">Packs</h2>
          </div>
          <PackForm userId={user.id} />
          {packs.map((pack) => (
            <details key={pack.id} className="rounded-md border border-line bg-slate p-3 text-aux" data-testid={`pack-${pack.slug}`}>
              <summary className="cursor-pointer text-bone">
                {pack.name}{' '}
                <span className="text-aux text-mist">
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
                  <p className="text-aux text-mist">Campaigns can read this pack only when its visibility is campaigns.</p>
                )}
              </div>
            </details>
          ))}
        </section>
      </div>
    </main>
  );
}
