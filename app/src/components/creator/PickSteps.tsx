'use client';

import { Button } from '@/components/ui/Button';
import { Combobox } from '@/components/ui/Combobox';
import { CardPicker } from './CardPicker';
import { backgroundFacts, classFacts, speciesFacts } from '@/lib/creator/cards';
import { pickRandomOption } from '@/lib/creator/random';
import { Notice } from '@/components/ui/Notice';
import { checkBoxClasses, checkRowClasses, inputClasses, selectClasses } from '@/components/ui/styles';
import type { PickOption } from '@/lib/characterOptions';
import { ABILITIES, SKILLS, type AbilityKey } from '@/lib/dnd';
import type { BackgroundRef, ClassRef, SpeciesRef } from '@/lib/creator/build';
import {
  manualBackgroundProblem,
  manualClassProblem,
  manualSpeciesProblem,
  type ManualBackground,
  type ManualClass,
  type ManualSpecies,
} from '@/lib/creator/manual';

const abilityLabel = (k: AbilityKey) => ABILITIES.find((a) => a.key === k)?.label ?? k;
const skillLabel = (k: string) => SKILLS.find((s) => s.key === k)?.label ?? k;

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="mt-3 grid gap-x-6 gap-y-1 text-aux sm:grid-cols-2">
      {items.map(([term, value]) => (
        <div key={term} className="flex gap-2">
          <dt className="text-mist">{term}:</dt>
          <dd className="min-w-0 text-bone">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Picks a random entry of the list, never the one already chosen when there is another. */
function RollButton({ options, current, onPick, what }: { options: PickOption[]; current: string; onPick: (v: string) => void; what: string }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      className="mt-2"
      disabled={options.length === 0}
      onClick={() => {
        const v = pickRandomOption(options, Math.random, current);
        if (v) onPick(v);
      }}
    >
      Roll a random {what}
    </Button>
  );
}

function ManualNotice({ what }: { what: string }) {
  return (
    <Notice tone="info" className="mt-3">
      This {what} is not in the compendium, so nothing can be filled in for you. Enter the few numbers below. The gap is
      yours to fill in on the sheet later (traits, features, equipment).
    </Notice>
  );
}

function Problem({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="mt-2 text-aux text-danger-soft">
      {text}
    </p>
  ) : null;
}

export function SpeciesStep({
  name,
  onName,
  options,
  refs,
  ref_,
  manual,
  onManual,
}: {
  name: string;
  onName: (v: string) => void;
  options: PickOption[];
  /** Every listed entry by name, for the cards. */
  refs: Record<string, SpeciesRef>;
  /** The compendium entry behind the name, or null for a typed one. */
  ref_: SpeciesRef | null;
  manual: ManualSpecies;
  onManual: (m: ManualSpecies) => void;
}) {
  return (
    <div>
      <div className="max-w-xl">
        <Combobox label="Species" value={name} onChange={onName} options={options} hint="Search the compendium, or choose Other to type your own." />
        <RollButton options={options} current={name} onPick={onName} what="species" />
      </div>
      <CardPicker label="Species" options={options} refs={refs} facts={speciesFacts} value={name} onSelect={onName} />
      <div className="max-w-xl">
      {name.trim() !== '' && ref_ && <Facts items={[['Speed', `${ref_.speed.walk} ft`]]} />}
      {name.trim() !== '' && !ref_ && (
        <>
          <ManualNotice what="species" />
          <div className="mt-3 max-w-xs">
            <label htmlFor="manual-speed" className="mb-1 block text-aux font-semibold text-bone">
              Walking speed (feet)
            </label>
            <input
              id="manual-speed"
              type="number"
              inputMode="numeric"
              min={0}
              max={120}
              value={manual.speed}
              onChange={(e) => onManual({ speed: Number(e.target.value) })}
              className={inputClasses}
            />
            <Problem text={manualSpeciesProblem(manual)} />
          </div>
        </>
      )}
      </div>
    </div>
  );
}

function AbilityChecks({
  legend,
  value,
  onChange,
  max,
}: {
  legend: string;
  value: AbilityKey[];
  onChange: (v: AbilityKey[]) => void;
  max: number;
}) {
  return (
    <fieldset className="mt-3">
      <legend className="mb-1 text-aux font-semibold text-bone">{legend}</legend>
      <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
        {ABILITIES.map((a) => {
          const on = value.includes(a.key);
          return (
            <label key={a.key} className={checkRowClasses}>
              <input
                type="checkbox"
                className={checkBoxClasses}
                checked={on}
                disabled={!on && value.length >= max}
                onChange={() => onChange(on ? value.filter((k) => k !== a.key) : [...value, a.key])}
              />
              {a.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function BackgroundStep({
  name,
  onName,
  options,
  refs,
  ref_,
  manual,
  onManual,
}: {
  name: string;
  onName: (v: string) => void;
  options: PickOption[];
  refs: Record<string, BackgroundRef>;
  ref_: BackgroundRef | null;
  manual: ManualBackground;
  onManual: (m: ManualBackground) => void;
}) {
  return (
    <div>
      <div className="max-w-xl">
        <Combobox label="Background" value={name} onChange={onName} options={options} hint="Search the compendium, or choose Other to type your own." />
        <RollButton options={options} current={name} onPick={onName} what="background" />
      </div>
      <CardPicker label="Background" options={options} refs={refs} facts={backgroundFacts} value={name} onSelect={onName} />
      <div className="max-w-xl">
      {name.trim() !== '' && ref_ && (
        <Facts
          items={[
            ['Skills', ref_.skill_proficiencies.map(skillLabel).join(', ') || 'None listed'],
            ['Ability bonus', ref_.bonus_free ? 'Not listed: you choose' : ref_.ability_score_options.map(abilityLabel).join(', ')],
            ['Origin feat', ref_.origin_feat_slug ? ref_.origin_feat_slug.replace(/^srd_/, '').replace(/-/g, ' ') : 'None listed'],
          ]}
        />
      )}
      {name.trim() !== '' && !ref_ && (
        <>
          <ManualNotice what="background" />
          <AbilityChecks
            legend="The three abilities it offers"
            value={manual.abilities}
            max={3}
            onChange={(abilities) => onManual({ ...manual, abilities })}
          />
          <fieldset className="mt-3">
            <legend className="mb-1 text-aux font-semibold text-bone">The two skills it gives</legend>
            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
              {SKILLS.map((s) => {
                const on = manual.skills.includes(s.key);
                return (
                  <label key={s.key} className={checkRowClasses}>
                    <input
                      type="checkbox"
                      className={checkBoxClasses}
                      checked={on}
                      disabled={!on && manual.skills.length >= 2}
                      onChange={() =>
                        onManual({ ...manual, skills: on ? manual.skills.filter((k) => k !== s.key) : [...manual.skills, s.key] })
                      }
                    />
                    {s.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Problem text={manualBackgroundProblem(manual)} />
        </>
      )}
      </div>
    </div>
  );
}

export function ClassStep({
  name,
  onName,
  options,
  refs,
  ref_,
  manual,
  onManual,
}: {
  name: string;
  onName: (v: string) => void;
  options: PickOption[];
  refs: Record<string, ClassRef>;
  ref_: ClassRef | null;
  manual: ManualClass;
  onManual: (m: ManualClass) => void;
}) {
  return (
    <div>
      <div className="max-w-xl">
        <Combobox label="Class" value={name} onChange={onName} options={options} hint="Search the compendium, or choose Other to type your own." />
        <RollButton options={options} current={name} onPick={onName} what="class" />
      </div>
      <CardPicker label="Class" options={options} refs={refs} facts={classFacts} value={name} onSelect={onName} />
      <div className="max-w-xl">
      {name.trim() !== '' && ref_ && (
        <Facts
          items={[
            ['Hit die', `d${ref_.hit_die}`],
            ['Saving throws', ref_.saving_throw_proficiencies.map(abilityLabel).join(', ')],
            ['Skills', `Choose ${ref_.skill_choices.count}`],
            ['Spellcasting', ref_.spellcasting ? abilityLabel(ref_.spellcasting.ability) : 'None'],
          ]}
        />
      )}
      {name.trim() !== '' && !ref_ && (
        <>
          <ManualNotice what="class" />
          <div className="mt-3 grid max-w-md gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="manual-hit-die" className="mb-1 block text-aux font-semibold text-bone">
                Hit die
              </label>
              <select
                id="manual-hit-die"
                value={manual.hitDie}
                onChange={(e) => onManual({ ...manual, hitDie: Number(e.target.value) as ManualClass['hitDie'] })}
                className={selectClasses}
              >
                {[6, 8, 10, 12].map((d) => (
                  <option key={d} value={d}>
                    d{d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="manual-skill-count" className="mb-1 block text-aux font-semibold text-bone">
                Skills it picks
              </label>
              <input
                id="manual-skill-count"
                type="number"
                inputMode="numeric"
                min={0}
                max={6}
                value={manual.skillCount}
                onChange={(e) => onManual({ ...manual, skillCount: Number(e.target.value) })}
                className={inputClasses}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="manual-caster" className="mb-1 block text-aux font-semibold text-bone">
                Spellcasting ability
              </label>
              <select
                id="manual-caster"
                value={manual.casterAbility ?? ''}
                onChange={(e) => onManual({ ...manual, casterAbility: e.target.value === '' ? null : (e.target.value as AbilityKey) })}
                className={selectClasses}
              >
                <option value="">Does not cast spells</option>
                {ABILITIES.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <AbilityChecks legend="Saving throw proficiencies (two)" value={manual.saves} max={2} onChange={(saves) => onManual({ ...manual, saves })} />
          <Problem text={manualClassProblem(manual)} />
        </>
      )}
      </div>
    </div>
  );
}
