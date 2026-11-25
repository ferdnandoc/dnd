import { Section, inputClass, labelClass, type SectionProps } from './fields';

const TEXTS = [
  ['proficiencies_languages', 'Proficiencies & Languages', 2],
  ['equipment', 'Equipment notes', 4],
  ['features_traits', 'Features & Traits', 4],
  ['personality_traits', 'Personality Traits', 3],
  ['ideals', 'Ideals', 3],
  ['bonds', 'Bonds', 3],
  ['flaws', 'Flaws', 3],
] as const;

export function TextsSection({ form, set }: Pick<SectionProps, 'form' | 'set'>) {
  return (
    <Section title="Notes">
      {TEXTS.map(([key, label, rows]) => (
        <label key={key} className={labelClass}>
          {label}
          <textarea value={form[key]} onChange={(e) => set(key, e.target.value)} rows={rows} className={inputClass} />
        </label>
      ))}
    </Section>
  );
}
