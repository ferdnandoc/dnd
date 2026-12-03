'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { checkBoxClasses, checkRowClasses, inputClasses, selectClasses } from '@/components/ui/styles';
import { describeFailureNow } from '@/lib/formMessages';
import type { CompendiumPackRow } from '@/lib/compendium';
import {
  EDITIONS,
  EDITION_LABEL,
  HOMEBREW_PACK_ID,
  PACK_LICENSES,
  PACK_VISIBILITIES,
  SRD_PACK_ID,
  VISIBILITY_LABEL,
  type Edition,
  type PackLicense,
  type PackVisibility,
} from '@/lib/compendium/kinds';


// Friendlier text for the database checks an admin is most likely to hit.
const CHECK_HINTS: [string, string][] = [
  ['compendium_packs_personal_not_public', 'A personal-copy or other pack cannot be public.'],
  ['compendium_packs_personal_prefix', 'A personal-copy or other pack needs a slug prefix such as phb24_.'],
  ['compendium_packs_in_repo_license', 'Only cc-by-4.0 or own packs can be marked as in the repository.'],
  ['compendium_packs_slug_key', 'A pack with this slug already exists.'],
];

export function saveErrorText(message: string): string {
  const hint = CHECK_HINTS.find(([name]) => message.includes(name));
  return hint ? `Could not save the pack. ${hint[1]}` : describeFailureNow({ message }, 'save the pack');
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

  // Any edit makes the "Saved" state stale.
  useEffect(() => setSaved(false), [name, edition, license, visibility, prefix, attribution, notes, inRepo]);

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        New pack
      </Button>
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
    <form onSubmit={handleSubmit} className="space-y-3 panel p-3 text-aux" data-testid={pack ? `pack-form-${pack.slug}` : 'pack-form-new'}>
      {!pack && <h3 className="text-section">New pack</h3>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Slug" hint={pack ? 'The slug cannot change.' : 'Lowercase, used in links and imports.'}>
          {(p) => <input {...p} value={slug} onChange={(e) => setSlug(e.target.value)} disabled={!!pack} required placeholder="phb-2024" className={inputClasses} />}
        </Field>
        <Field label="Name">
          {(p) => <input {...p} value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} className={inputClasses} />}
        </Field>
        <Field label="Edition">
          {(p) => (
            <select {...p} value={edition} onChange={(e) => setEdition(e.target.value as Edition)} className={selectClasses}>
              {EDITIONS.map((v) => (
                <option key={v} value={v}>
                  {EDITION_LABEL[v]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="License">
          {(p) => (
            <select {...p} value={license} onChange={(e) => setLicense(e.target.value as PackLicense)} disabled={fixed} className={selectClasses}>
              {PACK_LICENSES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Visibility">
          {(p) => (
            <select {...p} value={visibility} onChange={(e) => setVisibility(e.target.value as PackVisibility)} className={selectClasses}>
              {PACK_VISIBILITIES.map((v) => (
                <option key={v} value={v}>
                  {VISIBILITY_LABEL[v]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Slug prefix">
          {(p) => <input {...p} value={prefix} onChange={(e) => setPrefix(e.target.value)} disabled={fixed} placeholder="phb24_" maxLength={16} className={inputClasses} />}
        </Field>
      </div>
      <Field label="Attribution">
        {(p) => <textarea {...p} value={attribution} onChange={(e) => setAttribution(e.target.value)} rows={2} maxLength={1000} className={inputClasses} />}
      </Field>
      <Field label="Notes">
        {(p) => <textarea {...p} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} className={inputClasses} />}
      </Field>
      {canBeInRepo && (
        <label className={checkRowClasses}>
          <input type="checkbox" className={checkBoxClasses} checked={inRepo} onChange={(e) => setInRepo(e.target.checked)} disabled={fixed} />
          Content of this pack may be committed to the repository
        </label>
      )}
      {(license === 'personal-copy' || license === 'other') && (
        <Notice>Private content. It needs a slug prefix, can never be public and must not be committed.</Notice>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending} disabled={!pending && !!pack && saved}>
          {pending ? 'Saving...' : pack ? (saved ? 'Saved' : 'Save pack') : 'Create pack'}
        </Button>
        {!pack && (
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        )}
      </div>
      {error && (
        <Notice tone="error" data-testid="pack-error">
          {error}
        </Notice>
      )}
    </form>
  );
}
