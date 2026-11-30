import { ABILITIES } from '@/lib/dnd';
import { MAX_ATTACKS, type SheetAttack } from '@/lib/sheet';
import { AdjustField, Section, inputClass, labelClass, signed, type SectionProps } from './fields';

export const NEW_ATTACK: SheetAttack = {
  name: '',
  ability: 'str',
  proficient: true,
  attack_adjust: 0,
  damage_dice: '',
  damage_ability: true,
  damage_adjust: 0,
  damage_type: '',
};

export function AttacksSection({
  form,
  set,
  sheet,
  errors,
}: SectionProps & { errors: (string | null)[] }) {
  const update = (i: number, patch: Partial<SheetAttack>) =>
    set('attacks', form.attacks.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const remove = (i: number) => set('attacks', form.attacks.filter((_, j) => j !== i));
  const add = () => set('attacks', [...form.attacks, { ...NEW_ATTACK }]);

  return (
    <Section title="Attacks">
      {form.attacks.map((attack, i) => {
        const computed = sheet.attacks[i] ?? null;
        const dice = attack.damage_dice.trim();
        const bonus = computed?.damageBonus.total ?? 0;
        return (
          <div key={i} className="flex flex-col gap-2 rounded-md border border-zinc-800 p-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className={`${labelClass} col-span-2`}>
                Name
                <input value={attack.name} onChange={(e) => update(i, { name: e.target.value })} className={inputClass} />
              </label>
              <label className={labelClass}>
                Ability
                <select
                  value={attack.ability}
                  onChange={(e) => update(i, { ability: e.target.value as SheetAttack['ability'] })}
                  className={inputClass}
                >
                  {ABILITIES.map(({ key, label }) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 pt-5 text-xs text-zinc-400">
                <input type="checkbox" checked={attack.proficient} onChange={(e) => update(i, { proficient: e.target.checked })} />
                Proficient
              </label>
              <AdjustField
                label="Attack adjustment"
                value={attack.attack_adjust}
                onChange={(n) => update(i, { attack_adjust: n })}
                hint={computed ? `To hit: ${signed(computed.toHit.total)}` : undefined}
              />
              <label className={labelClass}>
                Damage dice
                <input
                  value={attack.damage_dice}
                  onChange={(e) => update(i, { damage_dice: e.target.value })}
                  placeholder="e.g. 1d8"
                  className={inputClass}
                />
                {dice !== '' && !errors[i] && <span className="text-zinc-400">Damage: {dice}{bonus !== 0 ? signed(bonus) : ''}</span>}
              </label>
              <label className="flex items-center gap-2 pt-5 text-xs text-zinc-400">
                <input type="checkbox" checked={attack.damage_ability} onChange={(e) => update(i, { damage_ability: e.target.checked })} />
                Add ability modifier to damage
              </label>
              <AdjustField label="Damage adjustment" value={attack.damage_adjust} onChange={(n) => update(i, { damage_adjust: n })} />
              <label className={labelClass}>
                Damage type
                <input value={attack.damage_type} onChange={(e) => update(i, { damage_type: e.target.value })} className={inputClass} />
              </label>
            </div>
            {errors[i] && <p role="alert" className="text-sm text-red-400">{errors[i]}</p>}
            <button
              type="button"
              onClick={() => remove(i)}
              className="self-start rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-400 hover:text-red-400"
            >
              Remove
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={add}
        disabled={form.attacks.length >= MAX_ATTACKS}
        className="self-start rounded-md bg-zinc-800 px-3 py-1.5 text-sm hover:bg-zinc-700 disabled:opacity-50"
      >
        Add attack
      </button>
    </Section>
  );
}
