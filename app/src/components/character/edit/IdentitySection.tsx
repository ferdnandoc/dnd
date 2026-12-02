import { Combobox } from '@/components/ui/Combobox';
import { Field } from '@/components/ui/Field';
import type { PickLists } from '@/lib/characterOptions';
import { selectClasses } from '@/components/ui/styles';
import { NumField, Section, TextField, type SectionProps } from './fields';

export function IdentitySection({
  form,
  set,
  isDm,
  players,
  errors,
  lists,
}: Pick<SectionProps, 'form' | 'set'> & {
  isDm: boolean;
  players: { user_id: string; display_name: string }[];
  errors: { name: string | null; level: string | null };
  lists: PickLists;
}) {
  const pick = (key: 'race' | 'class' | 'background' | 'alignment', label: string) => (
    <Combobox label={label} value={form[key]} onChange={(v) => set(key, v)} options={lists[key]} />
  );
  return (
    <Section title="Identity">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <TextField label="Name" value={form.name} onChange={(v) => set('name', v)} error={errors.name} maxLength={80} />
        {pick('race', 'Race')}
        {pick('class', 'Class')}
        <NumField label="Level" value={form.level} min={1} max={20} onChange={(n) => set('level', n)} error={errors.level} />
        {pick('background', 'Background')}
        {pick('alignment', 'Alignment')}
        {isDm && (
          <Field label="Player" hint="Who owns this sheet. Without a player only you can see it.">
            {(p) => (
              <select {...p} value={form.owner_user_id} onChange={(e) => set('owner_user_id', e.target.value)} className={selectClasses}>
                <option value="">No player yet</option>
                {players.map((pl) => (
                  <option key={pl.user_id} value={pl.user_id}>
                    {pl.display_name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
      </div>
    </Section>
  );
}
