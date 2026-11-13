import { NumField, Section, inputClass, labelClass, type SectionProps } from './fields';

export function IdentitySection({
  form,
  set,
  isDm,
  players,
}: Pick<SectionProps, 'form' | 'set'> & { isDm: boolean; players: { user_id: string; display_name: string }[] }) {
  const text = (key: 'name' | 'race' | 'class' | 'background' | 'alignment', label: string) => (
    <label className={labelClass}>
      {label}
      <input value={form[key]} onChange={(e) => set(key, e.target.value)} className={inputClass} />
    </label>
  );
  return (
    <Section title="Identity">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {text('name', 'Name')}
        {text('race', 'Race')}
        {text('class', 'Class')}
        <NumField label="Level" value={form.level} min={1} max={20} onChange={(n) => set('level', n)} />
        {text('background', 'Background')}
        {text('alignment', 'Alignment')}
        {isDm && (
          <label className={labelClass}>
            Owner
            <select
              value={form.owner_user_id}
              onChange={(e) => set('owner_user_id', e.target.value)}
              className={inputClass}
            >
              <option value="">No owner (only the DM sees it)</option>
              {players.map((p) => (
                <option key={p.user_id} value={p.user_id}>
                  {p.display_name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </Section>
  );
}
