# Modelos de cadastro do compêndio

Modelos (templates) para padronizar o conteúdo que entra no compêndio do VTT, para criar personagens e jogar campanhas de D&D 5.5e (SRD 5.2). Cada tipo tem um arquivo `.json` de exemplo preenchido, com TODOS os campos.

Estado de cada arquivo:

| Arquivo | Estado | Tabela |
|---|---|---|
| `monster.json` | existe, validado | `compendium_monsters` |
| `spell.json` | existe, validado | `compendium_spells` |
| `item.json` | existe, validado (arma, armadura, item mágico) | `compendium_items` |
| `class.json`, `subclass.json`, `species.json`, `background.json`, `feat.json`, `character-option.json`, `class-option.json`, `language.json` | existem, validados (formato plano final) | `compendium_entries` |
| `condition.json`, `disease.json`, `action.json`, `hazard.json`, `trap.json` | existem, validados (formato plano final) | `compendium_entries` |
| `skill.json` | SUBSTITUÍDO: perícias continuam em `app/src/lib/dnd.ts`; fica só como referência | nenhuma |
| `object.json`, `vehicle.json`, `item-property.json`, `table.json`, `deck.json` | existem, validados (formato plano final) | `compendium_entries` |
| `deity.json`, `cult.json`, `boon.json`, `gift.json`, `bastion-facility.json`, `psionic.json` | existem, validados; exemplos homebrew escritos do zero (slugs `homebrew_...`) | `compendium_entries` |
| (apagados na E2) `tool.json`, `weapon-mastery.json`, `rollable-table.json` | ferramenta é item `category: tools` com `data.tool`; maestria é `item-property` com `property_kind: mastery`; tabela rolável é `table` | `compendium_items` e `compendium_entries` |
| `encounter-template.json`, `journal-page.json` | PROPOSTA, ficam para o 5.6 (não são compêndio global) | nenhuma |

Os schemas de validação ficam em `app/src/lib/compendium/schemas/` e são a referência do formato: os modelos de monstro, magia e item e todo o seed passam neles (testes em `app/src/lib/compendium/`). O importador do painel valida cada registro com esses mesmos schemas antes de gravar (ver "Como usar").

Os três primeiros e as oito categorias de personagem (classe, subclasse, espécie, antecedente, talento, opção de criação, opção de classe e idioma) e as de regras e mundo já com schema (condição, doença, ação, perigo, armadilha, objeto, veículo, propriedade de item, tabela, baralho, deidade, culto, dádiva, recompensa, bastião e psiônico) são aceitos pelo painel `/admin/compendium`. Todas as 24 categorias da tabela genérica têm schema registrado; uma categoria sem schema seria recusada com `Category not supported yet`.

## Como usar

1. Copie o `.json` do tipo, apague o que não precisa e preencha. O arquivo pode ser um array de registros, `{"monsters": [...]}`, `{"spells": [...]}`, `{"items": [...]}` ou `{"pack": "<slug>", "entries": [...]}` com categorias misturadas (cada registro leva `category` ou `kind`; sem isso vale a `Default category` escolhida no formulário).
2. Entre em `/admin/compendium` como administrador do site (só ele importa). Em `Pack`, escolha o pacote de destino (o padrão é o SRD 5.2.1). O pacote decide quem lê o conteúdo e qual prefixo de slug vale. Para um livro que você possui, crie antes um pacote `personal-copy` em `New pack` (prefixo obrigatório, nunca público) e ligue-o às campanhas que podem lê-lo.
3. Cole o JSON ou envie o arquivo e clique em `Preview`. Nada é gravado nesse passo. A prévia mostra `N new, N updates, N unchanged, N invalid, N conflicts, N warnings` e, abaixo, as 50 primeiras mensagens por registro (`#n`, categoria, slug, status, mensagem). `Copy full report` copia o relatório completo em JSON.
4. Leitura do resultado:
   - `new` e `update` serão gravados; `unchanged` já está igual no banco e é pulado.
   - `invalid` tem erro de formato (campo desconhecido, valor fora da regra, nome ausente, slug duplicado no arquivo, slug sem o prefixo do pacote). Registro inválido nunca é gravado.
   - `conflict`: o slug já existe em OUTRO pacote. Fica de fora, a menos que você marque `Move entries between packs`; então vira `update` e a linha troca de pacote.
   - `warnings`: possível duplicata (mesmo nome e edição com slug diferente) e referência a slug que não existe (em `relations`). Aviso não impede a gravação.
