'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { CompendiumSourceKind } from '@/lib/types';

export function AdminUploadForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CompendiumSourceKind>('book');
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError('Escolha um arquivo .md.');
      return;
    }
    if (!name.trim()) {
      setError('Dê um nome ao documento.');
      return;
    }

    setPending(true);
    const supabase = createClient();

    const path = `${crypto.randomUUID()}-${file.name}`;
    const { error: uploadError } = await supabase.storage.from('compendium').upload(path, file);
    if (uploadError) {
      setPending(false);
      setError(uploadError.message);
      return;
    }

    const { error: insertError } = await supabase
      .from('compendium_sources')
      .insert({ name: name.trim(), kind, file_path: path, uploaded_by: userId });
    setPending(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }
    setName('');
    setFile(null);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2 rounded-md border border-zinc-800 p-4">
      <p className="text-sm font-medium text-zinc-300">Subir documento</p>
      <div className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome (ex: Livro do Jogador 2024)"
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
      <input
        type="file"
        accept=".md,text/markdown"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="w-full text-sm text-zinc-400"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
      >
        {pending ? 'Enviando...' : 'Enviar'}
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </form>
  );
}
