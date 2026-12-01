'use client';

import { useMemo } from 'react';
import type { CompendiumMonsterRow } from '@/lib/compendium';
import { ABILITIES, type AbilityKey } from '@/lib/dnd';
import { parseMonsterActions } from '@/lib/monsterActions';
import { abilityLine, savesText, sensesText, skillsText, speedText } from '@/lib/monsterStatblock';
import { useSheetRoller } from '@/lib/useSheetRoller';
import type { RollMode } from '@/lib/sheetRolls';
import { ActionRow } from './ActionRow';

const MODES: { mode: RollMode; label: string }[] = [
  { mode: 'normal', label: 'Normal' },
  { mode: 'advantage', label: 'Advantage' },
  { mode: 'disadvantage', label: 'Disadvantage' },
];

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <p>
      <span className="font-semibold text-zinc-200">{label}</span> {value}
    </p>
  );
}

function list(items: string[] | null | undefined): string {
  return (items ?? []).join(', ');
}

export function MonsterStatblock({
  monster,
  tokenLabel,
  campaignId,
  onClose,
}: {
  monster: CompendiumMonsterRow;
  tokenLabel: string;
  campaignId: string;
  onClose: () => void;
}) {
  const roller = useSheetRoller(campaignId, tokenLabel, { initialSecret: true });
  const traits = useMemo(() => parseMonsterActions(monster.traits), [monster.traits]);
  const sections = useMemo(
    () => [
      { title: 'Actions', items: parseMonsterActions(monster.actions) },
      { title: 'Bonus Actions', items: parseMonsterActions(monster.bonus_actions) },
      { title: 'Reactions', items: parseMonsterActions(monster.reactions) },
      { title: 'Legendary Actions', items: parseMonsterActions(monster.legendary_actions) },
    ],
    [monster.actions, monster.bonus_actions, monster.reactions, monster.legendary_actions],
  );
  const type = [monster.creature_type, monster.creature_subtype && `(${monster.creature_subtype})`].filter(Boolean).join(' ');
  const hp = monster.hit_points === null ? '' : `${monster.hit_points}${monster.hit_dice ? ` (${monster.hit_dice})` : ''}`;
  const scores: Record<AbilityKey, number | null> = {
    str: monster.str_score, dex: monster.dex_score, con: monster.con_score,
    int: monster.int_score, wis: monster.wis_score, cha: monster.cha_score,
  };

  return (
    <section className="space-y-3 rounded border border-zinc-800 bg-zinc-900 p-3 text-sm" aria-label={`Statblock ${monster.name}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{monster.name}</h3>
          <p className="text-xs capitalize text-zinc-400">{[monster.size, type, monster.alignment].filter(Boolean).join(', ')}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-10 shrink-0 rounded bg-zinc-800 px-3 text-xs hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          Close
        </button>
      </div>

      <div className="space-y-0.5 text-zinc-300">
        <Line label="AC" value={monster.armor_class === null ? '' : `${monster.armor_class}${monster.armor_detail ? ` (${monster.armor_detail})` : ''}`} />
        <Line label="HP" value={hp} />
        <Line label="Speed" value={speedText(monster.speed)} />
      </div>
      <dl className="grid grid-cols-3 gap-1 text-center text-xs">
        {ABILITIES.map((a) => (
          <div key={a.key} className="rounded bg-zinc-800 py-1">
            <dt className="font-semibold text-zinc-200">{a.label.slice(0, 3).toUpperCase()}</dt>
            <dd className="tabular-nums text-zinc-300">{abilityLine(scores[a.key])}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-0.5 text-zinc-300">
        <Line label="Saving Throws" value={savesText(monster.saving_throws)} />
        <Line label="Skills" value={skillsText(monster.skills)} />
        <Line label="Vulnerabilities" value={list(monster.damage_vulnerabilities)} />
        <Line label="Resistances" value={list(monster.damage_resistances)} />
        <Line label="Immunities" value={list(monster.damage_immunities)} />
        <Line label="Condition Immunities" value={list(monster.condition_immunities)} />
        <Line label="Senses" value={sensesText(monster.senses)} />
        <Line label="Languages" value={monster.languages} />
        <Line label="CR" value={monster.challenge_rating ? `${monster.challenge_rating}${monster.xp !== null ? ` (${monster.xp} XP)` : ''}` : ''} />
      </div>

      <div className="space-y-2 rounded-md border border-zinc-800 p-2" aria-label="Roll settings">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Roll mode">
          {MODES.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              aria-pressed={roller.mode === mode}
              onClick={() => roller.setMode(mode)}
              className={`min-h-10 rounded px-2 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                roller.mode === mode ? 'bg-zinc-100 text-zinc-900' : 'bg-zinc-800 hover:bg-zinc-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex min-h-10 items-center gap-2">
          <input type="checkbox" className="size-5" checked={!roller.secret} onChange={(e) => roller.setSecret(!e.target.checked)} />
          <span>Roll in the open</span>
        </label>
        <p className="text-xs text-zinc-400">{roller.secret ? 'Only you see these rolls.' : 'Everyone at the table sees these rolls.'}</p>
      </div>

      {traits.length > 0 && (
        <div className="space-y-1">
          <h4 className="font-semibold text-zinc-200">Traits</h4>
          <ul className="space-y-1">
            {traits.map((t, i) => (
              <li key={i} className="text-zinc-300">
                <strong className="font-semibold text-zinc-100">{t.name}.</strong> {t.desc}
              </li>
            ))}
          </ul>
        </div>
      )}
      {sections.map(
        (s) =>
          s.items.length > 0 && (
            <div key={s.title} className="space-y-1">
              <h4 className="font-semibold text-zinc-200">{s.title}</h4>
              <ul className="space-y-1.5">
                {s.items.map((a, i) => (
                  <ActionRow key={i} action={a} index={i} slug={`${monster.slug}.${s.title.toLowerCase().replace(/\s+/g, '_')}`} roller={roller} />
                ))}
              </ul>
            </div>
          ),
      )}
    </section>
  );
}
