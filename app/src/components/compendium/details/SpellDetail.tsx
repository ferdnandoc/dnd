'use client';

import { useMemo } from 'react';
import type { CompendiumSpellRow } from '@/lib/compendium';
import { describeSpellData } from '@/lib/compendium/detail';
import { CompendiumMarkdown } from '../CompendiumMarkdown';
import { Line, type DetailProps } from './shared';

function cap(s: string | null): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

export function SpellDetail({ spell, onLink }: { spell: CompendiumSpellRow } & DetailProps) {
  const extra = useMemo(() => describeSpellData(spell.data), [spell.data]);
  const level = spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`;
  const components = [spell.verbal && 'V', spell.somatic && 'S', spell.material && 'M'].filter(Boolean).join(', ');
  return (
    <div className="space-y-2 text-sm text-zinc-300">
      <p className="italic text-zinc-400">{[level, cap(spell.school)].filter(Boolean).join(' - ')}</p>
      <div className="space-y-0.5">
        <Line label="Casting Time">{spell.casting_time}</Line>
        <Line label="Range">{spell.range_text}</Line>
        <Line label="Components">
          {components ? `${components}${spell.material_note ? ` (${spell.material_note})` : ''}` : null}
        </Line>
        <Line label="Duration">
          {spell.duration ? `${spell.duration}${spell.concentration ? ' (concentration)' : ''}` : null}
        </Line>
        <Line label="Ritual">{spell.ritual ? 'Yes' : null}</Line>
        <Line label="Classes">{spell.classes.join(', ')}</Line>
        <Line label="Damage types">{spell.damage_types.join(', ')}</Line>
        {extra.fields.map((f) => (
          <Line key={f.label} label={f.label}>
            {f.value}
          </Line>
        ))}
      </div>
      {spell.description && <CompendiumMarkdown source={spell.description} onLink={onLink} />}
      {spell.higher_levels && (
        <div>
          <p className="font-semibold text-zinc-200">Using a Higher-Level Spell Slot</p>
          <CompendiumMarkdown source={spell.higher_levels} onLink={onLink} />
        </div>
      )}
    </div>
  );
}
