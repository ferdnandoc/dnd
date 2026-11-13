import { ABILITIES } from '@/lib/dnd';
import { AdjustField, Section, inputClass, labelClass, signed, type SectionProps } from './fields';

export function SpellcastingSection({ form, set, sheet }: SectionProps) {
  const sc = sheet.spellcasting;
  return (
    <Section title="Spellcasting">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className={labelClass}>
          Spellcasting ability
          <select
            value={form.spellcasting_ability}
            onChange={(e) => set('spellcasting_ability', e.target.value)}
            className={inputClass}
          >
            <option value="">None</option>
            {ABILITIES.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <AdjustField
          label="Spell save DC adjustment"
          value={form.spell_save_dc_adjust}
          onChange={(n) => set('spell_save_dc_adjust', n)}
          hint={sc ? `Spell save DC: ${sc.saveDc.total}` : undefined}
        />
        <AdjustField
          label="Spell attack adjustment"
          value={form.spell_attack_adjust}
          onChange={(n) => set('spell_attack_adjust', n)}
          hint={sc ? `Spell attack: ${signed(sc.attack.total)}` : undefined}
        />
      </div>
      <label className={labelClass}>
        Known/Prepared Spells
        <textarea value={form.spells} onChange={(e) => set('spells', e.target.value)} rows={4} className={inputClass} />
      </label>
    </Section>
  );
}
