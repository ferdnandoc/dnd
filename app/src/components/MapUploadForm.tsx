'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export function MapUploadForm({ campaignId, userId }: { campaignId: string; userId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError('Escolha um arquivo de imagem.');
      return;
    }
    if (!name.trim()) {
      setError('Dê um nome ao mapa.');
      return;
    }

    setPending(true);
    const supabase = createClient();

    const path = `${campaignId}/${crypto.randomUUID()}-${file.name}`;
    const { error: uploadError } = await supabase.storage.from('maps').upload(path, file);
    if (uploadError) {
      setPending(false);
      setError(uploadError.message);
      return;
    }

    const { error: insertError } = await supabase
      .from('maps')
      .insert({ campaign_id: campaignId, name: name.trim(), image_path: path, created_by: userId });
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
      <p className="text-sm font-medium text-zinc-300">Adicionar mapa</p>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Nome do mapa"
        className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
      />
      <input
        type="file"
        accept="image/*"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="w-full text-sm text-zinc-400"
      />
      <button
        type="submit"
        disabled={pending || !file}
        className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
      >
        {pending ? 'Enviando...' : 'Enviar mapa'}
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </form>
  );
}
