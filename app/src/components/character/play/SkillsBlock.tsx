'use client';

import { SKILLS, formatModifier } from '@/lib/dnd';
import type { ComputedSheet } from '@/lib/sheet';
import { MathLine, mathText, RollButton, type Roller } from './RollButton';

export function SkillsBlock({ sheet, roller, showMath }: { sheet: ComputedSheet; roller: Roller; showMath: boolean }) {
  return (
    <section className="rounded-md border border-zinc-800 p-3">
      <h2 className="mb-2 text-sm font-medium text-zinc-300">Skills</h2>
      <ul className="flex flex-col gap-1.5">
        {SKILLS.map(({ key, label }) => {
          const s = sheet.skills[key];
          const marker = s.proficiency === 'expertise' ? '●●' : s.proficiency === 'proficient' ? '●' : '';
          return (
            <li key={key} className="flex flex-wrap items-start gap-2">
              <span className="w-8 text-xs text-emerald-400" title={s.proficiency ?? undefined}>
                {marker}
                {s.proficiency && <span className="sr-only">{s.proficiency}</span>}
              </span>
              <div>
                <RollButton
                  label={label}
                  value={formatModifier(s.total)}
                  title={mathText(s)}
                  outcome={roller.last}
                  myKey={`skill.${key}`}
                  disabled={roller.pending}
                  onRoll={(e) => void roller.rollD20(`skill.${key}`, label, s.total, e)}
                />
                <MathLine c={s} show={showMath} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-zinc-400">Passive Perception {sheet.passivePerception}</p>
    </section>
  );
}
