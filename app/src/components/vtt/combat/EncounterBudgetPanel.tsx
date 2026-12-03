'use client';

import { useState } from 'react';
import { DIFFICULTY_LABEL, difficultyOf, partyBudget, totalXp } from '@/lib/encounterBudget';

const field = 'rounded-md border border-line bg-slate px-2 py-1 text-aux';

/** Shows how the chosen monsters compare with the party's Low, Moderate and High budgets. */
export function EncounterBudgetPanel({ monsters }: { monsters: { cr: string | null; quantity: number }[] }) {
  const [count, setCount] = useState(4);
  const [level, setLevel] = useState(3);
  const budget = partyBudget(Array.from({ length: count }, () => level));
  const xp = totalXp(monsters);
  const grade = difficultyOf(xp, budget);
  return (
    <div className="space-y-1" aria-label="Encounter budget">
      <h3 className="text-body font-semibold">Budget</h3>
      <div className="flex flex-wrap items-center gap-2 text-aux text-mist">
        <label className="flex items-center gap-1">
          Characters
          <input type="number" min={1} max={12} value={count} onChange={(e) => setCount(Math.min(12, Math.max(1, Number(e.target.value) || 1)))} className={`${field} num w-14`} />
        </label>
        <label className="flex items-center gap-1">
          Level
          <input type="number" min={1} max={20} value={level} onChange={(e) => setLevel(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} className={`${field} num w-14`} />
        </label>
      </div>
      <p className="text-aux" data-testid="budget-summary">
        <span className="num">{xp}</span> XP - {DIFFICULTY_LABEL[grade]}. Low {budget.low}, Moderate {budget.moderate}, High {budget.high}.
      </p>
    </div>
  );
}
