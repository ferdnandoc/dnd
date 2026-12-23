'use client';

import { useMemo, useState } from 'react';
import { suggestAttackMode } from '@/lib/attackRules';
import { CONDITIONS } from '@/lib/combat';
import type { CombatantView } from '@/lib/encounterActions';
import type { useEncounter } from '@/lib/useEncounter';
import type { AttackCardRow, SaveRollRow } from '@/lib/useCombatAttacks';
import type { RollMode } from '@/lib/sheetRolls';
import { computeSheet, type SheetInput } from '@/lib/sheet';
import { formatModifier, type AbilityKey } from '@/lib/dnd';
import { useCharacterInventory, type SpellEntry } from '@/lib/useCharacterInventory';
import { castRoute } from '@/lib/castPlan';
import { areaLabel, areaTargetIds } from '@/lib/spellArea';
import { spellAreaOf } from '@/lib/spellAreaText';
import { areaReach } from '@/lib/spellLineOfSight';
import { coverTag } from '@/lib/spellCover';
import { withCantripScale } from '@/lib/spells';
import { clampConditionRounds, DEFAULT_CONDITION_ROUNDS, spellCardKind, spellDamageParts } from '@/lib/spellTargeting';
import { assignProjectileTargets, planProjectiles } from '@/lib/projectiles';
import { Button } from '@/components/ui/Button';
import type { Targeting } from './AttackTargeting';
import { HealSpellRow, healEntries } from './HealCards';
import { CubePointControl, useCubePoint } from './CubePoint';
import { useSpellWalls } from './SpellWallsContext';
import { targetLabel } from '@/lib/targetOrder';

type Encounter = ReturnType<typeof useEncounter>;

const selectClass = 'min-h-11 rounded-md border border-line-strong bg-ink px-2 text-bone';
const MODES: { mode: RollMode; label: string }[] = [
  { mode: 'normal', label: 'Normal' },
  { mode: 'advantage', label: 'Advantage' },
  { mode: 'disadvantage', label: 'Disadvantage' },
];

