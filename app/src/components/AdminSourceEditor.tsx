'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow } from '@/lib/formMessages';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { inputClasses, selectClasses } from '@/components/ui/styles';
import type { CompendiumSourceKind, CompendiumSourceRow } from '@/lib/types';

export function AdminSourceEditor({ source, initialContent }: { source: CompendiumSourceRow; initialContent: string }) {
  const router = useRouter();
  const [name, setName] = useState(source.name);
  const [kind, setKind] = useState<CompendiumSourceKind>(source.kind);
  const [content, setContent] = useState(initialContent);
  const [pending, setPending] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Any edit makes the "Saved" state stale.
  const edit = <T,>(setter: (v: T) => void) => (v: T) => {
    setSaved(false);
    setter(v);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!name.trim()) {
      setNameError('Give the document a name.');
      return;
    }
    setNameError(null);

    setPending(true);
    const supabase = createClient();

    const contentBlob = new Blob([content], { type: 'text/markdown' });
    const { error: uploadError } = await supabase.storage
      .from('compendium')
      .upload(source.file_path, contentBlob, { upsert: true });
    if (uploadError) {
      setPending(false);
      setError(describeFailureNow(uploadError, 'save the document'));
      return;
    }

    const { error: updateError } = await supabase
      .from('compendium_sources')
      .update({ name: name.trim(), kind })
      .eq('id', source.id);
    setPending(false);

    if (updateError) {
      setError(describeFailureNow(updateError, 'save the document'));
      return;
    }
    setSaved(true);
    router.refresh();
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    const supabase = createClient();
    const { error: removeError } = await supabase.storage.from('compendium').remove([source.file_path]);
    const { error: deleteError } = await supabase.from('compendium_sources').delete().eq('id', source.id);
    if (removeError || deleteError) {
      setDeleting(false);
      setConfirming(false);
      setError(describeFailureNow(deleteError ?? removeError, 'delete the document'));
      return;
    }
    router.push('/admin');
  };

  return (
    <form onSubmit={handleSave} noValidate className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <Field label="Document name" error={nameError}>
          {(props) => (
            <input {...props} value={name} onChange={(e) => edit(setName)(e.target.value)} autoComplete="off" className={inputClasses} />
          )}
        </Field>
        <Field label="Type">
          {(props) => (
            <select
              {...props}
              value={kind}
              onChange={(e) => edit(setKind)(e.target.value as CompendiumSourceKind)}
              className={selectClasses}
            >
              <option value="book">Book</option>
              <option value="adventure">Adventure</option>
              <option value="other">Other</option>
            </select>
          )}
        </Field>
      </div>

      <Field label="Markdown content">
        {(props) => (
          <textarea
            {...props}
            value={content}
            onChange={(e) => edit(setContent)(e.target.value)}
            rows={28}
            spellCheck={false}
            className={`${inputClasses} font-mono text-aux`}
          />
        )}
      </Field>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending} disabled={saved}>
          {pending ? 'Saving...' : saved ? 'Saved' : 'Save changes'}
        </Button>
        {!confirming && (
          <Button variant="secondary" className="ml-auto border-danger/60 text-danger-soft" onClick={() => setConfirming(true)}>
            Delete document
          </Button>
        )}
      </div>
      {confirming && (
        <ConfirmInline
          message={`Delete the document "${source.name}"? The file is removed and this cannot be undone.`}
          confirmLabel="Delete document"
          pendingLabel="Deleting..."
          pending={deleting}
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </form>
  );
}
