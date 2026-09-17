'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  COMPENDIUM_LABEL,
  CREATURE_SIZE_LABEL,
  type CompendiumEntityKind,
  type CompendiumItemRow,
  type CompendiumMonsterRow,
  type CompendiumSpellRow,
  type CreatureSize,
} from '@/lib/compendium';

const ENTITIES: CompendiumEntityKind[] = ['monster', 'spell', 'item'];
const PAGE_SIZE = 40;

type TraitLike = { name?: string; desc?: string };

function asTraitList(value: unknown): TraitLike[] {
  return Array.isArray(value) ? (value as TraitLike[]) : [];
}

function MonsterCard({ monster }: { monster: CompendiumMonsterRow }) {
  const [open, setOpen] = useState(false);
  const sections: [string, unknown][] = [
    ['Traits', monster.traits],
    ['Actions', monster.actions],
    ['Bonus Actions', monster.bonus_actions],
    ['Reactions', monster.reactions],
    ['Legendary Actions', monster.legendary_actions],
  ];

  return (
    <li className="rounded-md border border-zinc-800 p-3">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
        <span className="font-medium text-zinc-200">{monster.name}</span>
        <span className="text-xs text-zinc-500">
          {CREATURE_SIZE_LABEL[monster.size as CreatureSize] ?? monster.size} · {monster.creature_type ?? '—'} · CR{' '}
          {monster.challenge_rating ?? '?'}
        </span>
      </button>
      {open && (
        <div className="mt-2 space-y-2 text-sm text-zinc-400">
          <p>
            AC {monster.armor_class ?? '—'} · HP {monster.hit_points ?? '—'} ({monster.hit_dice ?? '—'}) · Speed{' '}
            {Object.entries((monster.speed as Record<string, number>) ?? {})
              .map(([k, v]) => `${k} ${v}ft`)
              .join(', ') || '—'}
          </p>
          <p>
            STR {monster.str_score ?? '-'} DEX {monster.dex_score ?? '-'} CON {monster.con_score ?? '-'} INT{' '}
            {monster.int_score ?? '-'} WIS {monster.wis_score ?? '-'} CHA {monster.cha_score ?? '-'}
          </p>
          {monster.languages && <p>Languages: {monster.languages}</p>}
          {monster.description && <p className="italic">{monster.description}</p>}
          {sections.map(([label, value]) => {
            const list = asTraitList(value);
            if (list.length === 0) return null;
            return (
              <div key={label}>
                <p className="font-medium text-zinc-300">{label}</p>
                <ul className="ml-3 list-disc space-y-1">
                  {list.map((t, i) => (
                    <li key={i}>
                      {t.name && <span className="font-medium text-zinc-300">{t.name}. </span>}
                      {t.desc}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </li>
  );
}

function SpellCard({ spell }: { spell: CompendiumSpellRow }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-md border border-zinc-800 p-3">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
        <span className="font-medium text-zinc-200">{spell.name}</span>
        <span className="text-xs text-zinc-500">
          {spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`} · {spell.school ?? '—'}
        </span>
      </button>
      {open && (
        <div className="mt-2 space-y-1 text-sm text-zinc-400">
          <p>
            Casting time: {spell.casting_time ?? '—'} · Range: {spell.range_text ?? '—'} · Duration:{' '}
            {spell.duration ?? '—'}
            {spell.concentration ? ' (concentration)' : ''}
            {spell.ritual ? ' (ritual)' : ''}
          </p>
          <p>
            Components: {[spell.verbal && 'V', spell.somatic && 'S', spell.material && 'M'].filter(Boolean).join(', ') || '—'}
            {spell.material_note ? ` (${spell.material_note})` : ''}
          </p>
          {spell.classes?.length > 0 && <p>Classes: {spell.classes.join(', ')}</p>}
          {spell.description && <p>{spell.description}</p>}
          {spell.higher_levels && <p className="italic">At higher levels: {spell.higher_levels}</p>}
        </div>
      )}
    </li>
  );
}

function ItemCard({ item }: { item: CompendiumItemRow }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-md border border-zinc-800 p-3">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
        <span className="font-medium text-zinc-200">{item.name}</span>
        <span className="text-xs text-zinc-500">
          {item.category ?? '—'}
          {item.rarity ? ` · ${item.rarity}` : ''}
        </span>
      </button>
      {open && (
        <div className="mt-2 space-y-1 text-sm text-zinc-400">
          <p>
            {item.cost_gp != null ? `${item.cost_gp} gp` : 'cost —'} · {item.weight_lb != null ? `${item.weight_lb} lb` : 'weight —'}
            {item.requires_attunement ? ' · requires attunement' : ''}
          </p>
          {item.description && <p>{item.description}</p>}
          {item.weapon_detail != null && (
            <p className="text-zinc-500">Weapon: {JSON.stringify(item.weapon_detail)}</p>
          )}
          {item.armor_detail != null && <p className="text-zinc-500">Armor: {JSON.stringify(item.armor_detail)}</p>}
        </div>
      )}
    </li>
  );
}

export function CompendiumBrowser() {
  const supabase = useMemo(() => createClient(), []);
  const [entity, setEntity] = useState<CompendiumEntityKind>('monster');
  const [query, setQuery] = useState('');
  const [monsters, setMonsters] = useState<CompendiumMonsterRow[]>([]);
  const [spells, setSpells] = useState<CompendiumSpellRow[]>([]);
  const [items, setItems] = useState<CompendiumItemRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timeout = setTimeout(async () => {
      setLoading(true);
      const filter = query.trim();
      if (entity === 'monster') {
        let q = supabase.from('compendium_monsters').select('*').order('name').limit(PAGE_SIZE);
        if (filter) q = q.ilike('name', `%${filter}%`);
        const { data } = await q;
        if (!cancelled) setMonsters((data ?? []) as unknown as CompendiumMonsterRow[]);
      } else if (entity === 'spell') {
        let q = supabase.from('compendium_spells').select('*').order('level').order('name').limit(PAGE_SIZE);
        if (filter) q = q.ilike('name', `%${filter}%`);
        const { data } = await q;
        if (!cancelled) setSpells((data ?? []) as unknown as CompendiumSpellRow[]);
      } else {
        let q = supabase.from('compendium_items').select('*').order('name').limit(PAGE_SIZE);
        if (filter) q = q.ilike('name', `%${filter}%`);
        const { data } = await q;
        if (!cancelled) setItems((data ?? []) as unknown as CompendiumItemRow[]);
      }
      if (!cancelled) setLoading(false);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [entity, query, supabase]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {ENTITIES.map((e) => (
          <button
            key={e}
            onClick={() => setEntity(e)}
            className={`rounded px-3 py-1.5 text-sm ${entity === e ? 'bg-indigo-600' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            {COMPENDIUM_LABEL[e]}
          </button>
        ))}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${COMPENDIUM_LABEL[entity].toLowerCase()}...`}
          className="ml-auto min-w-[12rem] rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm"
        />
      </div>

      {loading && <p className="text-xs text-zinc-500">Loading...</p>}

      {entity === 'monster' && (
        <ul className="space-y-2">
          {monsters.map((m) => (
            <MonsterCard key={m.id} monster={m} />
          ))}
          {!loading && monsters.length === 0 && <p className="text-sm text-zinc-500">Nothing found.</p>}
        </ul>
      )}
      {entity === 'spell' && (
        <ul className="space-y-2">
          {spells.map((s) => (
            <SpellCard key={s.id} spell={s} />
          ))}
          {!loading && spells.length === 0 && <p className="text-sm text-zinc-500">Nothing found.</p>}
        </ul>
      )}
      {entity === 'item' && (
        <ul className="space-y-2">
          {items.map((i) => (
            <ItemCard key={i.id} item={i} />
          ))}
          {!loading && items.length === 0 && <p className="text-sm text-zinc-500">Nothing found.</p>}
        </ul>
      )}
      <p className="text-xs text-zinc-600">Showing up to {PAGE_SIZE} results - refine your search to find more.</p>
    </div>
  );
}
