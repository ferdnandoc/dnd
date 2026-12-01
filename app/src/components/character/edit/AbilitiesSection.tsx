import { useState } from 'react';
import { checkBoxClasses, checkRowClasses } from '@/components/ui/styles';
import { ABILITIES, SKILLS, type AbilityKey } from '@/lib/dnd';
import { IntInput } from './IntInput';
import { AdjustInput, Section, signed, smallInputClass, type SectionProps } from './fields';

type Props = SectionProps & { setAdjustment: (key: string, value: number) => void };

const LEVEL_LABEL = { proficient: 'Proficient', expertise: 'Expertise' } as const;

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
      <label className={checkRowClasses}>
        <input type="checkbox" className={checkBoxClasses} checked={showAdjust} onChange={(e) => setShowAdjust(e.target.checked)} />
        Show adjustments (extra bonus or penalty per roll, -20 to 20)
      </label>
      <div className="overflow-x-auto rounded-md border border-line">
        <table className="w-full text-aux">
          <caption className="sr-only">Ability scores, checks and saving throws</caption>
          <thead className="bg-ink text-mist">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-semibold">Ability</th>
              <th scope="col" className="px-3 py-2 font-semibold">Score</th>
              <th scope="col" className="px-3 py-2 font-semibold">Check</th>
              {showAdjust && <th scope="col" className="px-3 py-2 font-semibold">Check adj.</th>}
              <th scope="col" className="px-3 py-2 font-semibold">Save prof.</th>
              <th scope="col" className="px-3 py-2 font-semibold">Save</th>
              {showAdjust && <th scope="col" className="px-3 py-2 font-semibold">Save adj.</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {ABILITIES.map(({ key, label }) => {
              const a = sheet.abilities[key];
              const scoreKey = `${key}_score` as const;
              return (
                <tr key={key}>
                  <th scope="row" className="px-3 py-1.5 text-left font-normal text-bone">{label}</th>
                  <td className="px-3 py-1.5 text-center">
                    <IntInput
                      ariaLabel={`${label} score`}
                      value={form[scoreKey]}
                      min={1}
                      max={30}
                      fallback={1}
                      onCommit={(n) => set(scoreKey, n ?? 1)}
                      className={smallInputClass}
                    />
                  </td>
                  <td className="num px-3 py-1.5 text-center font-semibold">{signed(a.check.total)}</td>
                  {showAdjust && (
                    <td className="px-3 py-1.5 text-center">
                      <AdjustInput label={`${label} check adjustment`} value={adj(`ability.${key}`)} onChange={(n) => setAdjustment(`ability.${key}`, n)} />
                    </td>
                  )}
                  <td className="px-3 py-1.5 text-center">
                    <input
                      type="checkbox"
                      className={checkBoxClasses}
                      aria-label={`${label} saving throw proficiency`}
                      checked={form.saving_throw_proficiencies.includes(key)}
                      onChange={() => toggleSave(key)}
                    />
                  </td>
                  <td className="num px-3 py-1.5 text-center font-semibold">{signed(a.save.total)}</td>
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
      <p className="text-aux text-mist">Skills: press the button on each row to cycle none, proficient, expertise.</p>
      <div className="overflow-x-auto rounded-md border border-line">
        <table className="w-full text-aux">
          <caption className="sr-only">Skills</caption>
          <tbody className="divide-y divide-line">
            {SKILLS.map((skill) => {
              const level = form.skill_proficiencies[skill.key];
              return (
                <tr key={skill.key}>
                  <th scope="row" className="px-3 py-1 text-left font-normal text-bone">
                    {skill.label} <span className="text-mist">({skill.ability})</span>
                  </th>
                  <td className="px-3 py-1">
                    <button
                      type="button"
                      onClick={() => cycleSkill(skill.key)}
                      aria-label={`${skill.label} proficiency: ${level ? LEVEL_LABEL[level] : 'None'}`}
                      className={`min-h-11 w-28 rounded-md border px-2 text-aux md:min-h-9 ${
                        level ? 'border-teal bg-teal/15 font-semibold text-bone' : 'border-line-strong text-mist hover:bg-slate-hover'
                      }`}
                    >
                      {level ? LEVEL_LABEL[level] : 'None'}
                    </button>
                  </td>
                  {showAdjust && (
                    <td className="px-3 py-1 text-right">
                      <AdjustInput label={`${skill.label} adjustment`} value={adj(`skill.${skill.key}`)} onChange={(n) => setAdjustment(`skill.${skill.key}`, n)} />
                    </td>
                  )}
                  <td className="num px-3 py-1 text-right font-semibold">{signed(sheet.skills[skill.key].total)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-aux text-mist">
        Passive Perception: <span className="num text-bone">{sheet.passivePerception}</span>
      </p>
    </Section>
  );
}
