'use client';

import { useMemo } from 'react';
import { CREATURE_SIZE_LABEL, type CompendiumMonsterRow, type CreatureSize } from '@/lib/compendium';
import { ABILITIES, abilityModifier, formatModifier } from '@/lib/dnd';
import { cleanActionText } from '@/lib/monsterActionText';
import { savesText, sensesText, skillsText, speedText } from '@/lib/monsterStatblock';
import { CompendiumMarkdown } from '../CompendiumMarkdown';
import { Line, SectionTitle, type DetailProps } from './shared';

type Trait = { name?: string; desc?: string };

function traitList(v: unknown): Trait[] {
  return Array.isArray(v) ? (v.filter((t) => typeof t === 'object' && t !== null) as Trait[]) : [];
}

const list = (v: string[] | null | undefined) => (v ?? []).join(', ');

export function MonsterDetail({ monster, onLink }: { monster: CompendiumMonsterRow } & DetailProps) {
  const sections = useMemo(
    () => [
      { title: 'Traits', items: traitList(monster.traits) },
      { title: 'Actions', items: traitList(monster.actions) },
      { title: 'Bonus Actions', items: traitList(monster.bonus_actions) },
      { title: 'Reactions', items: traitList(monster.reactions) },
      { title: 'Legendary Actions', items: traitList(monster.legendary_actions) },
    ],
    [monster],
  );
  const scores: Record<string, number | null> = {
    str: monster.str_score,
    dex: monster.dex_score,
    con: monster.con_score,
    int: monster.int_score,
    wis: monster.wis_score,
    cha: monster.cha_score,
  };
  const type = [monster.creature_type, monster.creature_subtype && `(${monster.creature_subtype})`].filter(Boolean).join(' ');
  const size = CREATURE_SIZE_LABEL[monster.size as CreatureSize] ?? monster.size;
  return (
    <div className="space-y-2 text-sm text-zinc-300">
      <p className="italic text-zinc-400">{[size, type, monster.alignment].filter(Boolean).join(', ')}</p>
      <div className="space-y-0.5">
        <Line label="AC">{monster.armor_class !== null ? `${monster.armor_class}${monster.armor_detail ? ` (${monster.armor_detail})` : ''}` : null}</Line>
        <Line label="HP">{monster.hit_points !== null ? `${monster.hit_points}${monster.hit_dice ? ` (${monster.hit_dice})` : ''}` : null}</Line>
        <Line label="Speed">{speedText(monster.speed)}</Line>
      </div>
      <div className="overflow-x-auto">
        <table className="border-collapse text-center text-xs">
          <caption className="sr-only">Ability scores</caption>
          <thead>
            <tr>
              {ABILITIES.map((a) => (
                <th key={a.key} scope="col" className="px-3 py-1 font-semibold text-zinc-200">
                  {a.label.slice(0, 3).toUpperCase()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {ABILITIES.map((a) => {
                const s = scores[a.key];
                return (
                  <td key={a.key} className="px-3 py-1">
                    {s === null || s === undefined ? '-' : `${s} (${formatModifier(abilityModifier(s))})`}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="space-y-0.5">
        <Line label="Saving Throws">{savesText(monster.saving_throws)}</Line>
        <Line label="Skills">{skillsText(monster.skills)}</Line>
        <Line label="Vulnerabilities">{list(monster.damage_vulnerabilities)}</Line>
        <Line label="Resistances">{list(monster.damage_resistances)}</Line>
        <Line label="Damage Immunities">{list(monster.damage_immunities)}</Line>
        <Line label="Condition Immunities">{list(monster.condition_immunities)}</Line>
        <Line label="Senses">{sensesText(monster.senses)}</Line>
        <Line label="Languages">{monster.languages}</Line>
        <Line label="CR">
          {monster.challenge_rating ? `${monster.challenge_rating}${monster.xp !== null ? ` (${monster.xp} XP)` : ''}` : null}
        </Line>
        <Line label="Proficiency Bonus">{monster.proficiency_bonus !== null ? formatModifier(monster.proficiency_bonus) : null}</Line>
      </div>
      {monster.description && <CompendiumMarkdown source={monster.description} onLink={onLink} />}
      {sections.map(
        (s) =>
          s.items.length > 0 && (
            <section key={s.title} aria-label={s.title}>
              <SectionTitle>{s.title}</SectionTitle>
              <ul className="space-y-2">
                {s.items.map((t, i) => (
                  <li key={i}>
                    {t.name && <span className="font-medium text-zinc-100">{t.name}. </span>}
                    {t.desc ? cleanActionText(t.desc) : t.desc}
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
    </div>
  );
}
