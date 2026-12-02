'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow } from '@/lib/formMessages';
import { SKILLS } from '@/lib/dnd';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { inputClasses, selectClasses } from '@/components/ui/styles';
import { BackgroundArt, ClassArt, SpeciesArt } from '@/components/brand/art';
import { OptionCard } from './OptionCard';
import { AbilityStep } from './AbilityStep';
import { buildCharacter, pickEquipment, validateSkillChoices, type CreatorDraft, type StartingOption } from '@/lib/creator/build';
import { loadCreatorOptions, type CreatorOptions } from '@/lib/creator/load';
import {
  CREATOR_STEPS,
  applyChoice,
  canFinish,
  emptyDraft,
  getStepStates,
  isStepAvailable,
  isStepComplete,
  nextStep,
  type CreatorStep,
  type StepRefs,
} from '@/lib/creator/steps';

const STEP_LABEL: Record<CreatorStep, string> = {
  species: 'Species',
  background: 'Background',
  class: 'Class',
  abilities: 'Abilities',
  skills: 'Skills',
  equipment: 'Equipment',
  name: 'Name',
};

const STEP_HELP: Record<CreatorStep, string> = {
  species: 'Who is your character? Your species sets how they look and move.',
  background: 'Where did they come from? Your background gives skills, a feat and a bonus to abilities.',
  class: 'What do they do? Your class is the heart of what they can do in play.',
  abilities: 'How strong, quick, tough, smart, wise and charming are they?',
  skills: 'Choose what they are trained in, on top of what the background gives.',
  equipment: 'Pick a starting kit for the class and for the background.',
  name: 'Last step. Name your character and check everything.',
};

const prettySlug = (slug: string) => slug.replace(/^srd_/, '').replace(/[-_]/g, ' ');
const skillLabel = (key: string) => SKILLS.find((s) => s.key === key)?.label ?? prettySlug(key);

function kitText(o: StartingOption): string {
  const items = o.items.map((i) => (i.quantity > 1 ? `${i.quantity} ${prettySlug(i.slug)}` : prettySlug(i.slug)));
  const gold = o.gold_gp ? `${o.gold_gp} gp` : '';
  return [...items, gold].filter(Boolean).join(', ') || 'Nothing';
}

