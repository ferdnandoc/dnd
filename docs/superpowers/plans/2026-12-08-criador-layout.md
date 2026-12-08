# Criador em quadros com retrato - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the species, class and background steps of `/characters/new` into a Roll20-style tile grid with a side panel, edition and source-book filters, image slots for art the owner will add later, and a sticky step bar at the bottom.

**Architecture:** Pure logic in `app/src/lib/creator/` (filters, art lookup, suggestions) with Vitest tests; UI in `app/src/components/creator/` (a `PickBrowser` used by the three pick steps, `StepBar`); data change in `app/src/lib/creatorData.ts` so each option carries its own ruleset and source. No database change.

**Tech Stack:** Next.js (read `app/AGENTS.md` first: this version differs from training data), React, Tailwind with the project tokens, Vitest, tsx scripts.

**Spec:** `docs/superpowers/specs/2026-12-08-criador-layout-design.md`

## Global Constraints

- UI copy in English; docs and commit messages in Portuguese.
- Never write an em-dash anywhere (code, comments, UI, docs, commits); use a hyphen.
- Colors and type only from the tokens in `app/README.md` (ink, slate, bone, mist, line, line-strong, teal, ember, danger).
- Touch targets at least 44 px (`min-h-11`), visible focus (`focus-visible:outline-teal` pattern used across the app), `aria-pressed` on the chosen tile.
- Images: `app/public/creator-art/<class|species|background>/<base>.webp`, base = compendium slug without pack prefix and without `-2014` (same rule as `monsterTokenUrl` in `app/src/lib/monsterTokens.ts`). Suggested size 480x600 (4:5).
- Keep: "Other..." manual entry (now the "Custom" tile), Quick build, roll random, local draft, ruleset preference (`creator:ruleset`).
- Run from `app/`: `npx vitest run` and `npx tsc --noEmit` must pass after every task.

## Review Focus

1. A filter combination that leaves zero options: the grid shows "Nothing matches" and the Custom tile, never an empty void.
2. The chosen option hidden by a filter: it stays chosen and the panel says "Hidden by the filters" (Task 6 test on `isHidden`).
3. A slug whose base name has no art file: silhouette, no request for a missing file (Task 3 test).
4. A stored book preference naming a book no longer in the list: ignored, shows all books (Task 2 test).
5. Draft resumed from before this change: names and ruleset still restore and the right tile is selected (Task 5 manual check, listed in CONFERIR).

---

### Task 1: Each option knows its ruleset and source book

Today `buildCreatorData` slices by pack, and every book entry sits in one pack that mixes 2014 and 2024, so `views` has a single ruleset and `RulesetFilter` hides itself.

**Files:**
- Modify: `app/src/lib/characterOptions.ts` (`PickOption`), `app/src/lib/creatorData.ts` (`buildCreatorData`, `loadCreatorData` select adds `source`)
- Test: `app/src/lib/creatorData.test.ts`

**Interfaces:**
- Produces: `PickOption` gains `ruleset?: Ruleset` and `source?: string` (book code, e.g. `XPHB`). `views` is built per entry: SRD license pack -> `srd`; other packs -> entry `edition === '2014'` ? `5e` : `5.5e`.

- [ ] Step 1: Add tests to `creatorData.test.ts`: one non-SRD pack with a 2014 species and a 2024 species yields `views['5e']` and `views['5.5e']` each with one option; options carry `ruleset` and `source`; an SRD-license pack still yields `views.srd`.
- [ ] Step 2: Run `npx vitest run src/lib/creatorData.test.ts`, expect the new tests to FAIL.
- [ ] Step 3: Implement in `buildCreatorData` (rule per entry as above) and add `source` to the `loadCreatorData` select and to `CategorizedEntry`.
- [ ] Step 4: Run the file again, expect PASS; run the full suite.
- [ ] Step 5: Commit `criador: opções com edição e livro por entrada`.

### Task 2: Book names and the grid filter

**Files:**
- Create: `app/src/lib/compendium/sourceBooks.ts`, `app/src/lib/creator/gridFilter.ts`
- Test: `app/src/lib/compendium/sourceBooks.test.ts`, `app/src/lib/creator/gridFilter.test.ts`