5. Clique em `Import N entries`. A gravação é por partes de até 200 registros, uma após a outra, com barra de progresso. Se uma parte falhar, a importação para e a tela diz em qual parte e quantas entradas já foram salvas; corrigir o arquivo e importar de novo é seguro (a importação é upsert por `slug`: rodar de novo atualiza, não duplica). Mudar o texto, o pacote ou a categoria descarta a prévia.
6. Limites: 10 MB e 5000 registros por arquivo (divida arquivos maiores). Monstros e itens do SRD cabem em um arquivo cada.
7. Se faltar `slug`, o importador gera a partir do nome (`slugify`) com o prefixo do pacote; um slug explícito é mantido como veio. `created_by` é preenchido pelo importador.
8. `Export JSON` (em cada pacote) baixa uma categoria do pacote como `{"pack": "<slug>", "entries": [...]}`, no mesmo formato que o importador lê. Pacote `personal-copy` ou `other` exporta com o aviso `Private content. Do not commit this file.`: esse arquivo é conteúdo privado e NUNCA entra no repositório.
9. Os arquivos em `app/supabase/seed-data/` (`monsters.json`, `spells.json`, `items.json`) são o catálogo SRD completo no mesmo formato; veja neles exemplos reais.

## Regras de slug

- kebab-case ASCII: `[a-z0-9-]`, sem acento, sem espaço, sem maiúscula. Itens usam também o prefixo `srd_` (veja abaixo).
- Único por tabela (coluna `slug` unique) e ESTÁVEL: a ficha guarda o slug (`character_items.item_slug`, `character_spells.spell_slug`). Renomear um slug orfana as fichas. Para corrigir um nome, mude `name` e mantenha o `slug`.
- Idioma: o seed e o parser atuais usam nomes e slugs em INGLÊS (`fireball`, `goblin-warrior`, `srd_longsword`). Siga isso. Nome em português, se vier, fica em `data` (ex.: `"data": {"name_pt": "Bola de Fogo"}`), decisão pendente (ver lacunas).
- Prefixo por tabela, como está no seed: monstros e magias sem prefixo (`fireball`); itens SRD com `srd_` (`srd_longsword`) porque a migração `20261115120000_compendium_items_dedupe.sql` manteve as linhas `srd_`. Homebrew proposto: prefixo `homebrew_` (ex.: `homebrew_lantern-of-embers`) para nunca colidir com SRD futuro. Tipos novos: sem prefixo para SRD, `homebrew_` para homebrew.
- Referência cruzada sempre por slug (classe `fighter`, subclasse `fighter-champion`, item `srd_chain-mail`).

## Campo source

