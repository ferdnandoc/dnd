'use client';

import { useMemo, useState } from 'react';
import { computeArmorClass, weaponAttack } from '@/lib/inventory';
import { computeSheet, type SheetInput } from '@/lib/sheet';
import type { CharacterRow } from '@/lib/types';
import type { CharacterPatch } from '@/lib/useCharacter';
import { useCharacterInventory } from '@/lib/useCharacterInventory';
import { useSheetRoller } from '@/lib/useSheetRoller';
import { AbilitiesBlock } from './AbilitiesBlock';
import { ActionsTable } from './ActionsTable';
import { AttacksBlock } from './AttacksBlock';
import { CombatBlock } from './CombatBlock';
import { ConcentrationBlock } from './ConcentrationBlock';
import { EquipmentBlock } from './EquipmentBlock';
import { MacrosBlock } from './MacrosBlock';
import { LevelUpBlock } from './LevelUpBlock';
import { RestBlock } from './RestBlock';
import { RollToolbar } from './RollToolbar';
import { SheetExtras } from './SheetExtras';
import { SkillsBlock } from './SkillsBlock';
import { SpellsBlock } from './SpellsBlock';
import { TextBlock } from './TextBlock';

export function PlayView({
  character,
  campaignId,
  userId,
  save,
  compact = false,
}: {
  character: CharacterRow;
  campaignId: string;
  userId: string;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
  /** Narrow host (the map's side column): blocks stack in one column whatever the window width. */
  compact?: boolean;
}) {
  const sheet = useMemo(() => computeSheet(character as unknown as SheetInput), [character]);
  const roller = useSheetRoller(campaignId, character.name);
  const inventory = useCharacterInventory({
    characterId: character.id,
    campaignId,
    userId,
    characterName: character.name,
  });
  const armorClass = useMemo(
    () =>
      computeArmorClass({
        dexModifier: sheet.abilities.dex.modifier,
        entries: inventory.items,
        adjust: character.armor_class_adjust,
      }),
    [sheet, inventory.items, character.armor_class_adjust],
  );
  const weaponAttacks = useMemo(
    () =>
      inventory.items.flatMap((entry) => {
        const a = weaponAttack(entry, {
          strModifier: sheet.abilities.str.modifier,
          dexModifier: sheet.abilities.dex.modifier,
          proficiencyBonus: sheet.proficiencyBonus.total,
        });
        return a ? [{ id: entry.id, ...a }] : [];
      }),
    [sheet, inventory.items],
  );
  const [showMath, setShowMath] = useState(false);
  const common = { sheet, roller, showMath };

  return (
    <div className="flex flex-col gap-4">
      <RollToolbar roller={roller} showMath={showMath} onShowMath={setShowMath} />
      <CombatBlock {...common} character={character} armorClass={armorClass}
        armorPending={inventory.itemsLoading || inventory.itemsError !== null}
        save={save} />
      <SheetExtras character={character} save={save} />
      <ConcentrationBlock character={character} conSaveBonus={sheet.abilities.con.save.total} save={save} />
      <LevelUpBlock character={character} conMod={sheet.abilities.con.modifier} save={save}
        slots={inventory.slots} setSlotMax={inventory.setSlotMax} />
      <RestBlock
        character={character}
        conMod={sheet.abilities.con.modifier}
        slots={inventory.slots}
        restoreSlots={inventory.restoreSlots}
        save={save}
      />
      <div className={compact ? 'grid gap-4' : 'grid gap-4 md:grid-cols-2'}>
        <AbilitiesBlock {...common} />
        <SkillsBlock {...common} />
      </div>
      <ActionsTable {...common} weaponAttacks={weaponAttacks} inventory={inventory} characterLevel={character.level} />
      <AttacksBlock {...common} weaponAttacks={weaponAttacks} />
      <EquipmentBlock entries={inventory.items} strScore={character.str_score} inventory={inventory} />
      <SpellsBlock {...common} inventory={inventory} className={character.class} level={character.level} concentratingOn={character.concentrating_on} onConcentrate={(spell) => save({ concentrating_on: spell })} />
      <MacrosBlock characterId={character.id} sheet={sheet} roller={roller} level={character.level} />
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
