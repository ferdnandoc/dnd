'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { CompendiumSourceKind, CompendiumSourceRow } from '@/lib/types';

export function AdminSourceEditor({ source, initialContent }: { source: CompendiumSourceRow; initialContent: string }) {
  const router = useRouter();
  const [name, setName] = useState(source.name);
  const [kind, setKind] = useState<CompendiumSourceKind>(source.kind);
  const [content, setContent] = useState(initialContent);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!name.trim()) {
      setError('Dê um nome ao documento.');
      return;
    }

    setPending(true);
    const supabase = createClient();

    const contentBlob = new Blob([content], { type: 'text/markdown' });
    const { error: uploadError } = await supabase.storage
      .from('compendium')
      .upload(source.file_path, contentBlob, { upsert: true });
    if (uploadError) {
      setPending(false);
      setError(uploadError.message);
      return;
    }

    const { error: updateError } = await supabase
      .from('compendium_sources')
      .update({ name: name.trim(), kind })
      .eq('id', source.id);
    setPending(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSaved(true);
    router.refresh();
  };

  const handleDelete = async () => {
    if (!confirm(`Apagar "${source.name}"? Essa ação não pode ser desfeita.`)) return;
    const supabase = createClient();
    await supabase.storage.from('compendium').remove([source.file_path]);
    await supabase.from('compendium_sources').delete().eq('id', source.id);
    router.push('/admin');
  };

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
        />
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as CompendiumSourceKind)}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
        >
          <option value="book">Livro</option>
          <option value="adventure">Aventura</option>
          <option value="other">Outro</option>
        </select>
      </div>

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={28}
        spellCheck={false}
        className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono text-xs"
      />

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
        >
          {pending ? 'Salvando...' : 'Salvar'}
        </button>
        {saved && <span className="text-sm text-emerald-400">Salvo.</span>}
        <button type="button" onClick={handleDelete} className="ml-auto text-sm text-red-400 hover:text-red-300">
          Apagar documento
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </form>
  );
}
