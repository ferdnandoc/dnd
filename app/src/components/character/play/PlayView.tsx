'use client';

import { useMemo, useState } from 'react';
import { computeSheet, type SheetInput } from '@/lib/sheet';
import type { CharacterRow } from '@/lib/types';
import type { CharacterPatch } from '@/lib/useCharacter';
import { useCharacterInventory } from '@/lib/useCharacterInventory';
import { useSheetRoller } from '@/lib/useSheetRoller';
import { AbilitiesBlock } from './AbilitiesBlock';
import { AttacksBlock } from './AttacksBlock';
import { CombatBlock } from './CombatBlock';
import { RollToolbar } from './RollToolbar';
import { SkillsBlock } from './SkillsBlock';
import { SpellsBlock } from './SpellsBlock';
import { TextBlock } from './TextBlock';

export function PlayView({
  character,
  campaignId,
  userId,
  save,
}: {
  character: CharacterRow;
  campaignId: string;
  userId: string;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
}) {
  const sheet = useMemo(() => computeSheet(character as unknown as SheetInput), [character]);
  const roller = useSheetRoller(campaignId, character.name);
  const inventory = useCharacterInventory({
    characterId: character.id,
    campaignId,
    userId,
    characterName: character.name,
  });
  const [showMath, setShowMath] = useState(false);
  const common = { sheet, roller, showMath };

  return (
    <div className="flex flex-col gap-4">
      <RollToolbar roller={roller} showMath={showMath} onShowMath={setShowMath} />
      <CombatBlock {...common} character={character} save={save} />
      <div className="grid gap-4 md:grid-cols-2">
        <AbilitiesBlock {...common} />
        <SkillsBlock {...common} />
      </div>
      <AttacksBlock {...common} />
      <SpellsBlock {...common} inventory={inventory} />
      <TextBlock title="Spell notes" text={character.spells} />
      <TextBlock title="Features & Traits" text={character.features_traits} />
      <TextBlock title="Equipment notes" text={character.equipment} />
      <TextBlock title="Proficiencies & Languages" text={character.proficiencies_languages} />
      <TextBlock title="Personality Traits" text={character.personality_traits} />
      <TextBlock title="Ideals" text={character.ideals} />
      <TextBlock title="Bonds" text={character.bonds} />
      <TextBlock title="Flaws" text={character.flaws} />
    </div>
  );
}
