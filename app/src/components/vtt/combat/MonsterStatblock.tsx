'use client';

import { Fragment, useMemo } from 'react';
import type { CompendiumMonsterRow } from '@/lib/compendium';
import { ABILITIES, type AbilityKey } from '@/lib/dnd';
import { cleanActionText } from '@/lib/monsterActionText';
import { parseMonsterActions } from '@/lib/monsterActions';
import { applyMonsterOverrides } from '@/lib/automationOverrides';
import { abilityLine, savesText, sensesText, skillsText, speedText } from '@/lib/monsterStatblock';
import { useSheetRoller } from '@/lib/useSheetRoller';
import type { RollMode } from '@/lib/sheetRolls';
import { isMultiattackName } from '@/lib/multiattack';
import { ActionRow } from './ActionRow';
import type { MonsterHealContext } from './HealCards';
import { MultiattackControl } from './MultiattackControl';
import { ModePicker, TargetPicker, type Targeting } from './AttackTargeting';

const MODES: { mode: RollMode; label: string }[] = [
  { mode: 'normal', label: 'Normal' },
  { mode: 'advantage', label: 'Advantage' },
  { mode: 'disadvantage', label: 'Disadvantage' },
];

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <p>
      <span className="font-semibold text-bone">{label}</span> {value}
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
  embedded = false,
  targeting,
  heal,
}: {
  monster: CompendiumMonsterRow;
  tokenLabel: string;
  campaignId: string;
  onClose: () => void;
  /** Inside the combatant panel: no frame of its own and no Close button (the panel hides it). */
  embedded?: boolean;
  /** In combat: lets an attack aim at another combatant. */
  targeting?: Targeting;
  /** In combat: lets healing and temporary hit points actions be applied. */
  heal?: MonsterHealContext;
}) {
  const roller = useSheetRoller(campaignId, tokenLabel, { initialSecret: true });
  const traits = useMemo(() => parseMonsterActions(monster.traits), [monster.traits]);
  const sections = useMemo(
    () => [
      { title: 'Actions', items: applyMonsterOverrides(monster.slug, parseMonsterActions(monster.actions)) },
      { title: 'Bonus Actions', items: applyMonsterOverrides(monster.slug, parseMonsterActions(monster.bonus_actions)) },
      { title: 'Reactions', items: applyMonsterOverrides(monster.slug, parseMonsterActions(monster.reactions)) },
      { title: 'Legendary Actions', items: applyMonsterOverrides(monster.slug, parseMonsterActions(monster.legendary_actions)) },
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
    <section
      className={`space-y-3 text-aux ${embedded ? 'lg:max-h-[28rem] lg:overflow-y-auto lg:pr-1' : 'panel p-3'}`}
      aria-label={`Statblock ${monster.name}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="font-display text-body font-semibold">{monster.name}</h4>
          <p className="capitalize text-mist">{[monster.size, type, monster.alignment].filter(Boolean).join(', ')}</p>
        </div>
        {!embedded && (
          <button type="button" onClick={onClose} className="min-h-11 shrink-0 rounded-md border border-line-strong px-3 hover:bg-slate-hover">
            Close
          </button>
        )}
      </div>

      <div className="space-y-0.5 text-bone">
        <Line label="AC" value={monster.armor_class === null ? '' : `${monster.armor_class}${monster.armor_detail ? ` (${monster.armor_detail})` : ''}`} />
        <Line label="HP" value={hp} />
        <Line label="Speed" value={speedText(monster.speed)} />
      </div>
      <dl className="grid grid-cols-3 gap-1 text-center">
        {ABILITIES.map((a) => (
          <div key={a.key} className="rounded-md border border-line bg-ink py-1">
            <dt className="font-semibold text-bone">{a.label.slice(0, 3).toUpperCase()}</dt>
            <dd className="num text-bone">{abilityLine(scores[a.key])}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-0.5 text-bone">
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

      <div className="space-y-2 rounded-md border border-line p-2" aria-label="Roll settings">
        {targeting && <TargetPicker targeting={targeting} id={`target-${monster.slug}`} allowNone />}
        {targeting?.target && <ModePicker targeting={targeting} />}
        <div className={`flex flex-wrap gap-1 ${targeting?.target ? 'hidden' : ''}`} role="group" aria-label="Roll mode">
          {MODES.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              aria-pressed={roller.mode === mode}
              onClick={() => roller.setMode(mode)}
              className={`min-h-11 rounded-md border px-3 ${
                roller.mode === mode ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-5" checked={!roller.secret} onChange={(e) => roller.setSecret(!e.target.checked)} />
          <span>Roll in the open</span>
        </label>
        {targeting?.error && (
          <p role="alert" className="text-danger-soft">
            {targeting.error}
          </p>
        )}
        <p className={roller.secret ? 'text-ember' : 'text-mist'}>
          {roller.secret ? 'GM rolls: only you see these.' : 'Everyone at the table sees these rolls.'}
        </p>
      </div>

      {traits.length > 0 && (
        <div className="space-y-1">
          <h5 className="font-semibold text-bone">Traits</h5>
          <ul className="space-y-1">
            {traits.map((t, i) => (
              <li key={i} className="text-bone">
                <strong className="font-semibold text-bone">{t.name}.</strong> {cleanActionText(t.desc)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {sections.map(
        (s) =>
          s.items.length > 0 && (
            <div key={s.title} className="space-y-1">
              <h5 className="font-semibold text-bone">{s.title}</h5>
              <ul className="space-y-1.5">
                {s.items.map((a, i) => (
                  <Fragment key={i}>
                    <ActionRow action={a} index={i} targeting={targeting} heal={heal} secret={roller.secret} slug={`${monster.slug}.${s.title.toLowerCase().replace(/\s+/g, '_')}`} roller={roller} />
                    {targeting && s.title === 'Actions' && isMultiattackName(a.name) && (
                      <MultiattackControl multiattack={a} actions={s.items} targeting={targeting} secret={roller.secret} />
                    )}
                  </Fragment>
                ))}
              </ul>
            </div>
          ),
      )}
    </section>
  );
}
