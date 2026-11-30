'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { TokenKind } from '@/lib/types';
import { CREATURE_SIZES, CREATURE_SIZE_LABEL, tokenCellsForSize, type CreatureSize } from '@/lib/compendium';

export type CompendiumMonsterOption = { slug: string; name: string; size: string };

export function TokenCreateForm({
  mapId,
  campaignId,
  userId,
  players,
  monsterOptions = [],
  characterOptions = [],
}: {
  mapId: string;
  campaignId: string;
  userId: string;
  players: { user_id: string; display_name: string }[];
  monsterOptions?: CompendiumMonsterOption[];
  characterOptions?: { id: string; name: string; owner_user_id: string }[];
}) {
  const router = useRouter();
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<TokenKind>('monster');
  const [color, setColor] = useState('#3b82f6');
  const [ownerId, setOwnerId] = useState('');
  const [creatureSize, setCreatureSize] = useState<CreatureSize>('medium');
  const [monsterSlug, setMonsterSlug] = useState('');
  const [characterId, setCharacterId] = useState('');
  const [visibleToPlayers, setVisibleToPlayers] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sizeCells = useMemo(() => tokenCellsForSize(creatureSize), [creatureSize]);

  const applyMonster = (slug: string) => {
    setMonsterSlug(slug);
    const monster = monsterOptions.find((m) => m.slug === slug);
    if (!monster) return;
    if (!label.trim()) setLabel(monster.name);
    if (CREATURE_SIZES.includes(monster.size as CreatureSize)) setCreatureSize(monster.size as CreatureSize);
  };

  const applyCharacter = (id: string) => {
    setCharacterId(id);
    const character = characterOptions.find((c) => c.id === id);
    if (!character) return;
    setOwnerId(character.owner_user_id);
    if (!label.trim()) setLabel(character.name);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!label.trim()) {
      setError('Give the token a name.');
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
      creature_size: creatureSize, // server trigger derives size_cells from this (D&D size rules)
      created_by: userId,
      monster_slug: (kind === 'monster' || kind === 'npc') && monsterSlug ? monsterSlug : null,
      character_id: kind === 'player' && characterId ? characterId : null,
    });
    setPending(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }
    setLabel('');
    setFile(null);
    setMonsterSlug('');
    setCharacterId('');
    setCreatureSize('medium');
    setVisibleToPlayers(true);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2 rounded-md border border-zinc-800 p-4 text-sm">
      <p className="font-medium text-zinc-300">New token</p>
      <div className="flex gap-2">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as TokenKind)}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2"
        >
          <option value="player">Player</option>
          <option value="monster">Monster</option>
          <option value="npc">NPC</option>
          <option value="custom">Other</option>
        </select>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Token name"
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
          <option value="">No owner (controlled only by the DM)</option>
          {players.map((p) => (
            <option key={p.user_id} value={p.user_id}>
              {p.display_name}
            </option>
          ))}
        </select>
      )}

      {kind === 'player' && (
        <select
          value={characterId}
          onChange={(e) => applyCharacter(e.target.value)}
          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
        >
          <option value="">No character</option>
          {characterOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}

      {(kind === 'monster' || kind === 'npc') && monsterOptions.length > 0 && (
        <select
          value={monsterSlug}
          onChange={(e) => applyMonster(e.target.value)}
          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
        >
          <option value="">Link to a compendium monster (optional, fills in name/size)</option>
          {monsterOptions.map((m) => (
            <option key={m.slug} value={m.slug}>
              {m.name} ({CREATURE_SIZE_LABEL[m.size as CreatureSize] ?? m.size})
            </option>
          ))}
        </select>
      )}

      <div className="flex items-center gap-2">
        <label className="text-zinc-400">Creature size</label>
        <select
          value={creatureSize}
          onChange={(e) => setCreatureSize(e.target.value as CreatureSize)}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2"
        >
          {CREATURE_SIZES.map((size) => (
            <option key={size} value={size}>
              {CREATURE_SIZE_LABEL[size]}
            </option>
          ))}
        </select>
        <span className="text-xs text-zinc-400">
          {sizeCells < 1 ? `${sizeCells}× the cell` : `${sizeCells}×${sizeCells} cells`} on the grid
        </span>
      </div>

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
        Visible to players (uncheck to put it in the hidden layer, only the DM sees it)
      </label>

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-indigo-600 px-4 py-2 font-medium hover:bg-indigo-500 disabled:opacity-50"
      >
        {pending ? 'Adding...' : 'Add to map'}
      </button>
      {error && <p className="text-red-400">{error}</p>}
    </form>
  );
}
