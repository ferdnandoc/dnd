import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { checkBoxClasses, checkRowClasses, inputClasses, selectClasses } from '@/components/ui/styles';
import { ABILITIES } from '@/lib/dnd';
import { MAX_ATTACKS, type SheetAttack } from '@/lib/sheet';
import { CRIT_ADJUST_KEY, CRIT_MIN_DEFAULT, CRIT_MIN_LOWEST, critMinFromAdjustments, critRangeFromMin } from '@/lib/critRange';
import { AdjustField, Section, TextField, signed, type SectionProps } from './fields';
import { IntInput } from './IntInput';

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
  setAdjustment,
}: SectionProps & { errors: (string | null)[]; setAdjustment: (key: string, value: number) => void }) {
  const update = (i: number, patch: Partial<SheetAttack>) =>
    set('attacks', form.attacks.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const remove = (i: number) => set('attacks', form.attacks.filter((_, j) => j !== i));
  const add = () => set('attacks', [...form.attacks, { ...NEW_ATTACK }]);

  const critMin = critMinFromAdjustments(form.roll_adjustments);

  return (
    <Section title="Attacks" hint={form.attacks.length === 0 ? 'No attacks yet. Weapons from Equipment appear on the sheet by themselves.' : undefined}>
      <Field label="Critical hit from" hint="A natural roll of this number or higher that hits is a critical hit. Usually 20; 19 or 18 with features like Improved Critical.">
        {(p) => (
          <IntInput
            {...p}
            value={critMin}
            min={CRIT_MIN_LOWEST}
            max={CRIT_MIN_DEFAULT}
            fallback={CRIT_MIN_DEFAULT}
            onCommit={(n) => setAdjustment(CRIT_ADJUST_KEY, critRangeFromMin(n ?? CRIT_MIN_DEFAULT))}
            className={`${inputClasses} num`}
          />
        )}
      </Field>
      {form.attacks.map((attack, i) => {
        const computed = sheet.attacks[i] ?? null;
        const dice = attack.damage_dice.trim();
        const bonus = computed?.damageBonus.total ?? 0;
        return (
          <div key={i} className="flex flex-col gap-3 rounded-md border border-line p-3">
            <p className="text-aux font-semibold text-mist">{attack.extra ? 'Extra damage' : 'Attack'} {i + 1}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <TextField label="Attack name" value={attack.name} onChange={(v) => update(i, { name: v })} />
              <Field label="Ability">
                {(p) => (
                  <select
                    {...p}
                    value={attack.ability}
                    onChange={(e) => update(i, { ability: e.target.value as SheetAttack['ability'] })}
                    className={selectClasses}
                  >
                    {ABILITIES.map(({ key, label }) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <AdjustField
                label="Attack adjustment"
                value={attack.attack_adjust}
                onChange={(n) => update(i, { attack_adjust: n })}
                hint={computed ? `To hit: ${signed(computed.toHit.total)}` : undefined}
              />
              <TextField
                label="Damage dice"
                value={attack.damage_dice}
                onChange={(v) => update(i, { damage_dice: v })}
                placeholder="e.g. 1d8"
                hint={dice !== '' && !errors[i] ? `Damage: ${dice}${bonus !== 0 ? signed(bonus) : ''}` : undefined}
                error={errors[i]}
              />
              <AdjustField label="Damage adjustment" value={attack.damage_adjust} onChange={(n) => update(i, { damage_adjust: n })} />
              <TextField label="Damage type" value={attack.damage_type} onChange={(v) => update(i, { damage_type: v })} />
            </div>
            <div className="flex flex-wrap gap-x-6">
              <label className={checkRowClasses}>
                <input type="checkbox" className={checkBoxClasses} checked={attack.extra === true} onChange={(e) => update(i, { extra: e.target.checked ? true : undefined, ...(e.target.checked ? { damage_ability: false } : {}) })} />
                Extra damage of a feature (Sneak Attack, Smite, Hex): no attack roll, added to an attack in combat when you choose
              </label>
              <label className={checkRowClasses}>
                <input type="checkbox" className={checkBoxClasses} checked={attack.proficient} onChange={(e) => update(i, { proficient: e.target.checked })} />
                Proficient
              </label>
              <label className={checkRowClasses}>
                <input type="checkbox" className={checkBoxClasses} checked={attack.damage_ability} onChange={(e) => update(i, { damage_ability: e.target.checked })} />
                Add ability modifier to damage
              </label>
            </div>
            <Button variant="secondary" size="sm" className="self-start" aria-label={`Remove attack ${i + 1}`} onClick={() => remove(i)}>
              Remove attack
            </Button>
          </div>
        );
      })}
      <Button variant="secondary" className="self-start" onClick={add} disabled={form.attacks.length >= MAX_ATTACKS}>
        Add attack
      </Button>
    </Section>
  );
}