- Valores aceitos: `"SRD 5.2 (CC-BY-4.0)"` para conteúdo do SRD 5.2, ou `"homebrew"` para conteúdo inventado por vocês. É o padrão do seed e o default da coluna é `homebrew`.
- NUNCA cadastrar texto de livro comercial (Player's Handbook, Monster Manual, Xanathar etc.). O que não está no SRD 5.2 só entra se for inventado ou reescrito do zero com suas próprias palavras. Em caso de dúvida, é homebrew ou fica de fora.
- Conteúdo SRD exige atribuição CC-BY-4.0 (a Wizards of the Coast como autora do SRD 5.2). A atribuição deve estar visível em algum lugar do app/site; hoje é a string do campo `source`.
- Texto SRD resumido nos exemplos dos tipos novos está marcado "(resumido)": ao cadastrar de verdade, copie do SRD 5.2 ou reescreva por completo.

## Convenções

- Magia: `level` 0 = truque (cantrip). `school` em minúsculas (`evocation`). `casting_time` no seed: `action`, `bonus-action`, `reaction`, `1minute`, `10minutes`, `1hour`. `range_text` texto livre (`150 feet`, `Self`, `Touch`). `duration` texto (`instantaneous`, `1 minute`). `classes` com inicial maiúscula (`Wizard`; é o que `searchSpells` filtra, vide `SPELL_CLASSES`). `damage_types` minúsculas. Componentes: `verbal`, `somatic`, `material` booleanos e `material_note` só quando `material` for true. Para a ficha sugerir rolagens (`suggestSpellRolls` em `spells.ts`), escreva o dano na descrição como `8d6 Fire damage` (dados + tipo + "damage") e o escalonamento em `higher_levels` como `increases by 1d6 for each spell slot level above 3`.
- Monstro: `challenge_rating` é TEXTO (`"1/4"`, `"10"`) e `challenge_rating_decimal` o número (`0.25`, `10`) usado em ordenação e filtros; sempre preencha os dois. `size` só: `tiny, small, medium, large, huge, gargantuan` (check constraint; é o que define o tamanho do token). `creature_type` minúsculo (`fey`). `alignment` minúsculo (`chaotic neutral`, `unaligned`). `speed`, `senses`, `skills`, `saving_throws` são objetos de números (`saving_throws` só as salvaguardas proficientes, `{"dex": 3}` e o valor é o bônus total). `senses.passive_perception` deve estar presente. Listas de resistência/imunidade são `text[]` em minúsculas. Cada traço/ação é `{name, desc}`.
- Item: `category` livre, mas use as do seed: `weapon, armor, shield, adventuring-gear, tools, ammunition, trade-good, poison, potion, ring, rod, staff, wand, scroll, wondrous-item, mount, equipment-pack, spellcasting-focus, waterborne-vehicle, land-vehicle`. `shield` é categoria própria (a CA do escudo é +2 fixo no código, sem `armor_detail`). `rarity` nulo para item mundano; para mágico use `common, uncommon, rare, very-rare, legendary, artifact`. `cost_gp` em peças de ouro (prata = 0.1). `weight_lb` em libras.
- `weapon_detail` (obrigatório se `category = weapon`, exceto consumíveis arremessáveis): `damage_dice` (`1d8`), `damage_type` minúsculo, `properties` array de textos (`Versatile (1d10)`, `Finesse`, `Thrown (range 20/60)`), `is_simple`, `is_martial`. O código da ficha lê `damage_dice`, `damage_type`, `properties`.
- `armor_detail` (obrigatório se `category = armor`): `category` (`light`, `medium`, `heavy`), `ac_base`, `ac_display`, `ac_add_dexmod` (bool), `ac_cap_dexmod` (número ou null; medium usa 2 se null), `grants_stealth_disadvantage`, `strength_score_required`. O cálculo de CA da ficha usa `category`, `ac_base`, `ac_add_dexmod`, `ac_cap_dexmod`.
- Item mágico: use `item.json` com `rarity`, `requires_attunement: true/false` e a descrição; o exemplo `homebrew_lantern-of-embers` mostra. Por isso não há `magic-item.json` separado. `rarity` só vale com `category` mágica (`wondrous-item`, `potion`, `ring`, `rod`, `scroll`, `staff`, `wand`) ou `weapon`, `armor`, `shield`. Campos estruturados opcionais em `data.magic`: `bonus` (1, 2 ou 3), `charges` (`{max, recharge: dawn|dusk|short|long|none, recharge_dice?}`), `attunement_requirement`, `spells` (`[{slug, charges?, level?}]`), `cursed`, `sentient`, `variant_of` (slug), `consumable`. Ferramenta: item `category: tools` com `data.tool` (`{ability?, utilize_md?, craft?: [slug]}`). `weapon_detail.mastery` é o slug de uma maestria (`item-property`) e `weapon_detail.range` pode ser `{normal, long}` em pés.
- Magia: `data` aceita qualquer chave, e valida quando presentes `area` (`{shape: cone|cube|cylinder|emanation|line|sphere, size_ft}`), `save_ability`, `attack` (`melee` ou `ranged`), `damage` (`[{dice, type}]`) e `scaling` (`{kind: cantrip|slot, dice}`).
- Atributos sempre pela chave de 3 letras minúsculas: `str, dex, con, int, wis, cha`. Perícias pela chave de `SKILLS` em `app/src/lib/dnd.ts` (`animal_handling`, `sleight_of_hand`, com underscore).
- Dados: sempre `NdM` ou `NdM+K` sem espaços nos campos estruturados (`1d6+2`). Nos textos `desc`, copie como no stat block.
- Textos: Markdown simples, sem HTML. Links para outras entradas do compêndio no diário: `[[Nome]]`.
- JSON: UTF-8, aspas duplas, sem comentários, sem vírgula final. Números como números, `null` para vazio (não `""`).
- Categorias de personagem (formato plano, `.strict()`): campo desconhecido é erro; o que não tem campo próprio vai em `extra`. Classe tem `progression` com 20 itens (níveis 1 a 20 em ordem, `proficiency_bonus` = `2 + floor((nível - 1) / 4)`) e toda chave de `progression[].features` existe em `features`. Subclasse: `class_slug` e features com `level`. Antecedente 2024: 3 `ability_score_options` distintos, `origin_feat_slug` e 2 perícias; 2014: `feature` e `skill_proficiencies`. Talento: `feat_category` (`origin`, `general`, `fighting-style`, `epic-boon`; 2014 só `general`). Idioma: `language_rarity` (`standard`, `rare`, `secret`). Opção de criação: `option_kind` e `features` ou `rules_md`. Opção de classe: `option_kind`, `class_slugs` e `benefits`. Escolhas usam `type: 'asi-or-feat'` e `filter: {kind, subtype}`; perícias pela chave de `SKILLS` (`animal_handling`).
- `data` (jsonb) recebe qualquer campo que ainda não tem coluna; mantenha `{}` se não houver.

## Checklist de validação (antes de importar)

O importador aplica os schemas estritos e mostra o erro de cada registro na prévia. Este checklist é o que a prévia NÃO sabe conferir:

1. O texto vem do SRD 5.2.1 ou é seu (homebrew escrito do zero). Texto de livro comercial só entra num pacote `personal-copy`, no seu banco, nunca no repositório.
2. `source` descreve a origem (`"SRD 5.2 (CC-BY-4.0)"` para o SRD, `"homebrew"` para o grupo) e o pacote escolhido é o certo para essa origem.
3. Monstro: `xp` e `proficiency_bonus` coerentes com o CR. Magia: se `concentration` é true, `duration` começa com "Concentration" ou equivalente. Item: arma tem `weapon_detail`, armadura tem `armor_detail`, escudo tem `category: "shield"`.
4. Importe primeiro um lote de 1 a 3 registros, abra no compêndio e na ficha (adicionar ao inventário, magia na ficha), depois importe o resto.

## Campos dos tipos que já existem

Todos têm também `id`, `created_by`, `created_at`, `updated_at` (automáticos, não preencher).

**monster** (`compendium_monsters`): `slug*`, `name*`, `size` (default `medium`), `creature_type`, `creature_subtype`, `alignment`, `armor_class`, `armor_detail` (texto: `natural armor`), `hit_points`, `hit_dice` (`3d6`, `20d10 + 40`), `speed` (`walk, fly, swim, climb, burrow, crawl, hover`), `str_score ... cha_score`, `saving_throws`, `skills`, `damage_vulnerabilities`, `damage_resistances`, `damage_immunities`, `condition_immunities`, `senses`, `languages` (texto), `challenge_rating`, `challenge_rating_decimal`, `xp`, `proficiency_bonus`, `traits`, `actions`, `bonus_actions`, `reactions`, `legendary_actions` (cada um array de `{name, desc}`), `description`, `source`, `data`. (* = obrigatório; o resto tem default ou aceita null.)

Os objetos de ação em `monster.json` trazem campos ESTRUTURADOS EXTRAS (`kind, attack_type, attack_bonus, reach_ft, range_ft, damage[], save_ability, save_dc, on_success`). Eles cabem porque as ações são jsonb e a interface hoje só mostra `name` e `desc`; ainda NÃO há código que leia esses campos (ver lacunas). Podem ser omitidos sem prejuízo.

**spell** (`compendium_spells`): `slug*`, `name*`, `level`, `school`, `casting_time`, `range_text`, `ritual`, `verbal`, `somatic`, `material`, `material_note`, `concentration`, `duration`, `classes`, `damage_types`, `description`, `higher_levels`, `source`, `data`.

**item** (`compendium_items`): `slug*`, `name*`, `category`, `rarity`, `cost_gp`, `weight_lb`, `requires_attunement`, `description`, `weapon_detail`, `armor_detail`, `source`, `data`.

## Qual template alimenta qual parte da ficha e do jogo

| Template | Onde aparece / quem usa |
|---|---|
| monster | Compêndio, iniciativa e tokens do tabuleiro (tamanho do token via `size`), futuramente ataques do monstro no chat |
| spell | Compêndio, `character_spells.spell_slug`, espaços de magia, sugestão de rolagem de dano (`spells.ts`) |
| item | Compêndio, `character_items.item_slug`, inventário, CA calculada (`armor_detail`, escudo), ataques de arma (`weapon_detail`), peso |
| species (proposta) | Criador de personagem: deslocamento, sentidos, traços, idiomas; `characters.race` |
| background (proposta) | Criador: perícias, ferramentas, talento de origem, equipamento inicial, +atributos; `characters.background` |
| class (proposta) | Criador e subida de nível: dado de vida, salvaguardas (`saving_throw_proficiencies`), perícias, proficiência, conjuração (`spellcasting_ability`, espaços), bônus de proficiência por nível; `characters.class` |
| subclass (proposta) | Escolha no nível de subclasse, features da ficha |
| feat (proposta) | Escolhas de talento/ASI na subida de nível e antecedente; efeitos no cálculo da ficha |
| condition (proposta) | Condições em tokens e na ficha, modificadores de ataque |
| skill, language, tool (propostas) | Validar chaves de perícia, listas de idiomas e proficiências em ferramentas |
| item-property | Propriedades de arma e maestrias (`weapon_detail.mastery` aponta o slug) |
| encounter-template (proposta) | Montagem de encontros do mestre, iniciativa em lote |
| table | Tabelas roláveis e de referência (roadmap 5.6, motor de dados 5.1) |
| journal-page (proposta) | Diário e handouts por campanha (roadmap 5.6) |

## Tipos novos (PROPOSTA, ainda sem tabela)

Padrão comum das tabelas propostas, igual ao das existentes: `id uuid pk default gen_random_uuid()`, `slug text not null unique`, `name text not null`, colunas filtráveis tipadas, `description text`, `source text not null default 'homebrew'`, `data jsonb not null default '{}'`, `created_by uuid references profiles(id)`, `created_at`, `updated_at`. RLS habilitado com `create policy "members can read X" ... for select to authenticated using (true)` e `create policy "site admin manages X" ... for all to authenticated using (public.is_site_admin()) with check (public.is_site_admin())`. O importador em massa serve sem mudança se acrescentar o tipo em `COMPENDIUM_TABLE`. Os JSONs de exemplo mostram o formato alvo; os nomes de chaves de efeitos (`effects[]`) são sugestão a validar quando o motor da ficha existir.

Referência pela ficha: sempre por slug em texto, sem FK (como `item_slug` e `spell_slug` hoje), para a ficha sobreviver a reimportações. Sugestão de colunas novas em `characters`: `species_slug`, `background_slug`, `class_slug`, `subclass_slug` (os campos de texto `race`, `class`, `background` continuam como exibição e para fichas antigas), e uma tabela `character_feats(character_id, feat_slug, source_kind, level_taken)` e `character_level_choices(character_id, level, choice_id, value jsonb)` para o histórico de escolhas por nível.

### species (`compendium_species`)
Colunas: `slug, name, creature_type text default 'humanoid', size_options text[]` (valores de `CreatureSize`), `speed jsonb` (`{walk, fly, swim, climb}`), `languages jsonb` (`{fixed: [slugs], choose: n}`), `traits jsonb` (`[{key, name, desc, effects[]}]`), `lineage_options jsonb` (para espécies com escolha, ex.: linhagem; lista com os mesmos campos de `traits`), `description, source, data`. Ficha: ao escolher espécie copia `speed.walk` para `characters.speed`, traços para `features_traits` e idiomas para `proficiencies_languages`.

### background (`compendium_backgrounds`)
Colunas: `slug, name, ability_score_options text[]` (3 atributos), `ability_score_rule text`, `origin_feat_slug text` (feat), `skill_proficiencies text[]` (chaves de perícia), `tool_proficiencies jsonb` (`[{slug}]` ou `[{choose: n, from: [...]}]`), `language_choices int`, `starting_equipment jsonb` (opções A/B: `[{option, items:[{slug, quantity}], gold_gp}]`), `description, source, data`. Ficha: preenche `skill_proficiencies`, atributos, inventário (`character_items`) e talento de origem.

### class (`compendium_classes`)
Colunas: `slug, name, hit_die int` (6, 8, 10, 12), `primary_abilities text[]`, `saving_throw_proficiencies text[]` (2 atributos, vai direto para `characters.saving_throw_proficiencies`), `skill_choices jsonb` (`{count, from}`), `armor_proficiencies text[]`, `weapon_proficiencies text[]`, `tool_proficiencies jsonb`, `starting_equipment jsonb` (igual ao antecedente), `spellcasting jsonb` (null para não conjuradores), `subclass_level int`, `subclass_slugs text[]`, `progression jsonb` (array de 20 entradas), `features jsonb` (`[{key, name, level, desc, uses?, effects?}]`), `description, source, data`.

- `progression[]`: `{level, proficiency_bonus, features: [keys], columns: {...colunas específicas da classe, ex.: second_wind_uses, rages, sneak_attack_dice}, choices: [{id, type, count, category?, from?}]}`. `choices.type` pode ser: `skill`, `feat`, `asi_or_feat`, `subclass`, `weapon-mastery`, `spell`, `cantrip`, `expertise`, `language`. É a fonte do assistente de subir de nível ("Subir de nível com as escolhas daquele nível", roadmap 5.5).
- `spellcasting` (exemplo para conjurador): `{"ability": "int", "kind": "prepared", "ritual_casting": true, "focus": "arcane", "spell_list": "Wizard", "cantrips_known": [3,3,3,4,4,4,4,4,4,5,5,5,5,5,5,5,5,5,5,5], "prepared_spells": [4,5,6,7,9,10,11,12,14,15,16,16,17,18,19,21,22,23,24,25], "slots": {"1": [2,3,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4], "2": [0,0,2,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3]}}` (`slots` por nível de magia, array de 20 posições indexado por nível de personagem; os números acima são ilustrativos de formato, confira no SRD). `spell_list` é o valor de `compendium_spells.classes`. Isso alimenta `spellcasting_ability` e `set_spell_slot_max` da ficha.
- O exemplo `class.json` é o Fighter completo nos 20 níveis, com a tabela escrita de memória do SRD 5.2 e DEVE ser conferida com o SRD antes de virar dado oficial. Só duas features têm texto como amostra.

### subclass (`compendium_subclasses`)
Colunas: `slug, name, class_slug text not null` (indexado), `features jsonb` (como em class, cada uma com `level`; pode ter `choices` e `effects`), `granted_spells jsonb` (`[{level, spell_slugs}]` para magias sempre preparadas), `description, source, data`. Ficha: guarda `subclass_slug`; as features por nível vêm daqui e das de `class`.

### feat (`compendium_feats`)
Colunas: `slug, name, category text` (`origin, general, fighting-style, epic-boon`), `prerequisite text` e opcional `prerequisite_rule jsonb` (`{level: 4, ability: {str: 13}}`), `min_level int`, `repeatable bool`, `ability_score_increase jsonb` (null ou `{"options": ["str","dex"], "amount": 1, "max": 20}`), `benefits jsonb` (`[{name, desc, effects?}]`), `description, source, data`. Ficha: `character_feats.feat_slug`.

### condition (`compendium_conditions`)
Colunas: `slug, name, kind text` (`condition`, `status`, `exhaustion-like`), `effects_text text[]` (regras em frases), `effects jsonb` (estruturado: `attack_roll_modifier`, `speed_multiplier`, `incapacitated` etc.), `ends text`, `icon text`, `source, data`. Uso: condições em tokens (hoje texto livre) e modificador automático em rolagens.

### skill / language / tool / weapon-mastery (referência, tabelas pequenas)
- `compendium_skills`: `slug, key` (chave de `SKILLS`), `name, ability` (`str..cha`), `description`. Hoje a lista está fixa em `dnd.ts`; tabela só se quiserem homebrew de perícia. Pode permanecer em código (ver lacunas).
- `compendium_languages`: `slug, name, rarity` (`standard, rare, secret`), `script, typical_speakers`.
- `compendium_tools`: `slug, name, tool_type, ability, item_slug` (liga ao item `srd_...` do inventário), `uses jsonb` (`[{action, dc}]`).
- `compendium_weapon_masteries`: `slug, name, desc, save jsonb, applies_to_weapon_slugs text[]`. Uma alternativa mais enxuta é pôr `mastery: "topple"` dentro de `weapon_detail` dos itens e ter só a tabela dos textos.

### encounter-template (`compendium_encounter_templates`)
Colunas: `slug, name, party_level_min, party_level_max, party_size, difficulty` (`low, moderate, high`), `environment text[]`, `monsters jsonb` (`[{monster_slug, count, role}]`), `xp_total int`, `map_hint, tactics, source, data`. Alimenta o botão "criar tokens e iniciativa em lote" do mestre.

### table (era `rollable-table`; hoje categoria `table` de `compendium_entries`, ver `table.json`)
Campos: `table_kind` (`random` ou `reference`), `dice` (`1dN` de 1d2 a 1d100 ou `2d6`; só na `random`), `entries` (`[{min, max, text, cells?, ref?}]`; na `random`, intervalos sem lacuna nem sobreposição cobrindo todos os resultados do dado; na `reference`, linhas sem `min` e `max`), `columns` e `roll_label` opcionais, `tags`, `source`. Roda no motor de dados do roadmap 5.1.

### journal-page (`journal_pages`)
DIFERENTE das demais: é dado por campanha, não compêndio global. Colunas: `id, campaign_id uuid not null references campaigns, slug` (único por campanha), `title, page_type` (`handout`, `session-note`, `lore`), `visibility` (`gm_only`, `shared`, `all`), `shared_with_user_ids uuid[]`, `session_date date`, `body_md text` (links `[[Nome]]` para o compêndio), `created_by, created_at, updated_at`. RLS por campanha (`is_campaign_member`/dono), nunca "todos autenticados". O exemplo usa um `campaign_id` zerado só como placeholder.

## Lacunas e decisões que precisam do dono

1. Idioma dos slugs e nomes: o SRD importado está em inglês. Decidir se o app exibirá nomes em pt-BR (então guardar `name_pt` em `data` ou numa coluna `name_pt`, e busca por ambos) ou manter inglês. Slugs devem ficar em inglês para sempre.
2. Ações de monstro estruturadas: hoje só existe `{name, desc}` e a rolagem de ataque/dano exigiria interpretar o texto. Proposta: formalizar nas ações os campos `kind` (`attack|save|other`), `attack_type` (`melee|ranged`), `attack_bonus`, `reach_ft` ou `range_ft {normal, long}`, `damage[{dice, type}]`, `save_ability`, `save_dc`, `on_success` (`half|none`), `recharge`, `uses`. O `monster.json` já traz um exemplo; falta o código ler e um passo no parser/seed para derivar esses campos do texto das 331 criaturas.
3. Criar as tabelas dos tipos novos (migrações) e as colunas de slug em `characters`. Aprovar o desenho acima antes.
4. Estrutura de `effects[]` (traços, talentos, condições): é só proposta; definir quais efeitos o motor da ficha realmente aplica (resistência, sentido, bônus em rolagem, CA, PV por nível) antes de cadastrar em massa.
5. Origem do dado de classes, espécies, antecedentes, talentos e subclasses: o roadmap 5.5 pede um estudo do formato. O seed atual só tem monstros, magias e itens. Decidir se serão extraídos do SRD 5.2 (via parser novo ou open5e) e quem confere as tabelas de 20 níveis.
6. Conteúdo fora do SRD: o SRD 5.2 traz poucas subclasses (uma por classe) e poucas espécies e antecedentes. O que o grupo quiser além disso é homebrew próprio; confirmar que ninguém vai cadastrar material de livro.
7. Atribuição CC-BY-4.0: definir onde ela aparece no app (rodapé, página de créditos).
8. Mapeamento de `category` de item e de `casting_time` (strings como `1minute`) é convenção do seed, não constraint; considerar check constraints ou enums.
9. Reconciliar `compendium_items.category` de itens mágicos: o SRD tem muitos itens mágicos, e o seed atual tem poucos (2 maravilhosos, 2 varinhas etc.); decidir se entram todos.
10. Perícias e atributos: manter em código (`dnd.ts`) ou migrar para tabela (só vale se houver homebrew de perícias).
11. Diário (`journal-page`): definir permissões de leitura e se o link `[[Nome]]` resolve por nome ou por slug.
