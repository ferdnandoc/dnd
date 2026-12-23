'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SheetPaper } from '@/components/print/SheetPaper';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { fetchItemsBySlugs } from '@/lib/compendiumLookup';
import { describeFailureNow } from '@/lib/formMessages';
import {
  CREATOR_STEPS,
  applyChoice,
  emptyDraft,
  getStepStates,
  isStepComplete,
  type CreatorStep,
  type StepRefs,
} from '@/lib/creator/steps';
import { subclassLevel, type BackgroundRef, type ClassRef, type CreatorDraft, type SpeciesRef, type SubclassRef } from '@/lib/creator/build';
import { classKey } from '@/lib/creator/refs';
import {
  suggestAbilities,
  suggestDraft,
  suggestEquipmentOption,
  suggestSkills,
  suggestSpells,
} from '@/lib/creator/classDefaults';
import {
  draftStorageKey,
  parseSnapshot,
  savedAgo,
  serializeSnapshot,
  type CreatorSnapshot,
} from '@/lib/creator/draftStore';
import { buildLibraryInsert, libraryToPrintSource, previewRow } from '@/lib/creator/library';
import {
  EMPTY_MANUAL_BACKGROUND,
  EMPTY_MANUAL_CLASS,
  EMPTY_MANUAL_SPECIES,
  MANUAL_SLUG,
  manualBackgroundProblem,
  manualBackgroundRef,
  manualClassProblem,
  manualClassRef,
  manualSpeciesProblem,
  manualSpeciesRef,
  type ManualBackground,
  type ManualClass,
  type ManualSpecies,
} from '@/lib/creator/manual';
import { RULESETS } from '@/lib/compendium/kinds';
import { spellsInRuleset } from '@/lib/creator/spells';
import type { CreatorData, CreatorView } from '@/lib/creatorData';
import type { CompendiumItemInput } from '@/lib/inventory';
import type { PickOption } from '@/lib/characterOptions';
import { buildPrintSheet } from '@/lib/print/sheetPrint';
import { createClient } from '@/lib/supabase/client';
import { AbilitiesStep } from './AbilitiesStep';
import { DetailsStep, EquipmentStep, SkillsStep, SpellsStep } from './ChoiceSteps';
import { ClassPaths } from './ClassPaths';
import { BackgroundStep, ClassStep, SpeciesStep, SubclassStep } from './PickSteps';
import { StepBar } from './StepBar';
import { lookupPicked, optionPicked } from '@/lib/creator/pickPanel';
import { RulesetFilter, type RulesetChoice } from './RulesetFilter';
import { RULESET_PREF_KEY, parseRulesetPref } from '@/lib/creator/rulesetPref';
import { BOOKS_PREF_KEY, booksIn, parseBooksPref } from '@/lib/creator/gridFilter';

type Step = CreatorStep | 'review';

const LABELS: Record<Step, string> = {
  species: 'Species',
  background: 'Background',
  class: 'Class',
  subclass: 'Subclass',
  abilities: 'Abilities',
  skills: 'Skills',
  spells: 'Spells',
  equipment: 'Equipment',
  name: 'Details',
  review: 'Review',
};

const INTRO: Record<Step, string> = {
  species: 'Where your character comes from. It sets your speed.',
  background: 'What they did before adventuring. It gives two skills, an origin feat and your ability bonus.',
  class: 'What they do best. It sets hit points, saving throws, skills and spells.',
  subclass: 'Optional. The path your class takes later on.',
  abilities: 'Set your six scores, then apply your background bonus.',
  skills: 'Pick the skills your class trains.',
  spells: 'Choose your starting spells.',
  equipment: 'Pick the starting equipment of your class and background.',
  name: 'Name your character and add the finishing touches.',
  review: 'Check the sheet. Nothing is saved until you press Save character.',
};

