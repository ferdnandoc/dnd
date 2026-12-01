'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { CompendiumPackRow } from '@/lib/compendium';
import {
  EDITIONS,
  EDITION_LABEL,
  HOMEBREW_PACK_ID,
  PACK_LICENSES,
  PACK_VISIBILITIES,
  SRD_PACK_ID,
  type Edition,
  type PackLicense,
  type PackVisibility,
} from '@/lib/compendium/kinds';

const FIELD = 'mt-1 block w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2 text-sm text-zinc-200 disabled:opacity-50';

// Friendlier text for the database checks an admin is most likely to hit.
const CHECK_HINTS: [string, string][] = [
  ['compendium_packs_personal_not_public', 'A personal-copy or other pack cannot be public.'],
  ['compendium_packs_personal_prefix', 'A personal-copy or other pack needs a slug prefix such as phb24_.'],
  ['compendium_packs_in_repo_license', 'Only cc-by-4.0 or own packs can be marked as in the repository.'],
  ['compendium_packs_slug_key', 'A pack with this slug already exists.'],
];

export function saveErrorText(message: string): string {
  const hint = CHECK_HINTS.find(([name]) => message.includes(name));
  return `Could not save. ${hint ? hint[1] : message}`;
}

/** Create a pack (`New pack`) or edit one. The two fixed packs keep their license. */
export function PackForm({ pack, userId }: { pack?: CompendiumPackRow; userId: string }) {
  const router = useRouter();
  const fixed = pack?.id === SRD_PACK_ID || pack?.id === HOMEBREW_PACK_ID;
  const [open, setOpen] = useState(!!pack);
  const [slug, setSlug] = useState(pack?.slug ?? '');
  const [name, setName] = useState(pack?.name ?? '');
  const [edition, setEdition] = useState<Edition>((pack?.edition as Edition) ?? '2024');
  const [license, setLicense] = useState<PackLicense>((pack?.license as PackLicense) ?? 'personal-copy');
  const [visibility, setVisibility] = useState<PackVisibility>((pack?.visibility as PackVisibility) ?? 'private');
  const [prefix, setPrefix] = useState(pack?.slug_prefix ?? '');
  const [attribution, setAttribution] = useState(pack?.attribution ?? '');
  const [notes, setNotes] = useState(pack?.notes ?? '');
  const [inRepo, setInRepo] = useState(pack?.in_repo ?? false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const canBeInRepo = license === 'cc-by-4.0' || license === 'own';

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-md border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800">
        New pack
      </button>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setPending(true);
    const fields = {
      name: name.trim(),
      edition,
      license,
      visibility,
      slug_prefix: prefix.trim(),
      attribution,
      notes,
      in_repo: canBeInRepo && inRepo,
    };
    const supabase = createClient();
    const { error: err } = pack
      ? await supabase.from('compendium_packs').update(fields).eq('id', pack.id)
      : await supabase.from('compendium_packs').insert({ ...fields, slug: slug.trim(), created_by: userId });
    setPending(false);
    if (err) {
      setError(saveErrorText(err.message));
      return;
    }
    setSaved(true);
    if (!pack) {
      setOpen(false);
      setSlug('');
      setName('');
    }
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-md border border-zinc-800 p-3 text-sm" data-testid={pack ? `pack-form-${pack.slug}` : 'pack-form-new'}>
      {!pack && <p className="font-medium text-zinc-300">New pack</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-zinc-400">
          Slug
          <input value={slug} onChange={(e) => setSlug(e.target.value)} disabled={!!pack} required placeholder="phb-2024" className={FIELD} />
        </label>
        <label className="block text-xs text-zinc-400">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} className={FIELD} />
        </label>
        <label className="block text-xs text-zinc-400">
          Edition
          <select value={edition} onChange={(e) => setEdition(e.target.value as Edition)} className={FIELD}>
            {EDITIONS.map((v) => (
              <option key={v} value={v}>
                {EDITION_LABEL[v]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-zinc-400">
          License
          <select value={license} onChange={(e) => setLicense(e.target.value as PackLicense)} disabled={fixed} className={FIELD}>
            {PACK_LICENSES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-zinc-400">
          Visibility
          <select value={visibility} onChange={(e) => setVisibility(e.target.value as PackVisibility)} className={FIELD}>
            {PACK_VISIBILITIES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-zinc-400">
          Slug prefix
          <input value={prefix} onChange={(e) => setPrefix(e.target.value)} disabled={fixed} placeholder="phb24_" maxLength={16} className={FIELD} />
        </label>
      </div>
      <label className="block text-xs text-zinc-400">
        Attribution
        <textarea value={attribution} onChange={(e) => setAttribution(e.target.value)} rows={2} maxLength={1000} className={FIELD} />
      </label>
      <label className="block text-xs text-zinc-400">
        Notes
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} className={FIELD} />
      </label>
      {canBeInRepo && (
        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={inRepo} onChange={(e) => setInRepo(e.target.checked)} disabled={fixed} />
          Content of this pack may be committed to the repository
        </label>
      )}
      {(license === 'personal-copy' || license === 'other') && (
        <p className="text-xs text-amber-300">Private content. It needs a slug prefix, can never be public and must not be committed.</p>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50">
          {pending ? 'Saving...' : pack ? 'Save pack' : 'Create pack'}
        </button>
        {!pack && (
          <button type="button" onClick={() => setOpen(false)} className="text-xs text-zinc-400 hover:text-zinc-200">
            Cancel
          </button>
        )}
        {saved && <span className="text-xs text-emerald-400">Saved.</span>}
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-400" data-testid="pack-error">
          {error}
        </p>
      )}
    </form>
  );
}
