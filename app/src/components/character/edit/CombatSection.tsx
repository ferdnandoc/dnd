import { AdjustField, NumField, Section, TextField, signed, type SectionProps } from './fields';

export function CombatSection({ form, set, sheet }: SectionProps) {
  return (
    <Section title="Combat">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <NumField label="Speed" value={form.speed} min={0} max={999} onChange={(n) => set('speed', n)} />
        <NumField label="Max HP" value={form.hit_points_max} min={0} max={9999} onChange={(n) => set('hit_points_max', n)} />
        <TextField label="Hit Dice" value={form.hit_dice} onChange={(v) => set('hit_dice', v)} placeholder="e.g. 3d8" />
        <AdjustField
          label="Armor class adjustment"
          value={form.armor_class_adjust}
          onChange={(n) => set('armor_class_adjust', n)}
          hint="Added to the armor class computed from equipped items."
        />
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
