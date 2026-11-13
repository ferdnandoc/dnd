import { useState } from 'react';
import { ABILITIES, SKILLS, type AbilityKey } from '@/lib/dnd';
import { AdjustInput, Section, signed, smallInputClass, type SectionProps } from './fields';

type Props = SectionProps & { setAdjustment: (key: string, value: number) => void };

export function AbilitiesSection({ form, set, sheet, setAdjustment }: Props) {
  const [showAdjust, setShowAdjust] = useState(false);
  const adj = (key: string) => form.roll_adjustments[key] ?? 0;

  const toggleSave = (ability: AbilityKey) => {
    const has = form.saving_throw_proficiencies.includes(ability);
    set(
      'saving_throw_proficiencies',
      has ? form.saving_throw_proficiencies.filter((a) => a !== ability) : [...form.saving_throw_proficiencies, ability],
    );
  };

  const cycleSkill = (key: string) => {
    const current = form.skill_proficiencies[key];
    const map = { ...form.skill_proficiencies };
    if (current === undefined) map[key] = 'proficient';
    else if (current === 'proficient') map[key] = 'expertise';
    else delete map[key];
    set('skill_proficiencies', map);
  };

  return (
    <Section title="Abilities, Saves & Skills">
      <label className="flex items-center gap-2 text-xs text-zinc-400">
        <input type="checkbox" checked={showAdjust} onChange={(e) => setShowAdjust(e.target.checked)} />
        Adjustments (extra bonus or penalty per roll, -20 to 20)
      </label>
      <div className="overflow-x-auto rounded-md border border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-900 text-xs text-zinc-500">
            <tr>
              <th className="px-3 py-2 text-left">Ability</th>
              <th className="px-3 py-2">Score</th>
              <th className="px-3 py-2">Check</th>
              {showAdjust && <th className="px-3 py-2">Check adj.</th>}
              <th className="px-3 py-2">Save prof.</th>
              <th className="px-3 py-2">Save</th>
              {showAdjust && <th className="px-3 py-2">Save adj.</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {ABILITIES.map(({ key, label }) => {
              const a = sheet.abilities[key];
              const scoreKey = `${key}_score` as const;
              return (
                <tr key={key}>
                  <td className="px-3 py-1.5">{label}</td>
                  <td className="px-3 py-1.5 text-center">
                    <input
                      type="number"
                      aria-label={`${label} score`}
                      min={1}
                      max={30}
                      value={form[scoreKey]}
                      onChange={(e) => {
                        const n = Math.trunc(Number(e.target.value));
                        set(scoreKey, e.target.value.trim() === '' || !Number.isFinite(n) ? 1 : Math.min(30, Math.max(1, n)));
                      }}
                      className={smallInputClass}
                    />
                  </td>
                  <td className="px-3 py-1.5 text-center font-medium">{signed(a.check.total)}</td>
                  {showAdjust && (
                    <td className="px-3 py-1.5 text-center">
                      <AdjustInput label={`${label} check adjustment`} value={adj(`ability.${key}`)} onChange={(n) => setAdjustment(`ability.${key}`, n)} />
                    </td>
                  )}
                  <td className="px-3 py-1.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${label} saving throw proficiency`}
                      checked={form.saving_throw_proficiencies.includes(key)}
                      onChange={() => toggleSave(key)}
                    />
                  </td>
                  <td className="px-3 py-1.5 text-center font-medium">{signed(a.save.total)}</td>
                  {showAdjust && (
                    <td className="px-3 py-1.5 text-center">
                      <AdjustInput label={`${label} save adjustment`} value={adj(`save.${key}`)} onChange={(n) => setAdjustment(`save.${key}`, n)} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500">Skills: click the dot to cycle none, proficient, expertise.</p>
      <div className="overflow-hidden rounded-md border border-zinc-800">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-zinc-800">
            {SKILLS.map((skill) => {
              const level = form.skill_proficiencies[skill.key];
              return (
                <tr key={skill.key}>
                  <td className="px-3 py-1.5">
                    <button
                      type="button"
                      onClick={() => cycleSkill(skill.key)}
                      aria-label={`${skill.label} proficiency: ${level ?? 'none'}`}
                      className={`mr-2 inline-block h-3 w-3 rounded-full border align-middle ${
                        level === 'expertise'
                          ? 'border-amber-400 bg-amber-400'
                          : level === 'proficient'
                            ? 'border-emerald-500 bg-emerald-500'
                            : 'border-zinc-600'
                      }`}
                      title={level ?? 'none'}
                    />
                    {skill.label} <span className="text-xs text-zinc-500">({skill.ability})</span>
                  </td>
                  {showAdjust && (
                    <td className="px-3 py-1.5 text-right">
                      <AdjustInput label={`${skill.label} adjustment`} value={adj(`skill.${skill.key}`)} onChange={(n) => setAdjustment(`skill.${skill.key}`, n)} />
                    </td>
                  )}
                  <td className="px-3 py-1.5 text-right font-medium">{signed(sheet.skills[skill.key].total)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500">Passive Perception: {sheet.passivePerception}</p>
    </Section>
  );
}
