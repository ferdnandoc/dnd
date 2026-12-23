'use client';

import { SKILLS, formatModifier } from '@/lib/dnd';
import type { ComputedSheet } from '@/lib/sheet';
import { MathLine, mathText, RollButton, type Roller } from './RollButton';

export function SkillsBlock({ sheet, roller, showMath }: { sheet: ComputedSheet; roller: Roller; showMath: boolean }) {
  return (
    <section className="panel p-4">
      <h2 className="mb-2 text-section">Skills</h2>
      <ul className="flex flex-col gap-1.5">
        {SKILLS.map(({ key, label }) => {
          const s = sheet.skills[key];
          const marker = s.proficiency === 'expertise' ? '●●' : s.proficiency === 'proficient' ? '●' : '';
          return (
            <li key={key} className="flex flex-wrap items-start gap-2">
              <span className="flex min-h-11 w-8 items-center text-aux text-teal md:min-h-9" title={s.proficiency ?? undefined}>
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
      <p className="mt-3 text-aux text-mist">Passive Perception {sheet.passivePerception}</p>
    </section>
  );
}
