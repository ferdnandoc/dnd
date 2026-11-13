import { AdjustField, NumField, Section, inputClass, labelClass, signed, type SectionProps } from './fields';

export function CombatSection({ form, set, sheet }: SectionProps) {
  return (
    <Section title="Combat">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className={labelClass}>
          Armor Class
          <input
            type="number"
            min={0}
            max={99}
            value={form.armor_class ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              const n = Math.trunc(Number(raw));
              set('armor_class', raw === '' || !Number.isFinite(n) ? null : Math.min(99, Math.max(0, n)));
            }}
            className={inputClass}
          />
        </label>
        <NumField label="Speed" value={form.speed} min={0} max={999} onChange={(n) => set('speed', n)} />
        <NumField label="Max HP" value={form.hit_points_max} min={0} max={9999} onChange={(n) => set('hit_points_max', n)} />
        <label className={labelClass}>
          Hit Dice
          <input
            value={form.hit_dice}
            onChange={(e) => set('hit_dice', e.target.value)}
            placeholder="e.g. 3d8"
            className={inputClass}
          />
        </label>
        <AdjustField
          label="Initiative adjustment"
          value={form.initiative_bonus}
          onChange={(n) => set('initiative_bonus', n)}
          hint={`Initiative: ${signed(sheet.initiative.total)}`}
        />
        <AdjustField
          label="Proficiency bonus adjustment"
          value={form.proficiency_bonus_adjust}
          onChange={(n) => set('proficiency_bonus_adjust', n)}
          hint={`Proficiency bonus: ${signed(sheet.proficiencyBonus.total)}`}
        />
      </div>
    </Section>
  );
}
