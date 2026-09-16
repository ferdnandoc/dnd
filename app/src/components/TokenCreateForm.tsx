'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { TokenKind } from '@/lib/types';

export function TokenCreateForm({
  mapId,
  campaignId,
  userId,
  players,
}: {
  mapId: string;
  campaignId: string;
  userId: string;
  players: { user_id: string; display_name: string }[];
}) {
  const router = useRouter();
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<TokenKind>('monster');
  const [color, setColor] = useState('#3b82f6');
  const [ownerId, setOwnerId] = useState('');
  const [visibleToPlayers, setVisibleToPlayers] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!label.trim()) {
      setError('Dê um nome ao token.');
      return;
    }

    setPending(true);
    const supabase = createClient();

    let imagePath: string | null = null;
    if (file) {
      const path = `${campaignId}/${crypto.randomUUID()}-${file.name}`;
      const { error: uploadError } = await supabase.storage.from('tokens').upload(path, file);
      if (uploadError) {
        setPending(false);
        setError(uploadError.message);
        return;
      }
      imagePath = path;
    }

    const { error: insertError } = await supabase.from('tokens').insert({
      map_id: mapId,
      campaign_id: campaignId,
      kind,
      label: label.trim(),
      color,
      image_path: imagePath,
      owner_user_id: kind === 'player' && ownerId ? ownerId : null,
      visible_to_players: visibleToPlayers,
      created_by: userId,
    });
    setPending(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }
    setLabel('');
    setFile(null);
    setVisibleToPlayers(true);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2 rounded-md border border-zinc-800 p-4 text-sm">
      <p className="font-medium text-zinc-300">Novo token</p>
      <div className="flex gap-2">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as TokenKind)}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2"
        >
          <option value="player">Jogador</option>
          <option value="monster">Monstro</option>
          <option value="npc">NPC</option>
          <option value="custom">Outro</option>
        </select>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Nome do token"
          className="flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
        />
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="h-10 w-10 rounded border border-zinc-700 bg-zinc-900"
        />
      </div>

      {kind === 'player' && (
        <select
          value={ownerId}
          onChange={(e) => setOwnerId(e.target.value)}
          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
        >
          <option value="">Sem dono (controlado só pelo Mestre)</option>
          {players.map((p) => (
            <option key={p.user_id} value={p.user_id}>
              {p.display_name}
            </option>
          ))}
        </select>
      )}

      <input
        type="file"
        accept="image/*"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="w-full text-zinc-400"
      />

      <label className="flex items-center gap-2 text-zinc-400">
        <input
          type="checkbox"
          checked={visibleToPlayers}
          onChange={(e) => setVisibleToPlayers(e.target.checked)}
        />
        Visível para os jogadores (desmarque para colocar na camada oculta, só o Mestre vê)
      </label>

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-indigo-600 px-4 py-2 font-medium hover:bg-indigo-500 disabled:opacity-50"
      >
        {pending ? 'Adicionando...' : 'Adicionar ao mapa'}
      </button>
      {error && <p className="text-red-400">{error}</p>}
    </form>
  );
}