**Interfaces:**
- Produces: `SOURCE_BOOKS: Record<string, { short: string; full: string }>`; `bookName(code: string, form: 'short' | 'full'): string` (unknown code returns the code). Codes to cover: XPHB (PHB 2024 / Player's Handbook (2024)), MPMM (Multiverse / Mordenkainen Presents: Monsters of the Multiverse), TCE (Tasha's / Tasha's Cauldron of Everything), SCAG (Sword Coast / Sword Coast Adventurer's Guide), BGDIA (Descent into Avernus / Baldur's Gate: Descent into Avernus), FRHoF (Heroes of Faerun / Forgotten Realms: Heroes of Faerun), AI (Acquisitions Inc. / Acquisitions Incorporated), DSotDQ (Dragonlance / Dragonlance: Shadow of the Dragon Queen), BMT (Many Things / The Book of Many Things), ToA (Tomb of Annihilation / Tomb of Annihilation), AU and RHW (keep the code as short name; full name TODO for the owner in a code comment, not in UI).
- Produces: `booksIn(options: PickOption[]): string[]` (codes present, sorted by short name); `filterGrid(options: PickOption[], f: { query: string; books: string[] }): PickOption[]` (books empty = all; query matches name, case and accent insensitive, reuse `filterOptions` from `characterOptions.ts`); `BOOKS_PREF_KEY = 'creator:books'`; `parseBooksPref(raw: string | null, available: string[]): string[]` (drops unknown codes; invalid JSON -> `[]`).

- [ ] Step 1: Tests: `bookName('XPHB','short') === 'PHB 2024'`, unknown `'ZZZ'` returns `'ZZZ'`; `filterGrid` with books `['MPMM']` keeps only MPMM; query `'elf'` matches `'Sea Elf'`; `parseBooksPref('["XPHB","GONE"]', ['XPHB'])` -> `['XPHB']`; `parseBooksPref('nope', [...])` -> `[]`.
- [ ] Step 2: Run, expect FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run, expect PASS.
- [ ] Step 5: Commit `criador: nomes dos livros e filtro da grade`.

### Task 3: Art lookup, index script and prompts document

**Files:**
- Create: `app/src/lib/creator/art.ts`, `app/scripts/creator-art-index.ts`, `app/src/lib/creator/creatorArt.json` (initially `{ "class": [], "species": [], "background": [] }`), `app/public/creator-art/README.md`, `docs/creator-art-prompts.md`
- Modify: `app/package.json` (script `"creator-art:index": "tsx scripts/creator-art-index.ts"`)
- Test: `app/src/lib/creator/art.test.ts`

**Interfaces:**
- Produces: `type ArtCategory = 'class' | 'species' | 'background'`; `artBaseName(slug: string): string` (strip `^[a-z0-9]+_` prefix and `-2014$`); `creatorArtUrl(category: ArtCategory, slug: string): string | null` -> `/creator-art/<category>/<base>.webp` only when `<base>` is listed in `creatorArt.json`, else null.
- The script lists `app/public/creator-art/<category>/*.webp` and rewrites `creatorArt.json` sorted.

- [ ] Step 1: Tests: `artBaseName('bk_elf') === 'elf'`, `artBaseName('bk_sea-elf') === 'sea-elf'`, `artBaseName('xphb_elf-2014') === 'elf'`; `creatorArtUrl('species','bk_elf')` is null with the empty index; a guard test reads the folders and fails if `creatorArt.json` differs from the files present (same pattern as `src/lib/monsterTokens.test.ts`).
- [ ] Step 2: Run, expect FAIL.
- [ ] Step 3: Implement `art.ts`, the script and the empty JSON. `public/creator-art/README.md` explains the naming in two lines.
- [ ] Step 4: Write `docs/creator-art-prompts.md` (Portuguese intro, English prompts): one shared style line (painted fantasy portrait, waist-up, single figure, neutral dark background, soft rim light, no text, no logo, 4:5, 480x600), then a table `file | subject prompt` for the 13 classes (artificer, barbarian, bard, cleric, druid, fighter, monk, paladin, ranger, rogue, sorcerer, warlock, wizard) and the 44 species (aarakocra, aasimar, bugbear, centaur, changeling, custom-lineage, deep-gnome, dhampir, dragonborn, duergar, dwarf, eladrin, elf, fairy, firbolg, genasi, githyanki, githzerai, gnome, goblin, goliath, halfling, harengon, hexblood, hobgoblin, human, kender, kenku, kobold, lizardfolk, lupin, minotaur, orc, reborn, satyr, sea-elf, shadar-kai, shifter, tabaxi, tiefling, tortle, triton, verdan, yuan-ti). End with: "depois de copiar as imagens, rode `npm run creator-art:index` em `app/`".
- [ ] Step 5: Run tests, expect PASS. Commit `criador: lugar das imagens, índice e prompts`.

### Task 4: "Where to start?" suggestions

**Files:**
- Create: `app/src/lib/creator/suggestions.ts`
- Test: `app/src/lib/creator/suggestions.test.ts`

**Interfaces:**
- Produces: `type Suggestion = { text: string; names: string[] }`; `SUGGESTIONS: Record<'species' | 'class' | 'background', Suggestion[]>`, exact content (all names exist in production):
  - class: "I like rushing into the fight head first." -> Barbarian, Fighter; "I want magic to control and destroy." -> Wizard, Sorcerer, Warlock; "I want to protect and help my party." -> Cleric, Bard, Paladin; "I like working from the shadows." -> Rogue, Ranger, Monk.
  - species: "I like innate magic." -> Elf, Tiefling, Gnome; "I want to be tough and strong." -> Dwarf, Goliath, Orc; "I want to be versatile." -> Human, Halfling.
  - background: "I learned from books and temples." -> Sage, Acolyte, Scribe; "I grew up the hard way." -> Soldier, Criminal, Guard; "I lived on the road." -> Merchant, Entertainer, Wayfarer.
  - `visibleSuggestions(step, available: string[]): Suggestion[]` keeps only names present in `available` and drops a suggestion left with no names.

- [ ] Step 1: Tests: with available `['Barbarian']`, the class "head first" suggestion shows only Barbarian; a suggestion whose names are all absent is dropped.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS. Step 5: commit `criador: sugestões por onde começar`.

### Task 5: `PickBrowser`: tiles or rows, filters, side panel

**Files:**
- Create: `app/src/components/creator/PickBrowser.tsx`, `app/src/components/creator/PickTile.tsx`, `app/src/components/creator/PickPanel.tsx`, `app/src/lib/creator/pickPanel.ts`
- Modify: `app/src/components/creator/PickSteps.tsx` (SpeciesStep, ClassStep, BackgroundStep use `PickBrowser` in place of `Combobox` + `CardPicker`; keep `RollButton` and the manual forms), `app/src/components/creator/RulesetFilter.tsx` (becomes "Edition" control, unchanged API), `app/src/components/creator/CharacterCreator.tsx` (book filter state + `creator:books` persistence; pass `availableRulesets`, books to steps)
- Delete when unused: `CardPicker.tsx` (keep `lib/creator/cards.ts`, the panel reuses `buildCards` facts)
- Test: `app/src/lib/creator/pickPanel.test.ts`

**Interfaces:**
- Consumes: Task 1 `PickOption.ruleset/source`, Task 2 `filterGrid`, `booksIn`, `bookName`, Task 3 `creatorArtUrl`, Task 4 `visibleSuggestions`, existing `buildCards`/`CardFact`.
- Produces: `PickBrowser<R>({ step: 'species' | 'class' | 'background', layout: 'tiles' | 'rows', options, refs, facts, value, onSelect, custom: ReactNode, quickBuild?: ReactNode, intro: string })`. `lib/creator/pickPanel.ts`: `panelMode(value: string, listed: boolean, customOpen: boolean): 'suggestions' | 'detail' | 'custom'` and `isHidden(value: string, shown: PickOption[]): boolean`.
- Layout per spec 5.1: grid left (tiles 4:5 with art or category silhouette SVG, name on a dark bottom band, edition badge and short book name in a corner; rows for background with name, edition, short book), panel right sticky (`lg:sticky lg:top-4`), panel below the grid under `lg`. First tile/row "Custom": opens the panel in `custom` mode with a "Name" text input (typing sets the name, which makes the existing manual form apply) and the existing manual form. Clicking a suggestion chip calls `onSelect`. "Back to suggestions" sets panel to suggestions without clearing the choice.

- [ ] Step 1: Tests for `panelMode` (empty value -> suggestions; listed value -> detail; customOpen -> custom; back-to-suggestions flag handled by caller) and `isHidden`.
- [ ] Step 2: FAIL. Step 3: implement lib, then components and wiring.
- [ ] Step 4: PASS; full suite and `tsc`.
- [ ] Step 5: Commit `criador: grade de quadros, filtros e painel lateral`.

### Task 6: Sticky step bar

**Files:**
- Create: `app/src/components/creator/StepBar.tsx`
- Modify: `app/src/components/creator/CharacterCreator.tsx` (remove the left `<nav>` column and the bottom Back/Next row; the page uses full width; render `StepBar` fixed to the bottom of the viewport with `sticky bottom-0`; leave bottom padding so content is not hidden)

**Interfaces:**
- Produces: `StepBar({ steps, current, labels, isDone, isAvailable, onGo, onPrev, onNext, canNext, nextLabel, missingText, saveButton? })`. Pills: current shows its label, others show number, "!" on steps that are available and not done, locked ones disabled. Keep `aria-current="step"`, keep the `missing()` alert text, keep Save on review and the Cancel link.

- [ ] Step 1: No new pure logic; rely on existing `steps.test.ts`. Implement.
- [ ] Step 2: `npx vitest run`, `npx tsc --noEmit`, `npx next build` all pass.
- [ ] Step 3: If Playwright can render `/characters/new` without login (it cannot if the route needs auth; then say so), screenshot at 1440x900.
- [ ] Step 4: Add the Portuguese section "Criador em quadros com retrato, nada visto na tela" to `docs/superpowers/CONFERIR.md`: filters by edition and by book, Custom tile, suggestions, panel, step bar on every step, resume an old draft, the art folder flow.
- [ ] Step 5: Commit `criador: barra de etapas no pé da página`.
