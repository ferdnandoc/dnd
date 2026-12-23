'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Combobox } from '@/components/ui/Combobox';
import { suggestNames } from '@/lib/creator/random';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { checkBoxClasses, checkRowClasses, inputClasses } from '@/components/ui/styles';
import type { PickOption } from '@/lib/characterOptions';
import { SKILLS } from '@/lib/dnd';
import type { BackgroundRef, ClassRef, CreatorDraft, StartingOption } from '@/lib/creator/build';
import { editionBadge } from '@/lib/creator/pickPanel';
import { hiddenPicks, spellBudget, spellsForClass, type SpellOption } from '@/lib/creator/spells';

const skillLabel = (k: string) => SKILLS.find((s) => s.key === k)?.label ?? k;
const radioRow = 'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line bg-slate p-3 has-[:checked]:border-teal';

export function SkillsStep({
  cls,
  bg,
  chosen,
  onChange,
}: {
  cls: ClassRef;
  bg: BackgroundRef;
  chosen: string[];
  onChange: (v: string[]) => void;
}) {
  const { count, from } = cls.skill_choices;
  const fromBackground = new Set(bg.skill_proficiencies);
  return (
    <div className="space-y-4">
      <div>
        <p className="text-body" aria-live="polite">
          Choose {count} {count === 1 ? 'skill' : 'skills'} from the {cls.name} list.{' '}
          <span className="num font-semibold text-bone">
            {chosen.length} of {count}
          </span>{' '}
          chosen.
        </p>
        <p className="mt-1 text-aux text-mist">
          {bg.skill_proficiencies.length > 0
            ? `${bg.name} already gives you ${bg.skill_proficiencies.map(skillLabel).join(' and ')}.`
            : `${bg.name} gives you no skills.`}
        </p>
      </div>
      <fieldset>
        <legend className="sr-only">Class skills</legend>
        <div className="grid gap-x-4 sm:grid-cols-2 md:grid-cols-3">
          {from.map((key) => {
            const given = fromBackground.has(key);
            const on = chosen.includes(key);
            return (
              <label key={key} className={checkRowClasses}>
                <input
                  type="checkbox"
                  className={checkBoxClasses}
                  checked={on || given}
                  disabled={given || (!on && chosen.length >= count)}
                  onChange={() => onChange(on ? chosen.filter((k) => k !== key) : [...chosen, key])}
                />
                <span>
                  {skillLabel(key)}
                  {given && <span className="text-mist"> (from background)</span>}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

/** The name with its edition, since the same spell can exist in more than one. */
function SpellName({ spell }: { spell: SpellOption }) {
  const badge = editionBadge(spell.ruleset);
  return (
    <span>
      {spell.name}
      {badge && <span className="text-mist"> ({badge})</span>}
    </span>
  );
}

function SpellPicker({
  title,
  all,
  options,
  chosen,
  want,
  onChange,
}: {
  title: string;
  /** The whole class list: how many picks are required comes from it. */
  all: SpellOption[];
  /** The part of it the edition filter shows. */
  options: SpellOption[];
  chosen: string[];
  want: number;
  onChange: (v: string[]) => void;
}) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.name.toLowerCase().includes(q)) : options;
  }, [options, query]);
  const need = Math.min(want, all.length);
  const hidden = hiddenPicks(chosen, all, options);
  const searchId = useId();
  return (
    <section aria-labelledby={`${searchId}-h`} className="panel p-4">
      <h3 id={`${searchId}-h`} className="mb-1 text-section">
        {title}
      </h3>
      <p className="mb-2 text-aux" aria-live="polite">
        <span className="num font-semibold text-bone">
          {chosen.length} of {need}
        </span>{' '}
        chosen
      </p>
      <label htmlFor={searchId} className="mb-1 block text-aux font-semibold text-bone">
        Search {title.toLowerCase()}
      </label>
      <input id={searchId} value={query} onChange={(e) => setQuery(e.target.value)} className={`${inputClasses} mb-2`} autoComplete="off" />
      {hidden.length > 0 && (
        <Notice tone="info" className="mb-2">
          <p>Hidden by the edition filter. They stay chosen; uncheck one to remove it.</p>
          {hidden.map((o) => (
            <label key={o.slug} className={checkRowClasses}>
              <input type="checkbox" className={checkBoxClasses} checked onChange={() => onChange(chosen.filter((s) => s !== o.slug))} />
              <SpellName spell={o} />
            </label>
          ))}
        </Notice>
      )}
      <div className="max-h-72 overflow-y-auto pr-1">
        {shown.length === 0 && (
          <p className="text-aux text-mist">
            {options.length === 0 ? `The compendium has no ${title.toLowerCase()} for this class in this edition.` : 'No spell matches that search.'}
          </p>
        )}
        {shown.map((o) => {
          const on = chosen.includes(o.slug);
          return (
            <label key={o.slug} className={checkRowClasses}>
              <input
                type="checkbox"
                className={checkBoxClasses}
                checked={on}
                disabled={!on && chosen.length >= need}
                onChange={() => onChange(on ? chosen.filter((s) => s !== o.slug) : [...chosen, o.slug])}
              />
              <SpellName spell={o} />
            </label>
          );
        })}
      </div>
    </section>
  );
}

export function SpellsStep({
  cls,
  spells,
  shownSpells,
  edition,
  draft,
  onChange,
}: {
  cls: ClassRef;
  /** Every spell, and the ones the edition filter shows. */
  spells: SpellOption[];
  shownSpells: SpellOption[];
  /** The edition control. */
  edition: ReactNode;
  draft: CreatorDraft;
  onChange: (patch: Partial<CreatorDraft>) => void;
}) {
  const budget = spellBudget(cls);
  const lists = spellsForClass(cls, spells);
  const shown = spellsForClass(cls, shownSpells);
  if (!budget || (budget.cantrips === 0 && budget.spells === 0)) {
    return (
      <Notice tone="info">
        {cls.name} has no starting spells to choose in the compendium data. Add spells on the character sheet once it is in a
        campaign, or note them under Details.
      </Notice>
    );
  }
  if (lists.cantrips.length === 0 && lists.level1.length === 0) {
    return (
      <Notice tone="info">
        The compendium has no spells for the {cls.name} list yet, so nothing is required here. You can add them later on the sheet.
      </Notice>
    );
  }
  return (
    <div className="space-y-4">
      <p className="max-w-measure text-body text-mist">
        At level 1 a {cls.name} has {budget.cantrips} {budget.cantrips === 1 ? 'cantrip' : 'cantrips'} and {budget.spells} prepared level 1{' '}
        {budget.spells === 1 ? 'spell' : 'spells'}, with {budget.slots} {budget.slots === 1 ? 'slot' : 'slots'}.
      </p>
      {edition}
      <div className="grid gap-4 lg:grid-cols-2">
        {budget.cantrips > 0 && (
          <SpellPicker title="Cantrips" all={lists.cantrips} options={shown.cantrips} chosen={draft.cantrips ?? []} want={budget.cantrips} onChange={(cantrips) => onChange({ cantrips })} />
        )}
        {budget.spells > 0 && (
          <SpellPicker title="Level 1 spells" all={lists.level1} options={shown.level1} chosen={draft.spells ?? []} want={budget.spells} onChange={(spells2) => onChange({ spells: spells2 })} />
        )}
      </div>
    </div>
  );
}

function humanize(slug: string): string {
  return slug
    .replace(/^(srd|homebrew)_/, '')
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function OptionList({
  legend,
  options,
  value,
  onChange,
  names,
}: {
  legend: string;
  options: StartingOption[];
  value: string | null;
  onChange: (v: string) => void;
  names: Map<string, string>;
}) {
  const group = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-section">{legend}</legend>
      <div className="space-y-2">
        {options.map((o) => {
          const items = o.items.map((i) => `${i.quantity > 1 ? `${i.quantity} x ` : ''}${names.get(i.slug) ?? humanize(i.slug)}`);
          const gold = typeof o.gold_gp === 'number' ? `${o.gold_gp} gp` : '';
          return (
            <label key={o.option} className={radioRow}>
              <input type="radio" name={group} checked={value === o.option} onChange={() => onChange(o.option)} className="mt-1 h-5 w-5 shrink-0" />
              <span className="min-w-0">
                <span className="block font-semibold text-bone">Option {o.option}</span>
                <span className="block text-aux text-mist">
                  {items.length > 0 ? items.join(', ') : 'No items, take the gold instead'}
                  {gold && ` and ${gold}`}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function EquipmentStep({
  cls,
  bg,
  draft,
  names,
  onChange,
}: {
  cls: ClassRef;
  bg: BackgroundRef;
  draft: CreatorDraft;
  names: Map<string, string>;
  onChange: (patch: Partial<CreatorDraft>) => void;
}) {
  const bgOptions = bg.starting_equipment ?? [];
  const extraId = useId();
  return (
    <div className="space-y-6">
      {cls.starting_equipment.length > 0 ? (
        <OptionList legend={`${cls.name} equipment`} options={cls.starting_equipment} value={draft.classEquipment} onChange={(v) => onChange({ classEquipment: v })} names={names} />
      ) : (
        <Notice tone="info">The compendium has no starting equipment for {cls.name}. Write what you carry below.</Notice>
      )}
      {bgOptions.length > 0 ? (
        <OptionList legend={`${bg.name} equipment`} options={bgOptions} value={draft.backgroundEquipment} onChange={(v) => onChange({ backgroundEquipment: v })} names={names} />
      ) : (
        <Notice tone="info">The compendium has no starting equipment for {bg.name}.</Notice>
      )}
      <div className="max-w-xl">
        <label htmlFor={extraId} className="mb-1 block text-aux font-semibold text-bone">
          Other things you carry (optional)
        </label>
        <textarea
          id={extraId}
          rows={3}
          maxLength={1000}
          value={draft.extraEquipment ?? ''}
          onChange={(e) => onChange({ extraEquipment: e.target.value })}
          className={inputClasses}
        />
      </div>
    </div>
  );
}

function NameSuggestions({ species, onPick }: { species: string; onPick: (name: string) => void }) {
  // Drawn once per species (the parent keys this by species) and again on "More".
  const [names, setNames] = useState(() => suggestNames(species));
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Suggested names">
      <span className="text-aux text-mist">Suggested names:</span>
      {names.map((n) => (
        <Button key={n} variant="secondary" size="sm" onClick={() => onPick(n)}>
          {n}
        </Button>
      ))}
      <Button variant="secondary" size="sm" onClick={() => setNames((prev) => suggestNames(species, 4, Math.random, prev))} aria-label="More name suggestions">
        More
      </Button>
    </div>
  );
}

export function DetailsStep({
  draft,
  speciesName,
  alignments,
  nameError,
  onChange,
}: {
  draft: CreatorDraft;
  speciesName: string;
  alignments: PickOption[];
  nameError: string | null;
  onChange: (patch: Partial<CreatorDraft>) => void;
}) {
  const p = draft.personality ?? {};
  const setP = (patch: Partial<NonNullable<CreatorDraft['personality']>>) => onChange({ personality: { ...p, ...patch } });
  return (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Character name" error={nameError}>
          {(props) => (
            <input {...props} value={draft.name} onChange={(e) => onChange({ name: e.target.value })} maxLength={80} autoComplete="off" className={inputClasses} />
          )}
        </Field>
        <NameSuggestions key={speciesName} species={speciesName} onPick={(name) => onChange({ name })} />
      </div>
      <div className="sm:col-span-2">
        <Combobox label="Alignment (optional)" value={draft.alignment ?? ''} onChange={(v) => onChange({ alignment: v })} options={alignments} />
      </div>
      {(
        [
          ['traits', 'Personality traits'],
          ['ideals', 'Ideals'],
          ['bonds', 'Bonds'],
          ['flaws', 'Flaws'],
        ] as const
      ).map(([key, label]) => (
        <Field key={key} label={`${label} (optional)`}>
          {(props) => <textarea {...props} rows={3} maxLength={1000} value={p[key] ?? ''} onChange={(e) => setP({ [key]: e.target.value })} className={inputClasses} />}
        </Field>
      ))}
    </div>
  );
}
