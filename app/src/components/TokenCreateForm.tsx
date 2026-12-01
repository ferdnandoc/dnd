'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { TokenKind } from '@/lib/types';
import { CREATURE_SIZES, CREATURE_SIZE_LABEL, tokenCellsForSize, type CreatureSize } from '@/lib/compendium';
import { TOKEN_ERRORS } from '@/lib/tokenActions';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { inputClasses } from '@/components/ui/styles';

export type CompendiumMonsterOption = { slug: string; name: string; size: string };

/** Everything about a new token except where it goes; the map page places it. */
export type NewTokenDraft = {
  kind: TokenKind;
  label: string;
  color: string;
  image_path: string | null;
  owner_user_id: string | null;
  visible_to_players: boolean;
  creature_size: CreatureSize;
  monster_slug: string | null;
  character_id: string | null;
};

export function TokenCreateForm({
  campaignId,
  isAdmin,
  players,
  monsterOptions = [],
  characterOptions = [],
  onSubmit,
}: {
  campaignId: string;
  isAdmin: boolean;
  players: { user_id: string; display_name: string }[];
  monsterOptions?: CompendiumMonsterOption[];
  characterOptions?: { id: string; name: string; owner_user_id: string }[];
  /** Called with the validated draft (image already uploaded); the map then asks where to place it. */
  onSubmit: (draft: NewTokenDraft) => void;
}) {
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<TokenKind>('monster');
  const [color, setColor] = useState('#3b82f6');
  const [ownerId, setOwnerId] = useState('');
  const [creatureSize, setCreatureSize] = useState<CreatureSize>('medium');
  const [monsterSlug, setMonsterSlug] = useState('');
  const [characterId, setCharacterId] = useState('');
  const [visibleToPlayers, setVisibleToPlayers] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sizeCells = useMemo(() => tokenCellsForSize(creatureSize), [creatureSize]);
  const isMonsterKind = kind === 'monster' || kind === 'npc';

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
    let imagePath: string | null = null;
    if (file) {
      const supabase = createClient();
      const path = `${campaignId}/${crypto.randomUUID()}-${file.name}`;
      const { error: uploadError } = await supabase.storage.from('tokens').upload(path, file);
      if (uploadError) {
        setPending(false);
        setError(TOKEN_ERRORS.upload);
        return;
      }
      imagePath = path;
    }
    setPending(false);

    onSubmit({
      kind,
      label: label.trim(),
      color,
      image_path: imagePath,
      owner_user_id: kind === 'player' && ownerId ? ownerId : null,
      visible_to_players: visibleToPlayers,
      creature_size: creatureSize, // the server derives size_cells from this (D&D size rules)
      monster_slug: isMonsterKind && monsterSlug ? monsterSlug : null,
      character_id: kind === 'player' && characterId ? characterId : null,
    });
    setLabel('');
    setFile(null);
    setFileKey((k) => k + 1);
    setMonsterSlug('');
    setCharacterId('');
    setCreatureSize('medium');
    setVisibleToPlayers(true);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4 rounded-md border border-line bg-slate p-4">
      <h3 className="text-section">New token</h3>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <Field label="Type">
          {(p) => (
            <select {...p} value={kind} onChange={(e) => setKind(e.target.value as TokenKind)} className={inputClasses}>
              <option value="player">Player</option>
              <option value="monster">Monster</option>
              <option value="npc">NPC</option>
              <option value="custom">Other</option>
            </select>
          )}
        </Field>
        <Field label="Color">
          {(p) => (
            <input
              {...p}
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-[2.625rem] w-14 rounded-md border border-line-strong bg-ink p-1"
            />
          )}
        </Field>
      </div>

      <Field label="Name" error={error}>
        {(p) => (
          <input
            {...p}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={60}
            autoComplete="off"
            className={inputClasses}
          />
        )}
      </Field>

      {kind === 'player' && (
        <>
          <Field label="Character" hint="Optional. Fills in the name and the owner.">
            {(p) => (
              <select {...p} value={characterId} onChange={(e) => applyCharacter(e.target.value)} className={inputClasses}>
                <option value="">No character</option>
                {characterOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Owner" hint="The owner can move this token. With no owner only you can.">
            {(p) => (
              <select {...p} value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={inputClasses}>
                <option value="">No owner</option>
                {players.map((pl) => (
                  <option key={pl.user_id} value={pl.user_id}>
                    {pl.display_name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </>
      )}

      {isMonsterKind &&
        (monsterOptions.length > 0 ? (
          <Field label="Compendium monster" hint="Optional. Fills in the name and the size.">
            {(p) => (
              <select {...p} value={monsterSlug} onChange={(e) => applyMonster(e.target.value)} className={inputClasses}>
                <option value="">None</option>
                {monsterOptions.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name} ({CREATURE_SIZE_LABEL[m.size as CreatureSize] ?? m.size})
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : (
          <p className="text-aux text-mist">
            No monsters in the compendium yet.{' '}
            {isAdmin && (
              <Link href="/admin/compendium" className="font-semibold text-teal underline underline-offset-2 hover:text-teal-hover">
                Import some
              </Link>
            )}
          </p>
        ))}

      <Field label="Size" hint={`${sizeCells < 1 ? `${sizeCells}x the cell` : `${sizeCells}x${sizeCells} cells`} on the grid.`}>
        {(p) => (
          <select {...p} value={creatureSize} onChange={(e) => setCreatureSize(e.target.value as CreatureSize)} className={inputClasses}>
            {CREATURE_SIZES.map((size) => (
              <option key={size} value={size}>
                {CREATURE_SIZE_LABEL[size]}
              </option>
            ))}
          </select>
        )}
      </Field>

      <Field label="Image" hint="Optional. Without one the token shows its initials.">
        {(p) => (
          <input
            {...p}
            key={fileKey}
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full min-w-0 text-aux text-mist"
          />
        )}
      </Field>

      <div>
        <label className="flex items-center gap-2 text-body">
          <input
            type="checkbox"
            checked={visibleToPlayers}
            onChange={(e) => setVisibleToPlayers(e.target.checked)}
            aria-describedby="token-visible-help"
            className="h-5 w-5 accent-teal"
          />
          Visible to players
        </label>
        <p id="token-visible-help" className="mt-1 text-aux text-ember">
          Unchecked tokens are only visible to you (GM layer)
        </p>
      </div>

      <div>
        <Button type="submit" loading={pending}>
          {pending ? 'Uploading...' : 'Add to map'}
        </Button>
        <p className="mt-2 text-aux text-mist">Then click a cell on the map to place it.</p>
      </div>
    </form>
  );
}
