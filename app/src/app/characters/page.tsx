import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LibraryActions, type CampaignChoice } from '@/components/library/LibraryActions';
import { Wordmark } from '@/components/brand/Wordmark';
import { buttonClasses } from '@/components/ui/styles';
import { libraryLine } from '@/lib/libraryActions';
import { createClient } from '@/lib/supabase/server';

const navLink = 'inline-flex min-h-11 items-center rounded-md px-2 text-aux text-mist hover:text-bone';

export default async function MyCharactersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: rows }, { data: memberships }] = await Promise.all([
    supabase
      .from('library_characters')
      .select('id, name, race, class, level, hit_points_max, created_at')
      .order('created_at', { ascending: false }),
    supabase.from('campaign_members').select('campaigns(id, name)').eq('user_id', user.id),
  ]);

  const campaigns: CampaignChoice[] = (memberships ?? [])
    .map((m) => (Array.isArray(m.campaigns) ? m.campaigns[0] : m.campaigns))
    .filter((c): c is CampaignChoice => !!c)
    .sort((a, b) => a.name.localeCompare(b.name));
  const characters = rows ?? [];

  return (
    <>
      <div aria-hidden className="table-band" />
      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <Wordmark className="text-bone" />
          <nav aria-label="Pages" className="-mx-2 flex flex-wrap items-center gap-x-1 sm:mx-0">
            <Link href="/campaigns" className={navLink}>
              Campaigns
            </Link>
            <Link href="/compendium" className={navLink}>
              Compendium
            </Link>
            <Link href="/profile" className={navLink}>
              Profile
            </Link>
          </nav>
          <div className="mt-6 flex w-full flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-display">My characters</h1>
              <p className="mt-2 max-w-measure text-body text-mist">
                Your own library. Create a character once, print it, or import a copy into any campaign you belong to.
              </p>
            </div>
            {characters.length > 0 && (
              <Link href="/characters/new" className={buttonClasses('primary')}>
                Create character
              </Link>
            )}
          </div>
        </header>

        {characters.length === 0 ? (
          <section aria-labelledby="empty-heading" className="panel p-6">
            <h2 id="empty-heading" className="mb-1 text-section">
              Create your first character
            </h2>
            <p className="mb-4 max-w-measure text-body text-mist">
              A guided builder picks species, class and background, sets your abilities and starting gear, and ends with a sheet you can print.
            </p>
            <Link href="/characters/new" className={buttonClasses('primary')}>
              Create character
            </Link>
          </section>
        ) : (
          <ul className="space-y-3">
            {characters.map((c) => (
              <li key={c.id} className="panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                  <Link href={`/characters/${c.id}`} className="row-link min-w-0 flex-1 rounded-md py-1 pl-3">
                    <span className="block break-words font-display text-section">{c.name}</span>
                    <span className="block text-aux text-mist">
                      {libraryLine(c)} - <span className="num">{c.hit_points_max}</span> HP
                    </span>
                  </Link>
                  <LibraryActions id={c.id} name={c.name} campaigns={campaigns} afterDelete="refresh" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