export function CharacterCreator({
  campaignId,
  userId,
  isDm,
  players,
}: {
  campaignId: string;
  userId: string;
  isDm: boolean;
  players: { user_id: string; display_name: string }[];
}) {
  const router = useRouter();
  const [options, setOptions] = useState<CreatorOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<CreatorDraft>(emptyDraft);
  const [step, setStep] = useState<CreatorStep>('species');
  const [ownerId, setOwnerId] = useState(isDm ? '' : userId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadCreatorOptions(createClient())
      .then((o) => !cancelled && setOptions(o))
      .catch((e) => !cancelled && setLoadError(describeFailureNow(e, 'load the options')));
    return () => {
      cancelled = true;
    };
  }, []);

  const refsFor = (d: CreatorDraft): StepRefs => ({
    cls: options?.classes.find((c) => c.slug === d.classSlug) ?? null,
    bg: options?.backgrounds.find((b) => b.slug === d.backgroundSlug) ?? null,
    species: options?.species.find((s) => s.slug === d.speciesSlug) ?? null,
  });
  const refs = refsFor(draft);
  const states = getStepStates(draft, refs, step);
  const change = (patch: Partial<CreatorDraft>) => setDraft((d) => applyChoice(d, patch));

  const advance = () => setStep(nextStep(draft, refs) ?? 'name');
  const pickAndAdvance = (patch: Partial<CreatorDraft>) => {
    const next = applyChoice(draft, patch);
    setDraft(next);
    // Move on to the next open step once a card is chosen.
    setStep(nextStep(next, refsFor(next)) ?? step);
  };

  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!options) return <p className="text-aux text-mist" role="status">Loading the options...</p>;
  if (options.classes.length === 0 || options.species.length === 0 || options.backgrounds.length === 0) {
    return (
      <Notice tone="info">
        The compendium has no classes, species or backgrounds loaded yet. Ask an admin to load the SRD, or use the quick form on the campaign page.
      </Notice>
    );
  }

  const built = refs.cls && refs.bg && refs.species ? buildCharacter(draft, { cls: refs.cls, bg: refs.bg, species: refs.species }) : null;

  const finish = async () => {
    setError(null);
    if (!built || !built.ok) {
      setError(built && !built.ok ? built.errors.join(' ') : 'Finish every step first.');
      return;
    }
    setPending(true);
    const supabase = createClient();
    const id = crypto.randomUUID();
    const owner = isDm ? ownerId || null : userId;
    const { error: insertError } = await supabase
      .from('characters')
      .insert({ id, campaign_id: campaignId, owner_user_id: owner, created_by: userId, ...built.character });
    if (insertError) {
      setPending(false);
      setError(describeFailureNow(insertError, 'create the character'));
      return;
    }
    if (built.items.length > 0) {
      // If only the items fail, the sheet still exists: open it and let the player add them by hand.
      await supabase
        .from('character_items')
        .insert(built.items.map((i) => ({ character_id: id, item_slug: i.item_slug, quantity: i.quantity })));
    }
    router.push(`/campaigns/${campaignId}/characters/${id}?edit=1`);
  };

  const toggleSkill = (key: string) => {
    const has = draft.skillChoices.includes(key);
    const count = refs.cls?.skill_choices.count ?? 0;
    if (!has && draft.skillChoices.length >= count) return;
    change({ skillChoices: has ? draft.skillChoices.filter((k) => k !== key) : [...draft.skillChoices, key] });
  };

  return (
    <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
      <nav aria-label="Creator steps">
        <ol className="flex gap-2 overflow-x-auto md:flex-col">
          {CREATOR_STEPS.map((s, i) => {
            const st = states[s];
            return (
              <li key={s} className="shrink-0">
                <button
                  type="button"
                  disabled={!isStepAvailable(s, draft)}
                  aria-current={st === 'current' ? 'step' : undefined}
                  onClick={() => setStep(s)}
                  className={`flex min-h-11 w-full items-center gap-2 rounded border px-3 text-left text-aux focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal disabled:opacity-50 ${
                    st === 'current' ? 'border-teal bg-slate text-bone' : 'border-line text-mist hover:border-line-strong'
                  }`}
                >
                  <span className="tabular-nums">{i + 1}</span>
                  <span className="font-semibold">{STEP_LABEL[s]}</span>
                  {st === 'done' && <span className="ml-auto text-teal">Done</span>}
                  {st === 'locked' && <span className="ml-auto">Locked</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className="panel p-4" aria-labelledby="creator-step-title">
        <h2 id="creator-step-title" className="text-title">
          {STEP_LABEL[step]}
        </h2>
        <p className="mb-4 max-w-measure text-aux text-mist">{STEP_HELP[step]}</p>

        {step === 'species' && (
          <div role="radiogroup" aria-label="Species" className="grid gap-2 sm:grid-cols-2">
            {options.species.map((s) => (
              <OptionCard
                key={s.slug}
                selected={draft.speciesSlug === s.slug}
                onSelect={() => pickAndAdvance({ speciesSlug: s.slug })}
                art={<SpeciesArt slug={s.slug} />}
                title={s.name}
                text={s.summary}
              />
            ))}
          </div>
        )}
        {step === 'background' && (
          <div role="radiogroup" aria-label="Background" className="grid gap-2 sm:grid-cols-2">
            {options.backgrounds.map((b) => (
              <OptionCard
                key={b.slug}
                selected={draft.backgroundSlug === b.slug}
                onSelect={() => pickAndAdvance({ backgroundSlug: b.slug })}
                art={<BackgroundArt slug={b.slug} />}
                title={b.name}
                text={b.summary}
              />
            ))}
          </div>
        )}
        {step === 'class' && (
          <div role="radiogroup" aria-label="Class" className="grid gap-2 sm:grid-cols-2">
            {options.classes.map((c) => (
              <OptionCard
                key={c.slug}
                selected={draft.classSlug === c.slug}
                onSelect={() => pickAndAdvance({ classSlug: c.slug })}
                art={<ClassArt slug={c.slug} />}
                title={c.name}
                text={c.summary}
              />
            ))}
          </div>
        )}
        {step === 'abilities' && refs.bg && <AbilityStep draft={draft} bg={refs.bg} onChange={change} />}
        {step === 'skills' && refs.cls && refs.bg && (
          <div className="space-y-3">
            <p className="text-aux text-mist">
              {refs.bg.name} already gives you: <span className="text-bone">{refs.bg.skill_proficiencies.map(skillLabel).join(', ')}</span>.
            </p>
            <p className="text-aux text-bone" aria-live="polite">
              Choose {refs.cls.skill_choices.count} from the {refs.cls.name} list ({draft.skillChoices.length} chosen).
            </p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {refs.cls.skill_choices.from.map((key) => {
                const fromBg = refs.bg!.skill_proficiencies.includes(key);
                const on = draft.skillChoices.includes(key);
                const full = !on && draft.skillChoices.length >= refs.cls!.skill_choices.count;
                return (
                  <li key={key}>
                    <label
                      className={`flex min-h-11 items-center gap-2 rounded border px-3 text-aux ${
                        on ? 'border-teal bg-slate' : 'border-line'
                      } ${fromBg || full ? 'opacity-50' : ''}`}
                    >
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        checked={on}
                        disabled={fromBg || full}
                        onChange={() => toggleSkill(key)}
                      />
                      <span className="text-bone">{skillLabel(key)}</span>
                      {fromBg && <span className="ml-auto text-mist">From background</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
            {(() => {
              const r = validateSkillChoices(draft.skillChoices, refs.cls, refs.bg);
              return !r.ok && draft.skillChoices.length > 0 ? <p className="text-aux text-mist">{r.error}</p> : null;
            })()}
          </div>
        )}
        {step === 'equipment' && refs.cls && refs.bg && (
          <div className="space-y-6">
            <KitPicker
              title={`${refs.cls.name} kit`}
              options={refs.cls.starting_equipment}
              value={draft.classEquipment}
              onChange={(v) => change({ classEquipment: v })}
            />
            <KitPicker
              title={`${refs.bg.name} kit`}
              options={refs.bg.starting_equipment ?? []}
              value={draft.backgroundEquipment}
              onChange={(v) => change({ backgroundEquipment: v })}
            />
          </div>
        )}
        {step === 'name' && (
          <div className="space-y-4">
            <Field label="Character name">
              {(props) => (
                <input
                  {...props}
                  value={draft.name}
                  onChange={(e) => change({ name: e.target.value })}
                  maxLength={80}
                  autoComplete="off"
                  className={inputClasses}
                />
              )}
            </Field>
            {isDm && (
              <Field label="Player" hint="Assign it later if you do not know yet. Until then only you can see the sheet.">
                {(props) => (
                  <select {...props} value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={selectClasses}>
                    <option value="">Assign later</option>
                    {players.map((p) => (
                      <option key={p.user_id} value={p.user_id}>
                        {p.display_name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            )}
            {built && built.ok && (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-aux sm:grid-cols-3">
                <Summary label="Species" value={built.character.race} />
                <Summary label="Class" value={built.character.class} />
                <Summary label="Background" value={built.character.background} />
                <Summary label="Hit points" value={String(built.character.hit_points_max)} />
                <Summary label="Speed" value={`${built.character.speed} ft`} />
                <Summary label="Gold" value={`${built.goldGp} gp`} />
              </dl>
            )}
            {built && !built.ok && draft.name.trim() && (
              <Notice tone="info">
                <ul className="list-disc pl-5">
                  {built.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </Notice>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            <Button onClick={finish} loading={pending} disabled={!canFinish(draft, refs)}>
              {pending ? 'Creating...' : 'Create character'}
            </Button>
          </div>
        )}

        {step !== 'name' && (
          <div className="mt-6 flex justify-end">
            <Button onClick={advance} disabled={!isStepComplete(step, draft, refs)}>
              Next
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-mist">{label}</dt>
      <dd className="font-semibold text-bone">{value}</dd>
    </div>
  );
}

function KitPicker({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: StartingOption[];
  value: string | null;
  onChange: (v: string) => void;
}) {
  if (options.length === 0) return <p className="text-aux text-mist">{title}: nothing to choose.</p>;
  return (
    <fieldset className="space-y-2">
      <legend className="text-section">{title}</legend>
      <div role="radiogroup" aria-label={title} className="grid gap-2">
        {options.map((o) => (
          <button
            key={o.option}
            type="button"
            role="radio"
            aria-checked={value === o.option}
            onClick={() => onChange(o.option)}
            className={`min-h-11 rounded border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
              value === o.option ? 'border-teal bg-slate' : 'border-line hover:border-line-strong'
            }`}
          >
            <span className="block font-semibold text-bone">Option {o.option}</span>
            <span className="block text-aux text-mist">{kitText(o)}</span>
          </button>
        ))}
      </div>
      {pickEquipment(options, value) === null && value !== null && <p className="text-aux text-danger-soft">Pick one of the options.</p>}
    </fieldset>
  );
}
