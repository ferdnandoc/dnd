'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { PickBrowser } from './PickBrowser';
import { backgroundFacts, classFacts, speciesFacts, subclassFacts, type CardFact } from '@/lib/creator/cards';
import { pickRandomOption } from '@/lib/creator/random';
import { Notice } from '@/components/ui/Notice';
import { checkBoxClasses, checkRowClasses, inputClasses, selectClasses } from '@/components/ui/styles';
import type { PickOption } from '@/lib/characterOptions';
import { ABILITIES, SKILLS, type AbilityKey } from '@/lib/dnd';
import type { BackgroundRef, ClassRef, SpeciesRef, SubclassRef } from '@/lib/creator/build';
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

/** Picks a random entry of the list, never the one already chosen when there is another. */
function RollButton({ options, current, onPick, what }: { options: PickOption[]; current: string; onPick: (v: string) => void; what: string }) {
  return (
    <Button
      variant="secondary"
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

/** What the pick steps share with the browser. */
type BrowserProps = {
  /** The entry behind the name, from the edition it was picked in (summary, edition, book). */
  chosenOption: PickOption | null;
  /** Chosen source book codes and their setter (kept by the creator, remembered in the browser). */
  books: string[];
  onBooks: (books: string[]) => void;
  /** The edition control. */
  edition?: ReactNode;
  /** The step intro for the side panel. */
  intro: string;
};

/** Facts for the side panel: the card facts plus what the step used to list under the picker. */
function backgroundPanelFacts(ref: BackgroundRef): CardFact[] {
  return [
    ...backgroundFacts(ref),
    { label: 'Ability bonus', value: ref.bonus_free ? 'Not listed: you choose' : ref.ability_score_options.map(abilityLabel).join(', ') },
  ];
}

function classPanelFacts(ref: ClassRef): CardFact[] {
  return [
    ...classFacts(ref),
    { label: 'Saving throws', value: ref.saving_throw_proficiencies.map(abilityLabel).join(', ') },
    { label: 'Skills', value: `Choose ${ref.skill_choices.count}` },
    { label: 'Spellcasting', value: ref.spellcasting ? abilityLabel(ref.spellcasting.ability) : 'None' },
    ...(ref.first_features?.length ? [{ label: 'At level 1', value: ref.first_features.join(', ') }] : []),
  ];
}

export function SpeciesStep({
  name,
  onName,
  options,
  refs,
  ref_,
  manual,
  onManual,
  chosenOption,
  books,
  onBooks,
  edition,
  intro,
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
} & BrowserProps) {
  return (
    <PickBrowser
      step="species"
      layout="tiles"
      options={options}
      refs={refs}
      facts={speciesFacts}
      value={name}
      onSelect={onName}
      chosen={{ option: chosenOption, ref: ref_ }}
      intro={intro}
      books={books}
      onBooks={onBooks}
      edition={edition}
      actions={(pick, shown) => <RollButton options={shown} current={name} onPick={pick} what="species" />}
      custom={
        name.trim() !== '' && !ref_ ? (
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
        ) : null
      }
    />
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
      <div className="grid grid-cols-2 gap-x-4">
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
  chosenOption,
  books,
  onBooks,
  edition,
  intro,
}: {
  name: string;
  onName: (v: string) => void;
  options: PickOption[];
  refs: Record<string, BackgroundRef>;
  ref_: BackgroundRef | null;
  manual: ManualBackground;
  onManual: (m: ManualBackground) => void;
} & BrowserProps) {
  return (
    <PickBrowser
      step="background"
      layout="rows"
      options={options}
      refs={refs}
      facts={backgroundPanelFacts}
      value={name}
      onSelect={onName}
      chosen={{ option: chosenOption, ref: ref_ }}
      intro={intro}
      books={books}
      onBooks={onBooks}
      edition={edition}
      actions={(pick, shown) => <RollButton options={shown} current={name} onPick={pick} what="background" />}
      custom={
        name.trim() !== '' && !ref_ ? (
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
                <div className="grid grid-cols-2 gap-x-4">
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
        ) : null
      }
    />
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
  chosenOption,
  books,
  onBooks,
  edition,
  intro,
  quickBuild,
  paths,
}: {
  name: string;
  onName: (v: string) => void;
  options: PickOption[];
  refs: Record<string, ClassRef>;
  ref_: ClassRef | null;
  manual: ManualClass;
  onManual: (m: ManualClass) => void;
} & BrowserProps & { quickBuild?: ReactNode; paths?: ReactNode }) {
  return (
    <PickBrowser
      step="class"
      layout="tiles"
      options={options}
      refs={refs}
      facts={classPanelFacts}
      value={name}
      onSelect={onName}
      chosen={{ option: chosenOption, ref: ref_ }}
      intro={intro}
      books={books}
      onBooks={onBooks}
      edition={edition}
      actions={(pick, shown) => <RollButton options={shown} current={name} onPick={pick} what="class" />}
      quickBuild={quickBuild}
      paths={paths}
      custom={
        name.trim() !== '' && !ref_ ? (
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
        ) : null
      }
    />
  );
}

/** The optional subclass step: only the subclasses of the chosen class, and a way to take the choice back. */
export function SubclassStep({
  name,
  onName,
  options,
  refs,
  ref_,
  level,
  chosenOption,
  books,
  onBooks,
  edition,
  intro,
}: {
  name: string;
  onName: (v: string) => void;
  options: PickOption[];
  refs: Record<string, SubclassRef>;
  ref_: SubclassRef | null;
  /** The level at which the class gives it, when known. */
  level: number | null;
} & BrowserProps) {
  const facts = (ref: SubclassRef): CardFact[] => [
    ...(level !== null ? [{ label: 'Gained at', value: `level ${level}` }] : []),
    ...subclassFacts(ref),
  ];
  return (
    <PickBrowser
      step="subclass"
      layout="tiles"
      options={options}
      refs={refs}
      facts={facts}
      value={name}
      onSelect={onName}
      chosen={{ option: chosenOption, ref: ref_ }}
      intro={intro}
      books={books}
      onBooks={onBooks}
      edition={edition}
      actions={(pick, shown) => (
        <>
          <RollButton options={shown} current={name} onPick={pick} what="subclass" />
          {name.trim() !== '' && (
            <Button variant="secondary" onClick={() => pick('')}>
              Clear choice
            </Button>
          )}
        </>
      )}
      custom={null}
    />
  );
}