/** The GM rolls the target's saving throw. Only this panel sees the total; the card shows d20 and result. */
export function SaveRollPanel({
  card,
  target,
  saveRoll,
  pcBonus,
  onRoll,
}: {
  card: AttackCardRow;
  target: CombatantView | undefined;
  saveRoll: SaveRollRow | undefined;
  /** Save bonus from the sheet of a player character target (monsters are read on the server). */
  pcBonus: number | null;
  onRoll: (bonus: number | null, mode: RollMode) => Promise<{ error: string | null }>;
}) {
  const [mode, setMode] = useState<RollMode>('normal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ability = (card.save_ability ?? '').toUpperCase();

  if (card.save_success !== null) {
    return (
      <p className="num text-ember" data-testid="save-roll-summary">
        GM only: {saveRoll?.auto_fail ? 'automatic failure' : `${target?.label ?? card.target_label} rolled ${saveRoll?.total ?? '?'} (bonus ${formatModifier(saveRoll?.bonus ?? 0)})`} against DC {card.save_dc}
      </p>
    );
  }
  return (
    <div className="space-y-2 border-t border-ember/40 pt-2" aria-label="Target saving throw" data-testid="save-roll-panel">
      <p className="text-ember">Only you see this panel. Roll the target&apos;s {ability} save; the table sees only success or failure.</p>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Save roll mode">
        {MODES.map((m) => (
          <button
            key={m.mode}
            type="button"
            aria-pressed={mode === m.mode}
            onClick={() => setMode(m.mode)}
            className={`min-h-11 rounded-md border px-3 ${mode === m.mode ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <Button
        variant="secondary"
        disabled={busy || !target}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const r = await onRoll(pcBonus, mode);
          setBusy(false);
          setError(r.error);
        }}
      >
        Roll {card.target_label} {ability} save
      </Button>
      {!target && <p className="text-mist">The target left the fight.</p>}
      {error && (
        <p role="alert" className="text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}

/** GM button that puts the condition of the spell on the target for its number of rounds. */
export function ApplyConditionButton({ card, onApply }: { card: AttackCardRow; onApply: () => Promise<{ error: string | null }> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!card.condition || card.condition_applied_at) return null;
  return (
    <div className="space-y-1">
      <Button
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await onApply();
          setBusy(false);
          setError(r.error);
        }}
      >
        Apply {card.condition} for {card.condition_rounds} {card.condition_rounds === 1 ? 'round' : 'rounds'}
      </Button>
      <p className="text-mist">Remove it any time from the condition picker of the combatant.</p>
      {error && (
        <p role="alert" className="text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}

/** Save bonus of a player character target, from its sheet. */
export function pcSaveBonus(encounter: Encounter, card: AttackCardRow): number | null {
  const view = encounter.combatants.find((c) => c.id === card.target_combatant_id);
  const ch = view?.characterId ? encounter.characters[view.characterId] : undefined;
  if (!ch || !card.save_ability) return null;
  return computeSheet(ch as unknown as SheetInput).abilities[card.save_ability as AbilityKey]?.save.total ?? null;
}

function SpellRow({ entry, encounter, c, targeting, inventory, sheet, casterLevel }: {
  entry: SpellEntry;
  encounter: Encounter;
  c: CombatantView;
  targeting: Targeting;
  inventory: ReturnType<typeof useCharacterInventory>;
  sheet: ReturnType<typeof computeSheet>;
  /** Level of the caster, for beams and cantrips that grow with character level. */
  casterLevel: number | null;
}) {
  const { spell, roll_config: stored } = entry;
  const cfg = spell ? withCantripScale(stored, spell) : stored;
  const sc = sheet.spellcasting;
  const kind = spell ? spellCardKind(cfg, !!sc) : null;
  const eligible = useMemo(
    () =>
      spell
        ? Object.keys(inventory.slots).map(Number).filter((l) => l >= spell.level && l >= 1 && inventory.slots[l].max - inventory.slots[l].used > 0).sort((a, b) => a - b)
        : [],
    [inventory.slots, spell],
  );
  const [slot, setSlot] = useState<number | null>(null);
  const [condition, setCondition] = useState('');
  const [rounds, setRounds] = useState(String(DEFAULT_CONDITION_ROUNDS));
  const [half, setHalf] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Area spells: the list computed from the template, and the hand adjustments made on top of it.
  // Spells with darts, rays or beams: the target chosen for each one (empty entry = the aimed target).
  const [dartPicks, setDartPicks] = useState<(string | undefined)[]>([]);
  const [picks, setPicks] = useState<{ key: string; ids: string[] } | null>(null);
  const area = spell ? spellAreaOf(spell) : null;
  const aimTarget = targeting.target;
  const { walls, isDm: viewerIsDm } = useSpellWalls();
  const cube = useCubePoint(area, spell?.slug ?? '');
  const aimCell = area?.placed ? cube.aimAt : aimTarget?.cell ?? null;
  // Line of effect: walls and closed doors cut the template, partial cover is kept for the GM panel.
  const reach = useMemo(
    () =>
      area && c.cell && aimCell
        ? areaReach({
            area,
            caster: c.cell,
            aimAt: aimCell,
            candidates: targeting.options.flatMap((o) => (o.cell ? [{ id: o.id, at: o.cell }] : [])),
            cols: 1000,
            rows: 1000,
            walls,
          })
        : { ids: [] as string[], blocked: [] as string[], cover: {} as Record<string, 'half' | 'three_quarters'> },
    [area, aimCell, c.cell, targeting.options, walls],
  );
  const computedIds = reach.ids;
  const pickKey = `${area?.placed ? `${cube.point?.col},${cube.point?.row}` : aimTarget?.id ?? ''}|${computedIds.join(',')}`;
  const chosenIds = picks && picks.key === pickKey ? picks.ids : computedIds;
  if (!spell || !kind || !sc) return null;
  const level = spell.level === 0 ? 0 : slot ?? eligible[0] ?? null;
  const target = targeting.target;
  const projectilePlan = planProjectiles(cfg, spell.level, level ?? spell.level, casterLevel);
  const optionIds = targeting.options.map((o) => o.id);
  const dartTargets = projectilePlan ? assignProjectileTargets(projectilePlan.count, dartPicks, optionIds, target?.id ?? null) : [];
  const targets = area ? targeting.options.filter((o) => chosenIds.includes(o.id)) : target ? [target] : [];
  const canCast = (projectilePlan ? dartTargets.length > 0 : targets.length > 0) && !busy && level !== null;

  async function cast() {
    if (targets.length === 0 || level === null || !spell || !sc) return;
    setBusy(true);
    setError(null);
    let sent = 0;
    const route = castRoute({ kind: kind!, area: !!area, projectiles: !!projectilePlan, targetIds: targets.map((t) => t.id) });
    const castKind = kind;
    if (route.route === 'cast' && castKind && castKind !== 'attack') {
      // One damage roll for the whole cast, one card per target, each with its own save.
      const r = await encounter.attacks.declareCast({
        casterId: c.id,
        targetIds: route.targetIds,
        label: spell.name,
        kind: castKind,
        saveAbility: castKind === 'save' ? cfg.save ?? null : null,
        saveDc: castKind === 'save' ? sc.saveDc.total : null,
        halfOnSave: half,
        damage: spellDamageParts(cfg, spell.level, level, casterLevel ?? undefined),
        slotLevel: level,
        condition: condition || null,
        conditionRounds: condition ? clampConditionRounds(Number(rounds)) : null,
        secret: false,
      });
      if (r.error) {
        setError(r.error);
      } else {
        cube.clear();
        if (spell.level >= 1) {
          const spent = await inventory.spendSlot(level);
          if (spent.error) setError('The spell was cast, but the slot could not be spent. Update your slots on the sheet.');
        }
      }
      setBusy(false);
      return;
    }
    // One card per target (or per projectile): each one gets its own roll and its own damage confirmation by the GM.
    const queue = projectilePlan
      ? dartTargets.flatMap((id) => targeting.options.filter((o) => o.id === id))
      : targets;
    for (const t of queue) {
      const failure = await castAt(t, level);
      if (failure) {
        setError(sent > 0 ? `${failure} ${sent} of ${queue.length} cards were sent.` : failure);
        break;
      }
      sent += 1;
    }
    if (sent > 0 && spell.level >= 1) {
      const spent = await inventory.spendSlot(level);
      if (spent.error) setError('The spell was cast, but the slot could not be spent. Update your slots on the sheet.');
    }
    setBusy(false);
  }

  /** Declares the spell at one target; returns the error text, or null when the card was made. */
  async function castAt(target: CombatantView, level: number): Promise<string | null> {
    if (!spell || !sc) return null;
    const suggestion = suggestAttackMode({ attacker: c.conditions, target: target.conditions, range: 'ranged' });
    const mode = targeting.override ?? suggestion.mode;
    const r = await encounter.attacks.declareSpell({
      casterId: c.id,
      targetId: target.id,
      label: spell.name,
      kind: kind!,
      toHit: sc.attack.total,
      mode,
      autoMode: suggestion.mode,
      reasons: [...suggestion.reasons, ...(coverTag(reach.cover[target.id]) ? [coverTag(reach.cover[target.id])!] : [])],
      saveAbility: kind === 'save' ? cfg.save ?? null : null,
      saveDc: kind === 'save' ? sc.saveDc.total : null,
      halfOnSave: half,
      damage: spellDamageParts(cfg, spell.level, level, casterLevel ?? undefined),
      slotLevel: level,
      condition: condition || null,
      conditionRounds: condition ? clampConditionRounds(Number(rounds)) : null,
      secret: false,
      targetAc: null,
    });
    return r.error;
  }

  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="w-32 text-aux text-bone">
        {spell.name}
        <span className="block text-mist">{kind === 'auto' ? 'Hits on its own' : kind === 'attack' ? `Attack ${formatModifier(sc.attack.total)}` : `DC ${sc.saveDc.total} ${(cfg.save ?? '').toUpperCase()} save`}</span>
      </span>
      {spell.level >= 1 && (
        <label className="flex items-center gap-1 text-aux text-mist">
          Slot
          <select aria-label={`Slot level for ${spell.name}`} className={selectClass} value={level ?? ''} onChange={(e) => setSlot(Number(e.target.value))}>
            {eligible.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
      )}
      {kind === 'save' && (
        <label className="flex items-center gap-1 text-aux text-mist">
          <input type="checkbox" checked={half} onChange={(e) => setHalf(e.target.checked)} />
          Half on success
        </label>
      )}
      <label className="flex items-center gap-1 text-aux text-mist">
        Condition
        <select aria-label={`Condition for ${spell.name}`} className={selectClass} value={condition} onChange={(e) => setCondition(e.target.value)}>
          <option value="">None</option>
          {CONDITIONS.map((k) => <option key={k.key} value={k.key}>{k.name}</option>)}
        </select>
      </label>
      {condition && (
        <label className="flex items-center gap-1 text-aux text-mist">
          Rounds
          <input aria-label={`Rounds of ${condition}`} className={`${selectClass} w-20`} inputMode="numeric" value={rounds} onChange={(e) => setRounds(e.target.value.replace(/\D/g, '').slice(0, 3))} />
        </label>
      )}
      <button
        type="button"
        disabled={!canCast}
        onClick={() => void cast()}
        className="inline-flex min-h-11 items-center rounded-md border border-line-strong bg-slate px-3 py-1 text-aux hover:bg-slate-hover disabled:opacity-50"
      >
        {projectilePlan ? `Cast ${projectilePlan.count} ${projectilePlan.count === 1 ? 'projectile' : 'projectiles'}` : area ? `Cast at ${targets.length} ${targets.length === 1 ? 'target' : 'targets'}` : `Cast at ${target?.label ?? 'target'}`}
      </button>
      {projectilePlan && projectilePlan.count > 1 && (
        <div className="w-full space-y-1" data-testid="projectile-targets">
          <p className="text-mist">
            {projectilePlan.count} {projectilePlan.hit === 'auto' ? 'darts hit on their own' : 'projectiles, each with its own attack'}. By default all go to the target chosen above; pick another for any of them.
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {dartTargets.map((id, i) => (
              <li key={i}>
                <label className="flex min-h-11 items-center gap-1 text-bone">
                  {i + 1}
                  <select
                    aria-label={`Target of projectile ${i + 1}`}
                    className={selectClass}
                    value={id}
                    onChange={(e) => setDartPicks((prev) => Array.from({ length: projectilePlan.count }, (_, k) => (k === i ? e.target.value : prev[k])))}
                  >
                    {targeting.options.map((o) => <option key={o.id} value={o.id}>{targetLabel(o)}</option>)}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      {area && (
        <div className="w-full space-y-1" data-testid="area-targets">
          <p className="text-mist">
            {areaLabel(area)}, {area.placed ? 'put at a point you choose on the map' : `aimed at ${aimTarget?.label ?? 'the target chosen above'}`}. Creatures in the area are ticked; adjust the list before you cast.
          </p>
          {area.placed && <CubePointControl area={area} caster={c.cell} cube={cube} />}
          {!c.cell && <p className="text-danger-soft">Your token is not on the map, so the area cannot be placed.</p>}
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {targeting.options.map((o) => (
              <li key={o.id}>
                <label className="flex min-h-11 items-center gap-1 text-bone">
                  <input
                    type="checkbox"
                    disabled={!viewerIsDm && reach.blocked.includes(o.id)}
                    checked={chosenIds.includes(o.id)}
                    onChange={(e) =>
                      setPicks({ key: pickKey, ids: e.target.checked ? [...chosenIds, o.id] : chosenIds.filter((id) => id !== o.id) })
                    }
                  />
                  {targetLabel(o)}
                  {reach.blocked.includes(o.id) && <span className="text-mist"> (behind a wall)</span>}
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <p role="alert" className="w-full text-aux text-danger-soft">
          {error}
        </p>
      )}
    </li>
  );
}

/** Cast a spell of this character at the target chosen above. The server rolls; the GM confirms the result. */
export function SpellCastSection({ encounter, c, targeting }: { encounter: Encounter; c: CombatantView; targeting: Targeting }) {
  const character = encounter.characters[c.characterId ?? ''];
  if (!character) return null;
  return <SpellCastList encounter={encounter} c={c} targeting={targeting} character={character} />;
}

function SpellCastList({ encounter, c, targeting, character }: { encounter: Encounter; c: CombatantView; targeting: Targeting; character: Encounter['characters'][string] }) {
  const inventory = useCharacterInventory({
    characterId: character.id,
    campaignId: character.campaign_id,
    userId: character.owner_user_id ?? '',
    characterName: character.name,
  });
  const sheet = useMemo(() => computeSheet(character as unknown as SheetInput), [character]);
  const casterLevel = Number.isFinite(character.level) ? character.level : null;
  const castable = inventory.spells.filter((e) => e.spell && (e.spell.level === 0 || e.prepared) && spellCardKind(e.spell ? withCantripScale(e.roll_config, e.spell) : e.roll_config, !!sheet.spellcasting) !== null);
  const healing = healEntries(inventory.spells, !!sheet.spellcasting);
  if (castable.length === 0 && healing.length === 0) return null;
  return (
    <div className="space-y-1.5" aria-label={`Cast a spell with ${c.label}`}>
      <h4 className="font-semibold text-bone">Cast a spell</h4>
      <ul className="space-y-1.5">
        {healing.map(({ entry, cfg }) => (
          <HealSpellRow key={`heal-${entry.id}`} entry={entry} encounter={encounter} c={c} inventory={inventory} sheet={sheet} cfg={cfg} />
        ))}
        {castable.map((e) => (
          <SpellRow key={e.id} entry={e} encounter={encounter} c={c} targeting={targeting} inventory={inventory} sheet={sheet} casterLevel={casterLevel} />
        ))}
      </ul>
    </div>
  );
}
