'use client';

import { useMemo, useState } from 'react';
import type { CombatantView } from '@/lib/encounterActions';
import { areaCastInput } from '@/lib/castPlan';
import { areaLabel, type SpellArea } from '@/lib/spellArea';
import { areaReach, aimPointVisible } from '@/lib/spellLineOfSight';
import { coverLabel } from '@/lib/spellCover';
import type { useEncounter } from '@/lib/useEncounter';
import type { Targeting } from './AttackTargeting';
import { CubePointControl, useCubePoint } from './CubePoint';
import { useSpellWalls } from './SpellWallsContext';
import { targetLabel } from '@/lib/targetOrder';

type Encounter = ReturnType<typeof useEncounter>;

export type AreaCastSpec = {
  label: string;
  area: SpellArea;
  ability: string;
  dc: number;
  halfOnSave: boolean;
  damage: { type: string; dice: string; bonus: number }[];
  slotLevel: number | null;
  condition?: string | null;
  conditionRounds?: number | null;
};

/**
 * The GM casts an area effect with a monster: the list of creatures in the area (walls cut it, the GM can
 * tick anyone back), then one save card per target, the same cards the players' spells make. The damage is
 * rolled once for the whole cast, on the server, and every card carries that same damage; each target still
 * rolls its own save. The cover of each target is a suggestion shown in the list below, never applied by
 * itself; it does not travel to the cards, because combat_declare_cast takes no per-target reasons (the
 * player path has the same shape).
 */
export function AreaCastPanel({
  encounter,
  caster,
  targeting,
  spec,
  secret,
}: {
  encounter: Encounter;
  caster: CombatantView;
  targeting: Targeting;
  spec: AreaCastSpec;
  secret: boolean;
}) {
  const { walls } = useSpellWalls();
  const aim = targeting.target;
  const cube = useCubePoint(spec.area, spec.label);
  const aimCell = spec.area.placed ? cube.aimAt : aim?.cell ?? null;
  const reach = useMemo(
    () =>
      caster.cell && aimCell
        ? areaReach({
            area: spec.area,
            caster: caster.cell,
            aimAt: aimCell,
            candidates: targeting.options.flatMap((o) => (o.cell ? [{ id: o.id, at: o.cell }] : [])),
            cols: 1000,
            rows: 1000,
            walls,
          })
        : { ids: [] as string[], blocked: [] as string[], cover: {} },
    [spec.area, aimCell, caster.cell, targeting.options, walls],
  );
  const key = `${spec.area.placed ? `${cube.point?.col},${cube.point?.row}` : aim?.id ?? ''}|${reach.ids.join(',')}`;
  const [picks, setPicks] = useState<{ key: string; ids: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const chosen = picks && picks.key === key ? picks.ids : reach.ids;
  const targets = targeting.options.filter((o) => chosen.includes(o.id));
  const seen = caster.cell && aimCell ? aimPointVisible(caster.cell, aimCell, walls) : true;

  async function cast() {
    setBusy(true);
    setError(null);
    setDone(null);
    // One shared damage roll for the whole cast: the server makes one card per target, each with its
    // own save. The old loop called declareSpell once per target and rolled the damage per target.
    const r = await encounter.attacks.declareCast(
      areaCastInput({
        casterId: caster.id,
        targetIds: targets.map((t) => t.id),
        label: spec.label,
        saveAbility: spec.ability,
        saveDc: spec.dc,
        halfOnSave: spec.halfOnSave,
        damage: spec.damage,
        slotLevel: spec.slotLevel,
        condition: spec.condition ?? null,
        conditionRounds: spec.conditionRounds ?? null,
        secret,
      }),
    );
    setBusy(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    cube.clear();
    const n = r.cards.length;
    setDone(`${n} ${n === 1 ? 'card' : 'cards'} sent. Roll each save in the Attacks list.`);
  }

  return (
    <div className="space-y-1 rounded-md border border-line p-2" data-testid="monster-area-cast">
      <p className="text-mist">
        {areaLabel(spec.area)}, DC {spec.dc} {spec.ability.toUpperCase()} save. {spec.area.placed ? 'Put it at a point you choose on the map' : `Aimed at ${aim?.label ?? 'the target chosen in the roll settings'}`}. Creatures in the area are ticked; walls and closed doors cut it.
      </p>
      {spec.area.placed && <CubePointControl area={spec.area} caster={caster.cell} cube={cube} />}
      {!caster.cell && <p className="text-danger-soft">The token is not on the map, so the area cannot be placed.</p>}
      {!seen && <p className="text-ember">GM only: the aimed point is out of sight of the caster.</p>}
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {targeting.options.map((o) => {
          const shielded = reach.blocked.includes(o.id);
          const cover = reach.cover[o.id];
          return (
            <li key={o.id}>
              <label className="flex min-h-11 items-center gap-1 text-bone">
                <input
                  type="checkbox"
                  checked={chosen.includes(o.id)}
                  onChange={(e) => setPicks({ key, ids: e.target.checked ? [...chosen, o.id] : chosen.filter((id) => id !== o.id) })}
                />
                {targetLabel(o)}
                {shielded && <span className="text-mist"> (behind a wall, not reached)</span>}
                {cover && spec.ability === 'dex' && <span className="text-ember"> ({coverLabel(cover)}, suggest +{cover === 'half' ? 2 : 5} to the save)</span>}
              </label>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        disabled={busy || targets.length === 0}
        onClick={() => void cast()}
        className="inline-flex min-h-11 items-center rounded-md border border-line-strong bg-slate px-3 py-1 text-aux hover:bg-slate-hover disabled:opacity-50"
      >
        {spec.label} at {targets.length} {targets.length === 1 ? 'target' : 'targets'}
      </button>
      {done && <p className="text-teal">{done}</p>}
      {error && (
        <p role="alert" className="text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}