/** What is missing on a step, in one sentence for the line next to the disabled button. */
function missing(step: Step): string {
  switch (step) {
    case 'species':
      return 'Choose a species to continue.';
    case 'background':
      return 'Choose a background to continue.';
    case 'class':
      return 'Choose a class to continue.';
    case 'abilities':
      return 'Set every score and choose how the background bonus is spent to continue.';
    case 'skills':
      return 'Choose all your class skills to continue.';
    case 'spells':
      return 'Choose all your starting spells to continue.';
    case 'equipment':
      return 'Choose an equipment option in each list to continue.';
    case 'name':
      return 'Give the character a name to continue.';
    default:
      return '';
  }
}

export function CharacterCreator({ userId, data }: { userId: string; data: CreatorData }) {
  const router = useRouter();
  const [draft, setDraft] = useState<CreatorDraft>(emptyDraft);
  const [names, setNames] = useState({ species: '', cls: '', bg: '', sub: '' });
  // The ruleset filter on screen, and the one in force when each name was picked: a pick keeps the
  // entry it was made from even if the filter changes afterwards.
  const [ruleset, setRuleset] = useState<RulesetChoice>('all');
  const [pickedIn, setPickedIn] = useState<{ species: RulesetChoice; cls: RulesetChoice; bg: RulesetChoice; sub: RulesetChoice }>({
    species: 'all',
    cls: 'all',
    bg: 'all',
    sub: 'all',
  });
  const chooseRuleset = (v: RulesetChoice) => {
    setRuleset(v);
    try {
      window.localStorage.setItem(RULESET_PREF_KEY, v);
    } catch {
      // Storage blocked: the choice just lasts for this visit.
    }
  };
  // The source books chosen in the grid filter (none = all books). One choice for the three pick
  // steps; a step ignores the books it has nothing from.
  const [books, setBooks] = useState<string[]>([]);
  const chooseBooks = (v: string[]) => {
    setBooks(v);
    try {
      window.localStorage.setItem(BOOKS_PREF_KEY, JSON.stringify(v));
    } catch {
      // Storage blocked: the choice just lasts for this visit.
    }
  };
  useEffect(() => {
    try {
      const have = RULESETS.filter((r) => data.views[r]);
      setRuleset(parseRulesetPref(window.localStorage.getItem(RULESET_PREF_KEY), have));
      const allBooks = booksIn([...data.lists.race, ...data.lists.class, ...data.lists.background, ...Object.values(data.subclasses).flatMap((s) => s.options)]);
      setBooks(parseBooksPref(window.localStorage.getItem(BOOKS_PREF_KEY), allBooks));
    } catch {
      // Storage blocked: keep "all" and all books.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [manualSpecies, setManualSpecies] = useState<ManualSpecies>(EMPTY_MANUAL_SPECIES);
  const [manualClass, setManualClass] = useState<ManualClass>(EMPTY_MANUAL_CLASS);
  const [manualBg, setManualBg] = useState<ManualBackground>(EMPTY_MANUAL_BACKGROUND);
  const [step, setStep] = useState<Step>('species');
  const [itemDetails, setItemDetails] = useState<Map<string, CompendiumItemInput>>(new Map());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const update = (patch: Partial<CreatorDraft>) => setDraft((d) => applyChoice(d, patch));

  // ---- local draft: survives a closed tab or an expired login -----------------------------------
  // A stored draft is offered, never applied on its own. While the offer is open nothing is written,
  // so the stored copy is not overwritten by the empty creator.
  const storageKey = draftStorageKey(userId);
  const [resumable, setResumable] = useState<{ snapshot: CreatorSnapshot; savedAt: number } | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const savedRef = useRef(false);
  useEffect(() => {
    try {
      const found = parseSnapshot(window.localStorage.getItem(storageKey), Date.now());
      if (found) setResumable(found);
      else window.localStorage.removeItem(storageKey);
    } catch {
      // Storage is blocked (private mode): the creator works without a local draft.
    }
    setDraftReady(true);
  }, [storageKey]);
  useEffect(() => {
    if (!draftReady || resumable) return;
    const t = window.setTimeout(() => {
      if (savedRef.current) return;
      try {
        const text = serializeSnapshot({ draft, names, pickedIn, manualSpecies, manualClass, manualBg }, Date.now());
        if (text) window.localStorage.setItem(storageKey, text);
      } catch {
        // Full or blocked storage: nothing to do, the draft is only a convenience.
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [draftReady, resumable, draft, names, pickedIn, manualSpecies, manualClass, manualBg, storageKey]);
  const clearStoredDraft = () => {
    savedRef.current = true;
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };
  const resumeDraft = () => {
    if (!resumable) return;
    const r = resumable.snapshot;
    setDraft(r.draft);
    setNames(r.names);
    setPickedIn(r.pickedIn as typeof pickedIn);
    setManualSpecies(r.manualSpecies);
    setManualClass(r.manualClass);
    setManualBg(r.manualBg);
    setStep('species');
    setResumable(null);
  };
  const discardDraft = () => {
    clearStoredDraft();
    savedRef.current = false;
    setResumable(null);
  };

  // ---- the refs behind the three names ------------------------------------------------------
  const viewOf = (r: RulesetChoice): CreatorView => (r === 'all' ? data : (data.views[r] ?? data));
  const speciesListed = lookupPicked(names.species, viewOf(pickedIn.species).species, data.species);
  const classListed = lookupPicked(names.cls, viewOf(pickedIn.cls).classes, data.classes);
  const bgListed = lookupPicked(names.bg, viewOf(pickedIn.bg).backgrounds, data.backgrounds);
  const shown = viewOf(ruleset);
  // The option behind each picked name, from the edition it was picked in (for the side panel).
  const speciesOption = optionPicked(names.species, viewOf(pickedIn.species).lists.race, data.lists.race);
  const classOption = optionPicked(names.cls, viewOf(pickedIn.cls).lists.class, data.lists.class);
  const bgOption = optionPicked(names.bg, viewOf(pickedIn.bg).lists.background, data.lists.background);
  // Subclasses of the chosen class only: the 5e list of a 5.5e Wizard is the 5e subclasses of Wizard.
  const subclassKey = classListed ? classKey(classListed.slug) : '';
  const subclassesOf = (view: { subclasses: CreatorView['subclasses'] }) => view.subclasses[subclassKey] ?? { options: [], refs: {} };
  const subclassShown = subclassesOf(shown);
  const subclassPicked = subclassesOf(viewOf(pickedIn.sub));
  const subclassListed = lookupPicked(names.sub, subclassPicked.refs, subclassesOf(data).refs);
  const subclassOption = optionPicked(names.sub, subclassPicked.options, subclassesOf(data).options);
  const availableRulesets = RULESETS.filter((r) => data.views[r]);
  // The spells step offers (and suggests) the edition on screen, but the picks are always checked
  // against every spell: changing the edition never drops or invalidates one. With fewer than two
  // editions the control is not drawn, so nothing is filtered.
  const shownSpells = spellsInRuleset(data.spells, availableRulesets.length < 2 ? 'all' : ruleset);
  const species: SpeciesRef | null = speciesListed ?? (names.species.trim() ? manualSpeciesRef(names.species, manualSpecies) : null);
  const cls: ClassRef | null = classListed ?? (names.cls.trim() ? manualClassRef(names.cls, manualClass) : null);
  const bg: BackgroundRef | null = bgListed ?? (names.bg.trim() ? manualBackgroundRef(names.bg, manualBg) : null);

  const subclass: SubclassRef | null =
    subclassListed ?? (names.sub.trim() ? { slug: `${MANUAL_SLUG}:${names.sub.trim()}`, name: names.sub.trim(), level: null, features: [] } : null);
  const gainedAt = subclassLevel(cls, subclassListed);

  const manualOk = {
    species: !names.species.trim() || speciesListed !== null || manualSpeciesProblem(manualSpecies) === null,
    class: !names.cls.trim() || classListed !== null || manualClassProblem(manualClass) === null,
    background: !names.bg.trim() || bgListed !== null || manualBackgroundProblem(manualBg) === null,
  };

  const refs: StepRefs = { cls, bg, species, spellOptions: data.spells };
  // The draft keeps a slug per choice so the rules code can clear what depended on an old choice.
  const slugFor = (ref: { slug: string } | null, name: string) => (ref ? ref.slug : name.trim() ? `${MANUAL_SLUG}:${name.trim()}` : null);
  const changeName = (which: 'species' | 'cls' | 'bg' | 'sub', value: string) => {
    const newClass = which === 'cls' && slugFor(viewOf(ruleset).classes[value] ?? null, value) !== draft.classSlug;
    setNames((n) => ({ ...n, [which]: value, ...(newClass ? { sub: '' } : {}) }));
    setPickedIn((p) => ({ ...p, [which]: ruleset }));
    const view = viewOf(ruleset);
    if (which === 'species') update({ speciesSlug: slugFor(view.species[value] ?? null, value) });
    if (which === 'cls') update({ classSlug: slugFor(view.classes[value] ?? null, value) });
    if (which === 'sub') update({ subclassSlug: slugFor(subclassesOf(view).refs[value] ?? null, value) });
    if (which === 'bg') update({ backgroundSlug: slugFor(view.backgrounds[value] ?? null, value) });
  };
  const effective = draft;

  const casts = !!cls?.spellcasting;
  const steps: Step[] = [...CREATOR_STEPS.filter((s) => s !== 'spells' || casts), 'review'];
  const states = getStepStates(effective, refs, step === 'review' ? 'name' : step);

  const complete = (s: Step): boolean => {
    if (s === 'review') return false;
    const base = isStepComplete(s, effective, refs);
    if (s === 'species') return base && manualOk.species;
    if (s === 'class') return base && manualOk.class;
    if (s === 'background') return base && manualOk.background;
    return base;
  };
  const available = (s: Step): boolean => {
    if (s === 'review') return CREATOR_STEPS.every((x) => (x === 'spells' && !casts ? true : complete(x)));
    return states[s] !== 'locked';
  };

  // ---- starting equipment names, for the lists and the preview -----------------------------
  const wanted = useMemo(() => {
    const slugs = new Set<string>();
    for (const o of [...(cls?.starting_equipment ?? []), ...(bg?.starting_equipment ?? [])]) for (const i of o.items) slugs.add(i.slug);
    return [...slugs];
  }, [cls, bg]);
  useEffect(() => {
    const missingSlugs = wanted.filter((s) => !itemDetails.has(s));
    if (missingSlugs.length === 0) return;
    let live = true;
    fetchItemsBySlugs(createClient(), missingSlugs)
      .then((rows) => {
        if (!live || rows.size === 0) return;
        setItemDetails((prev) => {
          const next = new Map(prev);
          for (const [slug, row] of rows) next.set(slug, row);
          return next;
        });
      })
      .catch(() => {
        // The lists fall back to readable slugs; the sheet still builds.
      });
    return () => {
      live = false;
    };
  }, [wanted, itemDetails]);
  const names2 = useMemo(() => new Map([...itemDetails].map(([slug, d]) => [slug, d.name])), [itemDetails]);

  // Move the focus to the new step's title, but not on first paint.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  // ---- suggestions by class (quick build) ------------------------------------------------------
  // Each button only fills choices; the steps still validate everything and stay editable.
  let suggest: { label: string; apply: () => void } | null = null;
  if (cls && bg) {
    if (step === 'class') suggest = { label: 'Quick build: fill the next steps', apply: () => update(suggestDraft(cls, bg, shownSpells)) };
    if (step === 'abilities') {
      const s = suggestAbilities(cls, bg);
      if (s) suggest = { label: 'Use suggested scores', apply: () => update(s) };
    }
    if (step === 'skills') suggest = { label: 'Use suggested skills', apply: () => update({ skillChoices: suggestSkills(cls, bg) }) };
    if (step === 'spells') {
      const s = suggestSpells(cls, shownSpells);
      if (s) suggest = { label: 'Use suggested spells', apply: () => update({ cantrips: s.cantrips, spells: s.spells }) };
    }
    if (step === 'equipment') {
      suggest = {
        label: 'Use suggested equipment',
        apply: () => {
          const patch: Partial<CreatorDraft> = {};
          const c = suggestEquipmentOption(cls.starting_equipment);
          const b = suggestEquipmentOption(bg.starting_equipment);
          if (c !== null) patch.classEquipment = c;
          if (b !== null) patch.backgroundEquipment = b;
          update(patch);
        },
      };
    }
  }

  // ---- review ---------------------------------------------------------------------------------
  const built =
    step === 'review' && cls && bg && species
      ? buildLibraryInsert({ draft, refs: { cls, bg, species, subclass }, ownerId: userId, itemDetails, spellOptions: data.spells })
      : null;
  let sheet = null;
  if (built && built.ok) {
    const spellInfo = new Map(data.spells.map((s) => [s.slug, { name: s.name, level: s.level }]));
    sheet = buildPrintSheet(libraryToPrintSource(previewRow(built.insert), itemDetails, spellInfo));
  }

  const save = async () => {
    if (!built || !built.ok || saving) return;
    setSaving(true);
    setSaveError(null);
    const id = crypto.randomUUID();
    const { error } = await createClient()
      .from('library_characters')
      .insert({ ...built.insert, id });
    if (error) {
      setSaving(false);
      setSaveError(describeFailureNow(error, 'save the character'));
      return;
    }
    clearStoredDraft();
    // Keep the button busy while the sheet page loads.
    router.push(`/characters/${id}`);
  };

  // ---- navigation -----------------------------------------------------------------------------
  const index = steps.indexOf(step);
  const prev = index > 0 ? steps[index - 1] : null;
  const next = index < steps.length - 1 ? steps[index + 1] : null;
  const canNext = step !== 'review' && complete(step) && next !== null && available(next);

  const goNext = () => {
    if (!canNext || !next) {
      setTried(true);
      return;
    }
    setTried(false);
    setStep(next);
  };
  const goTo = (s: Step) => {
    if (!available(s)) return;
    setTried(false);
    setStep(s);
  };

  const browserProps = {
    books,
    onBooks: chooseBooks,
    intro: INTRO[step],
    edition: <RulesetFilter available={availableRulesets} value={ruleset} onChange={chooseRuleset} />,
  };

  const nameError = tried && step === 'name' && !draft.name.trim() ? 'Give the character a name.' : null;

  return (
    <div className="flex min-h-[calc(100dvh-9rem)] flex-col">
      <section aria-labelledby="step-heading" className="min-w-0 flex-1">
        {resumable && (
          <Notice tone="info" className="mb-4">
            <p className="font-semibold">You have an unsaved character from {savedAgo(resumable.savedAt, Date.now())}.</p>
            <p className="mt-1 text-aux">It is kept only in this browser. Resume it, or discard it and start over.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" onClick={resumeDraft}>
                Resume draft
              </Button>
              <Button size="sm" variant="secondary" onClick={discardDraft}>
                Discard draft
              </Button>
            </div>
          </Notice>
        )}
        <h2 id="step-heading" ref={headingRef} tabIndex={-1} className="text-title outline-none">
          {LABELS[step]}
        </h2>
        {/* The pick steps show their intro in the side panel. */}
        {step !== 'species' && step !== 'background' && step !== 'class' && step !== 'subclass' ? (
          <p className="mb-5 max-w-measure text-body text-mist">{INTRO[step]}</p>
        ) : (
          <div className="mb-4" />
        )}

        {step === 'species' && (
          <SpeciesStep
            name={names.species}
            onName={(v) => changeName('species', v)}
            options={shown.lists.race}
            refs={shown.species}
            ref_={speciesListed}
            manual={manualSpecies}
            onManual={setManualSpecies}
            chosenOption={speciesOption}
            {...browserProps}
          />
        )}
        {step === 'background' && (
          <BackgroundStep
            name={names.bg}
            onName={(v) => changeName('bg', v)}
            options={shown.lists.background}
            refs={shown.backgrounds}
            ref_={bgListed}
            manual={manualBg}
            onManual={setManualBg}
            chosenOption={bgOption}
            {...browserProps}
          />
        )}
        {step === 'class' && (
          <ClassStep
            name={names.cls}
            onName={(v) => changeName('cls', v)}
            options={shown.lists.class}
            refs={shown.classes}
            ref_={classListed}
            manual={manualClass}
            onManual={setManualClass}
            chosenOption={classOption}
            paths={
              classListed && (
                <ClassPaths
                  key={classListed.slug}
                  className={classListed.name}
                  level={subclassLevel(classListed, null)}
                  options={subclassShown.options}
                  refs={subclassShown.refs}
                  books={books}
                  value={names.sub}
                  onOpen={(v) => {
                    changeName('sub', v);
                    goTo('subclass');
                  }}
                />
              )
            }
            quickBuild={
              suggest ? (
                <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
                  <Button variant="secondary" size="sm" onClick={suggest.apply}>
                    {suggest.label}
                  </Button>
                  <p className="text-aux text-mist">Suggested for a {cls?.name}. You can change every choice afterwards.</p>
                </div>
              ) : undefined
            }
            {...browserProps}
          />
        )}
        {step === 'subclass' && cls && (
          <SubclassStep
            name={names.sub}
            onName={(v) => changeName('sub', v)}
            options={subclassShown.options}
            refs={subclassShown.refs}
            ref_={subclassListed}
            level={gainedAt}
            chosenOption={subclassOption}
            {...browserProps}
            intro={`${INTRO.subclass}${
              gainedAt !== null && gainedAt > 1 ? ` Your class (${cls.name}) gets it at level ${gainedAt}, so for now it is only a plan.` : ''
            } It is noted on the sheet under Features & Traits, and no feature is added. Press Next to skip it.`}
          />
        )}
        {suggest && step !== 'class' && (
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-md border border-line bg-slate p-3">
            <Button variant="secondary" size="sm" onClick={suggest.apply}>
              {suggest.label}
            </Button>
            <p className="max-w-measure text-aux text-mist">
              Suggested for a {cls?.name}. You can change every choice afterwards.
            </p>
          </div>
        )}
        {step === 'abilities' && bg && <AbilitiesStep draft={draft} bg={bg} onChange={update} />}
        {step === 'skills' && cls && bg && <SkillsStep cls={cls} bg={bg} chosen={draft.skillChoices} onChange={(skillChoices) => update({ skillChoices })} />}
        {step === 'spells' && cls && (
          <SpellsStep cls={cls} spells={data.spells} shownSpells={shownSpells} edition={browserProps.edition} draft={draft} onChange={update} />
        )}
        {step === 'equipment' && cls && bg && <EquipmentStep cls={cls} bg={bg} draft={draft} names={names2} onChange={update} />}
        {step === 'name' && <DetailsStep draft={draft} speciesName={names.species} alignments={data.lists.alignment} nameError={nameError} onChange={update} />}

        {step === 'review' && (
          <div className="space-y-4">
            {built && !built.ok && (
              <Notice tone="error">
                <p className="font-semibold">Fix these before saving:</p>
                <ul className="mt-1 list-disc pl-5">
                  {built.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </Notice>
            )}
            {sheet && (
              <div className="print-root overflow-x-auto rounded-md bg-fog p-3">
                <SheetPaper sheet={sheet} />
              </div>
            )}
            {saveError && <Notice tone="error">{saveError}</Notice>}
          </div>
        )}
      </section>

      <StepBar
        steps={steps}
        current={step}
        labels={LABELS}
        isDone={(s) => (s === 'subclass' ? names.sub.trim() !== '' : complete(s))}
        isOptional={(s) => s === 'subclass'}
        isAvailable={available}
        onGo={goTo}
        onPrev={prev ? () => goTo(prev) : null}
        onNext={step !== 'review' && next ? goNext : null}
        canNext={canNext}
        nextLabel={next ? `Next: ${LABELS[next]}` : 'Next'}
        missingText={tried && !canNext && step !== 'review' ? missing(step) : null}
        saveButton={
          step === 'review' ? (
            <Button onClick={save} loading={saving} disabled={!built || !built.ok}>
              {saving ? 'Saving...' : 'Save character'}
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}
