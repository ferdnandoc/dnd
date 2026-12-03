import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ExportButton } from '@/components/compendium/admin/ExportButton';
import { CompendiumImportForm } from '@/components/compendium/admin/CompendiumImportForm';
import { PackCampaigns } from '@/components/compendium/admin/PackCampaigns';
import { AdminUploadForm } from '@/components/AdminUploadForm';
import { PackForm } from '@/components/compendium/admin/PackForm';
import type { CompendiumPackRow } from '@/lib/compendium';
import { ENTRY_CATEGORIES, KIND_LABEL, RULESET_LABEL, TYPED_KINDS, VISIBILITY_LABEL, rulesetOf, tableOf, type CompendiumKind, type PackVisibility } from '@/lib/compendium/kinds';

const SOURCE_KIND_LABEL: Record<string, string> = { book: 'Book', adventure: 'Adventure', other: 'Other' };

const ALL_KINDS: CompendiumKind[] = [...TYPED_KINDS, ...ENTRY_CATEGORIES];

export default async function AdminCompendiumPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  if (!profile?.is_site_admin) redirect('/campaigns');

  const [{ data: packRows }, { data: linkRows }, { data: campaignRows }, { data: sources }, kindCounts] = await Promise.all([
    supabase.from('compendium_packs').select('*').order('name'),
    supabase.from('compendium_pack_campaigns').select('pack_id, campaign_id'),
    supabase.from('campaigns').select('id, name').order('name'),
    supabase.from('compendium_sources').select('*').order('created_at', { ascending: false }),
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
        Everything uploaded lives here, in one compendium. Each pack is an SRD, 5e or 5.5e source and is readable by everyone, by all game masters, by chosen campaigns or only by you. Pick a pack, load a JSON file, check the preview and confirm. Records with a{' '}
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
            <h2 className="text-section">Packs</h2>
          </div>
          <PackForm userId={user.id} />
          {packs.map((pack) => (
            <details key={pack.id} className="panel p-3 text-aux" data-testid={`pack-${pack.slug}`}>
              <summary className="cursor-pointer text-bone">
                {pack.name}{' '}
                <span className="text-aux text-mist">
                  ({pack.slug}, {RULESET_LABEL[rulesetOf(pack)]}, {VISIBILITY_LABEL[pack.visibility as PackVisibility] ?? pack.visibility}
                  {pack.slug_prefix ? `, prefix ${pack.slug_prefix}` : ''})
                </span>
              </summary>
              <div className="mt-3 space-y-4">
                <PackForm pack={pack} userId={user.id} />
                <ExportButton pack={pack} />
                {pack.visibility === 'campaigns' ? (
                  <PackCampaigns packId={pack.id} linkedIds={linkedTo(pack.id)} campaigns={campaigns} />
                ) : (
                  <p className="text-aux text-mist">Choose "Chosen campaigns" to pick which campaigns can read this pack.</p>
                )}
              </div>
            </details>
          ))}
        </section>

        <section className="space-y-3" data-testid="documents">
          <h2 className="text-section">Documents</h2>
          <p className="max-w-measure text-aux text-mist">
            Books, adventures and other Markdown files kept as raw text. Only you can open them.
          </p>
          <ul className="divide-y divide-line panel">
            {sources?.length ? (
              sources.map((source) => (
                <li key={source.id}>
                  <Link href={`/admin/${source.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-slate-hover">
                    <span>{source.name}</span>
                    <span className="text-aux text-mist">{SOURCE_KIND_LABEL[source.kind] ?? source.kind}</span>
                  </Link>
                </li>
              ))
            ) : (
              <li className="px-4 py-6 text-center text-aux text-mist">No documents yet.</li>
            )}
          </ul>
          <AdminUploadForm userId={user.id} />
        </section>
      </div>
    </main>
  );
}
