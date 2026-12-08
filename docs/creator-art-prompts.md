# Prompts de imagens do criador

Prompts para gerar os retratos do criador de personagens, fora do app. Cada imagem vai em `app/public/creator-art/<categoria>/<arquivo>.webp`.

## Estilo comum

Cole esta linha no começo de todo prompt, seguida da descrição do assunto:

```
painted fantasy portrait, waist-up, single figure, neutral dark background, soft rim light, no text, no logo, 4:5, 480x600
```

## Classes (`class/`)

| arquivo | subject prompt |
| --- | --- |
| artificer.webp | inventor in a leather apron with brass goggles, a small clockwork device in one hand, tool-covered belt |
| barbarian.webp | broad-shouldered warrior with war paint and fur mantle, holding a heavy axe, fierce shout |
| bard.webp | charming musician with a lute and a feathered cap, playful smile, flowing colorful scarf |
| cleric.webp | robed priest holding a glowing holy symbol, warm light on the face, mail under the robe |
| druid.webp | woodland hermit with antler crown and a gnarled staff, leaves and vines in the hair |
| fighter.webp | veteran soldier in worn plate armor, sword and shield at rest, steady gaze |
| monk.webp | shaven-headed martial artist in simple wraps, calm focused expression, hands raised in a ready stance |
| paladin.webp | knight in gleaming armor with a radiant sigil on the chest, sword planted before them, noble gaze |
| ranger.webp | hooded archer in forest greens with a longbow over the shoulder, keen eyes, trail dust on the cloak |
| rogue.webp | sly thief in a dark hood with a dagger half-hidden, smirk, lockpicks on a bandolier |
| sorcerer.webp | young caster with crackling arcane energy around the hands, wild hair, confident grin |
| warlock.webp | pale figure in dark robes with eerie glowing eyes, a shadowy patron looming faintly behind |
| wizard.webp | aged scholar in star-patterned robes holding a spellbook and a glowing orb, pointed hat |

## Espécies (`species/`)

| arquivo | subject prompt |
| --- | --- |
| aarakocra.webp | bird-folk with feathered arms and a hooked beak, bright plumage, wind-swept crest |
| aasimar.webp | human with faint golden glow, luminous eyes, soft halo of light |
| bugbear.webp | large hairy goblinoid with long arms and a shaggy brow, wary grin |
| centaur.webp | horse-bodied hunter seen from the waist up, braided mane, spear in hand |
| changeling.webp | pale shapeshifter with blank features mid-shift, two faces blending |
| custom-lineage.webp | mysterious traveler with mixed traits, an unfamiliar crest, curious expression |
| deep-gnome.webp | small gray-skinned gnome with stone-colored hair, large dark eyes, gem-studded vest |
| dhampir.webp | elegant pale half-vampire with subtle fangs and dark eyes, high collar |
| dragonborn.webp | scaled dragon-headed humanoid with a proud ridge and metal-toned scales |
| duergar.webp | gray-skinned underground dwarf with a stern face, iron helm, soot-streaked beard |
| dwarf.webp | stocky bearded mountain dweller with braided beard and a smith's apron |
| eladrin.webp | graceful fey elf with seasonal-colored hair and a faint shimmer, ornate circlet |
| elf.webp | slender long-eared woodland elf with sharp eyes, silver hair, light leather clothing |
| fairy.webp | tiny winged fey with glittering wings and flower petals in the hair, mischievous smile |
| firbolg.webp | gentle giant with bluish skin and a large nose, mossy cloak, flowers in the beard |
| genasi.webp | elemental-touched human with wisps of flame, water or stone along the skin |
| githyanki.webp | gaunt yellow-skinned warrior with a topknot and ornate silver armor, cold stare |
| githzerai.webp | lean gray-robed ascetic with a shaved head, serene intense gaze |
| gnome.webp | small cheerful inventor with wild hair, oversized spectacles, bright eyes |
| goblin.webp | small green-skinned scrapper with big pointed ears and a sharp-toothed grin |
| goliath.webp | towering gray-skinned athlete with tribal skin patterns, bald head, powerful build |
| halfling.webp | small cheerful traveler with curly hair, a cozy vest and a walking stick |
| harengon.webp | rabbit-eared humanoid with soft fur, alert expression, lucky charm on a cord |
| hexblood.webp | pale figure with a hag's mark, one eye eerie green, tangled hair, a faint curse mist |
| hobgoblin.webp | disciplined red-skinned soldier in segmented armor, stern military bearing |
| human.webp | ordinary adventurer of mixed features with determined eyes and travel-worn clothes |
| kender.webp | small nimble wanderer with a topknot, many pouches, curious innocent grin |
| kenku.webp | crow-headed humanoid with black feathers, ragged hooded cloak, tilted head |
| kobold.webp | small reptilian humanoid with rust-colored scales, little horns, crafty smile |
| lizardfolk.webp | scaled reptilian with a long snout, bone and feather ornaments, calm stare |
| lupin.webp | wolf-featured humanoid with gray fur, amber eyes and a rugged scarf |
| minotaur.webp | bull-headed brute with curved horns, a ringed nose and a heavy chest |
| orc.webp | green-gray tusked warrior with a scarred brow, braided hair, fierce pride |
| reborn.webp | pale figure with faint stitched scars and glowing eyes, a quiet haunted look |
| satyr.webp | goat-horned fey with curly hair, pipes at the belt, a roguish smile |
| sea-elf.webp | blue-skinned elf with fin-like ears, pearl jewelry, wet hair drifting |
| shadar-kai.webp | ashen-skinned elf with dark tattoos, black hair, chains and thorn jewelry |
| shifter.webp | lean beast-touched humanoid with feral eyes, tousled hair, claw-like nails |
| tabaxi.webp | feline humanoid with spotted fur, slit-pupil eyes, long tail curling at the side |
| tiefling.webp | horned human-like figure with colored skin, small fangs, a tail curling into view |
| tortle.webp | turtle-like humanoid with a thick shell on the back, wise old eyes, walking staff |
| triton.webp | sea-dweller with blue-green skin, fins, coral and shell ornaments |
| verdan.webp | green-skinned small humanoid with a gentle face, slightly otherworldly eyes |
| yuan-ti.webp | serpent-featured humanoid with scaled skin, slit eyes, a faint forked tongue |

Depois de copiar as imagens, rode `npm run creator-art:index` em `app/`.
