# Ficha Inteligente 2B Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Magias e equipamento da ficha passam a vir do compêndio, com espaços de magia atômicos, CA calculada pela armadura, ataques de arma gerados e botões de rolagem de magia sugeridos pelo texto.

**Architecture:** Três tabelas novas (`character_spells`, `character_items`, `character_spell_slots`) apontam para o compêndio por `slug`, com regras de acesso iguais às da ficha e tempo real por linha. O gasto de espaço é uma função do banco. As regras ficam em funções puras (`inventory.ts`, `spells.ts`) com teste unitário, e um hook (`useCharacterInventory`) liga tudo ao Supabase. A interface entra no modo jogo, em blocos pequenos.

**Tech Stack:** Next.js 16 (App Router), React 18, TypeScript, Tailwind, Supabase (Postgres, RLS, Realtime), Vitest, pgTAP via Supabase CLI.

**Spec:** `docs/superpowers/specs/2026-11-13-smart-sheet-2b-design.md`. Ler inteira. A 2A está em `docs/superpowers/specs/2026-11-13-smart-sheet-design.md` e `docs/superpowers/plans/2026-11-13-smart-sheet-2a.md`.

## Global Constraints

- Comandos rodam a partir de `app/`, salvo indicação contrária. Antes de escrever código React ou Next, ler o guia relevante em `app/node_modules/next/dist/docs/` (exigência do `app/AGENTS.md`).
- Textos da interface em inglês. Documentação em português, exceto `app/README.md` (inglês). Nunca usar em-dash em texto novo.
- Sem dependências novas e sem bibliotecas de teste de componente React.
- Nenhuma migração vai ao projeto Supabase de produção (`xmmuneqqylatynfogids`) por subagente: sem `supabase link`, sem `db push`, sem chamadas remotas. Só a stack local. Nunca editar migração já existente.
- Limites: quantidade do item 1 a 9999; `bonus` do item 0 a 10; `custom_name` até 80 caracteres e não vazio após `trim`; `custom_notes` até 2000; nível do espaço 1 a 9; `max` 0 a 9; `used` 0 a `max`; `armor_class_adjust` -20 a 20; no máximo 3 itens sintonizados; damage type até 30 caracteres.
- Regras de CA: sem armadura `10 + mod de Destreza`; leve `ac_base + mod de Destreza`; média `ac_base + min(mod, ac_cap_dexmod, ou 2 se o dado for nulo)`; pesada `ac_base`; escudo (categoria `shield`) `+2`; `bonus` de cada peça equipada soma; `armor_class_adjust` soma no fim.
- Textos exatos: `Could not save. Try again.`, `Could not load spells.`, `Could not load items.`, `No spell slot available at that level.`, `Slot spent, but the message could not be posted.`, `You can attune to at most 3 items.`, `Two armors equipped`, `Two shields equipped`, `Unknown spell (<slug>)`, `Unknown item (<slug>)`, `Suggested from the spell text - check it`, `Confirm`, `No spell slots. Use Edit slots to set them.`, `Restore spell slots`, `Edit slots`, `Add spell`, `Add item`, `Custom item`, `Carrying`. Mensagem da conjuração: `<Nome> casts <Magia> (level N slot)`. Rótulo de rolagem: `<Nome do personagem>: <o quê>`.
- Canais de tempo real usam tópico único por instância: `<prefixo>:<id>:<crypto.randomUUID()>`, como em `app/src/lib/useCharacter.ts`. Linhas do Supabase são convertidas na borda com `as unknown as <Tipo>`.
- A ordem em produção é: limpeza do compêndio (Task 1), migração A (Task 4), mesclar e esperar o deploy, migração B (Task 8). Cada uma como arquivo único, sem `db push`, só pelo coordenador e com autorização do dono do projeto.

## Desvios da spec, decididos aqui

1. **`computeSheet` não muda.** A spec (seção 7) previa que ele recebesse os itens. As funções novas de `inventory.ts` recebem os modificadores e o bônus de proficiência já calculados, e o `PlayView` compõe tudo. Menos acoplamento e `sheet.ts` fica intacto.
2. **`inventory.ts` ganha `toInventoryEntry`, `planEquip`, `armorTags` e `totalWeightLb`**, além das funções listadas na spec, para manter a lógica testável fora do hook e da interface.
3. **`per_slot_dice` só é sugerido quando `damage_dice` foi encontrado** (a spec não fala). Evita um dado de escala sem dado base, como na Cura.
4. **Os textos livres ganham os rótulos `Spell notes` e `Equipment notes`**, em vez de um genérico `Notes`, porque a ficha passa a ter blocos de magia e de equipamento ao lado.
5. **`compendiumLookup.ts`** (novo) concentra as consultas ao compêndio, inclusive a busca dos seletores, para a interface ficar fina.
6. **Três arquivos de migração**, na ordem: `20261115120000_compendium_items_dedupe.sql` (dados), `20261115130000_character_spells_items_slots.sql` (A), `20261115140000_characters_drop_armor_class.sql` (B).

## Review Focus

1. Item cujo `slug` não existe mais no compêndio: a ficha não quebra, mostra `Unknown item (<slug>)`, não conta na CA nem gera ataque. Teste na Task 2.
2. Duas armaduras equipadas ao mesmo tempo (duas gravações que se cruzaram): a CA usa a maior e a ficha avisa. Teste na Task 2.
3. Conjurar sem espaço, ou em um nível sem linha: nada muda e aparece `No spell slot available at that level.` Teste de banco na Task 4 e verificação em navegador na Task 6.
4. `roll_config` do banco com lixo (array, dado numérico, atributo desconhecido): a ficha abre e mostra o que conseguir ler. Teste na Task 3.
5. Dois clientes gastando o último espaço, ou adicionando itens ao mesmo tempo: nenhum gasto se perde e as duas linhas aparecem. Teste de banco na Task 4 e navegador nas Tasks 6 e 7.

## File Structure

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `app/supabase/seed-data/items.json` | Modificar (T1) | Sem nomes repetidos |
| `app/supabase/migrations/20261115120000_compendium_items_dedupe.sql` | Criar (T1) | Apaga as duplicatas sem prefixo |
| `app/src/lib/compendiumSeed.test.ts` | Criar (T1) | Garante o seed limpo |
| `app/src/lib/inventory.ts` / `.test.ts` | Criar (T2) | CA, ataque de arma, sintonização, equipar, peso |
| `app/src/lib/spells.ts` / `.test.ts` | Criar (T3) | `roll_config`, sugestão, dado escalado |
| `app/supabase/migrations/20261115130000_character_spells_items_slots.sql` | Criar (T4) | Três tabelas, regras, funções, tempo real |
| `app/supabase/tests/characters_inventory.test.sql` | Criar (T4) | pgTAP |
| `app/src/lib/database.types.ts` | Modificar (T4, T8) | Tipos |
| `app/src/lib/compendiumLookup.ts` | Criar (T5) | Consulta por `slug` em lote e buscas dos seletores |
| `app/src/lib/useCharacterInventory.ts` | Criar (T5) | Estado, tempo real e ações |
| `app/src/components/character/play/SpellsBlock.tsx`, `SlotsRow.tsx`, `SpellRow.tsx`, `SpellPicker.tsx`, `RollConfigEditor.tsx` | Criar (T6) | Magias |
| `app/src/components/character/play/EquipmentBlock.tsx`, `ItemRow.tsx`, `ItemPicker.tsx`, `CustomItemForm.tsx` | Criar (T7) | Equipamento |
| `app/src/components/character/play/PlayView.tsx`, `CombatBlock.tsx`, `AttacksBlock.tsx` | Modificar (T6, T7) | Integração, CA e ataques de arma |
| `app/src/components/character/CharacterSheet.tsx`, `app/src/app/campaigns/[id]/characters/[characterId]/page.tsx` | Modificar (T6) | `userId` até o hook |
| `app/src/components/character/play/SpellcastingBlock.tsx` | Remover (T6) | Substituído por `SpellsBlock` |
| `app/src/components/character/edit/CombatSection.tsx`, `formState.ts`, `formState.test.ts`, `SpellcastingSection.tsx`, `TextsSection.tsx` | Modificar/Criar (T8) | Ajuste de CA e rótulos |
| `app/supabase/migrations/20261115140000_characters_drop_armor_class.sql` | Criar (T8) | Remove `armor_class` |
| `ARCHITECTURE.md`, `app/README.md` | Modificar (T8) | Documentação |

---

### Task 1: Limpar os itens duplicados do compêndio (seed e migração)

**Files:**
- Modify: `app/supabase/seed-data/items.json`
- Create: `app/supabase/migrations/20261115120000_compendium_items_dedupe.sql`, `app/src/lib/compendiumSeed.test.ts`

**Interfaces:**
- Consumes: o `items.json` atual (440 itens, 107 pares com mesmo nome em minúsculas, cada par com exatamente um `slug` `srd_<x>` e um sem prefixo `<x>`).
- Produces: um seed com 333 itens e nenhum nome repetido, e uma migração que leva o banco de produção ao mesmo estado. Garantia para as tasks seguintes: o item `shield` sem prefixo não existe, e `srd_shield` tem `category = 'shield'`.

Regras (spec seção 9, com a verificação nos dados): para cada par, manter o registro `srd_*`. Copiar `weapon_detail` ou `armor_detail` do registro sem prefixo para o `srd_*` somente se o `srd_*` não tiver o campo e os dois tiverem a mesma `category` (nos dados atuais isso nunca ocorre: o único `srd_*` sem `armor_detail` é o escudo, de categoria diferente). Divergências de custo, peso ou categoria entre os dois ficam no relatório para revisão humana, mantendo o valor do `srd_*`. O registro sem prefixo é apagado.

- [ ] **Step 1: Escrever o teste que falha** em `app/src/lib/compendiumSeed.test.ts`. Ler `../../supabase/seed-data/items.json` com `fs` e `path` relativos ao arquivo de teste. Testes e valores:

| Nome do teste | Assertion |
|---|---|
| `has no repeated item names` | nomes em minúsculas, todos distintos |
| `keeps 333 items` | `items.length === 333` |
| `has no plain shield` | nenhum item com `slug === 'shield'` |
| `shield is a shield` | `srd_shield` existe e tem `category === 'shield'` |
| `every weapon has weapon_detail` | todo item de categoria `weapon` tem `weapon_detail` não nulo |
| `every armor has armor_detail` | todo item de categoria `armor` tem `armor_detail` não nulo |
| `every slug is unique` | slugs distintos |

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npm test -- compendiumSeed`
Expected: FAIL em `has no repeated item names`, `keeps 333 items` e `has no plain shield`.

- [ ] **Step 3: Gerar o seed limpo e a migração** com um script descartável fora do repositório (no diretório de rascunho da sessão), aplicando as regras acima ao `items.json`. O script também grava o relatório em `.superpowers/sdd/<este plano>/dedupe-report.md` com: a lista dos 107 pares (slug mantido, slug apagado), cada divergência de custo, peso e categoria com os dois valores, e o que foi copiado (esperado: nada). A migração tem esta forma, com todos os 107 pares:

```sql
with pairs(plain_slug, kept_slug) as (values ('<plain>', 'srd_<x>'), ...)
delete from public.compendium_items d
using pairs p
where d.slug = p.plain_slug
  and exists (select 1 from public.compendium_items k where k.slug = p.kept_slug);
```

A cláusula `exists` impede apagar o registro sem prefixo em um banco que não tem o `srd_*`. Ordenar o `items.json` limpo como o original (mesma ordem relativa) e manter o formato de indentação do arquivo.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npm test -- compendiumSeed && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Verificar a migração na stack local.** Subir a stack (`npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta`), `npx supabase db reset`, carregar o `items.json` ORIGINAL (de `git show HEAD:app/supabase/seed-data/items.json`) em `compendium_items` com `insert ... select * from json_populate_recordset(null::public.compendium_items, :'content')` via `psql`, e aplicar a migração com `psql -f`. Conferir por SQL: 333 linhas, 333 nomes distintos, `shield` ausente, `srd_shield` com categoria `shield`. Aplicar a migração uma segunda vez: 0 linhas apagadas e sem erro. Rodar também `db reset` sem carregar os itens e confirmar que a migração roda sem erro e sem efeito (o reset aplica todas as migrações, inclusive esta). Registrar os comandos e as saídas no relatório. Parar a stack.

- [ ] **Step 6: Commit**

```bash
git add app/supabase/seed-data/items.json app/supabase/migrations/20261115120000_compendium_items_dedupe.sql app/src/lib/compendiumSeed.test.ts
git commit -m "Remove duplicate compendium items from the seed and add the cleanup migration"
```

- [ ] **Step 7 (coordenador, não do subagente): conferir contra produção e pedir autorização.** Em somente leitura, conferir em produção que há 440 itens, 107 nomes duplicados e que cada `slug` apagado pela migração existe. Mostrar ao dono do projeto o relatório (pares apagados e divergências) e só aplicar com a confirmação dele, como arquivo único pelo conector. Depois conferir 333 itens e `shield` ausente.

---

### Task 2: Regras de equipamento em funções puras

**Files:**
- Create: `app/src/lib/inventory.ts`, `app/src/lib/inventory.test.ts`

**Interfaces:**
- Consumes: `Computed`, `Part` de `@/lib/sheet`.
- Produces, de `@/lib/inventory`:

```ts
export const MAX_ATTUNED = 3;

export type ArmorDetail = {
  category: string;                       // 'light' | 'medium' | 'heavy'
  ac_base: number | null;
  ac_add_dexmod: boolean | null;
  ac_cap_dexmod: number | null;
  grants_stealth_disadvantage?: boolean | null;
  strength_score_required?: number | null;
};
export type WeaponDetail = { damage_dice: string | null; damage_type: string | null; properties: string[] | null };

export type ItemRowInput = {
  id: string; item_slug: string | null; custom_name: string | null;
  quantity: number; equipped: boolean; attuned: boolean; proficient: boolean; bonus: number; created_at: string;
};
export type CompendiumItemInput = {
  slug: string; name: string; category: string | null; requires_attunement: boolean;
  weight_lb: number | null; weapon_detail: unknown; armor_detail: unknown;
};

export type InventoryEntry = {
  id: string; slug: string | null; name: string; category: string | null;
  quantity: number; equipped: boolean; attuned: boolean; proficient: boolean; bonus: number; created_at: string;
  weightLb: number | null; armor: ArmorDetail | null; weapon: WeaponDetail | null;
  known: boolean;                         // false quando o slug não existe no compêndio
};

export function toInventoryEntry(row: ItemRowInput, compendium: CompendiumItemInput | undefined): InventoryEntry;
export function isBodyArmor(e: InventoryEntry): boolean;   // category 'armor', armor com ac_base não nulo
export function isShield(e: InventoryEntry): boolean;      // category 'shield'
export function computeArmorClass(input: {
  dexModifier: number; entries: InventoryEntry[]; adjust: number;
}): { computed: Computed; conflict: 'armor' | 'shield' | null };
export function weaponAttack(
  entry: InventoryEntry,
  ctx: { strModifier: number; dexModifier: number; proficiencyBonus: number },
): { name: string; ability: 'str' | 'dex'; toHit: Computed; damageDice: string; damageBonus: Computed; damageType: string } | null;
export function canAttune(entries: InventoryEntry[], candidateId: string): { ok: true } | { ok: false; error: string };
export function planEquip(entries: InventoryEntry[], id: string, equipped: boolean): { id: string; equipped: boolean }[];
export function armorTags(entry: InventoryEntry, strScore: number): string[];
export function totalWeightLb(entries: InventoryEntry[]): number;
export function clampSlotMax(max: number, used: number): { max: number; used: number };
```

Regras de forma:
- `toInventoryEntry`: com `compendium` indefinido e `item_slug` nulo, o nome é `custom_name` (com `trim`), `known: true`, sem `armor` nem `weapon`. Com `item_slug` não nulo e `compendium` indefinido: `name = item_slug`, `known: false`. Com `compendium`: `name`, `category`, `weightLb` e os detalhes vêm dele (`armor_detail` e `weapon_detail` só são aceitos se forem objetos; senão `null`), `known: true`.
- `computeArmorClass` devolve `parts` nesta ordem, omitindo as de valor 0 exceto `Dex`: sem armadura `base` 10 e `Dex`; com armadura `armor` (ac_base), `Dex` (leve: mod inteiro; média: `min(mod, cap)` com cap = `ac_cap_dexmod ?? 2`; pesada ou `ac_add_dexmod` falso: sem a parte), `bonus` da armadura; depois `shield` 2 e `bonus` do escudo; por último `adjustment`. Entre várias armaduras equipadas vale a de maior CA (empate: a primeira da lista) e `conflict = 'armor'`; entre vários escudos vale o primeiro e `conflict = 'shield'`; se os dois ocorrerem, `conflict = 'armor'`.
- `weaponAttack`: nulo se não estiver equipado, se não tiver `weapon` ou se `weapon_detail` não for objeto. Atributo: `dex` se houver `Finesse` (comparação exata em minúsculas) e o mod de Destreza for maior que o de Força, ou se alguma propriedade começar com `ammunition` (sem diferenciar maiúsculas); senão `str`. `toHit` com partes na ordem: atributo (rótulo `Str` ou `Dex`, sempre presente), `proficiency` se `proficient`, `bonus` se maior que 0. `damageBonus` com partes: atributo e `bonus`, omitindo as de valor 0.
- `canAttune`: erro `You can attune to at most 3 items.` quando já há `MAX_ATTUNED` outros itens sintonizados além do candidato.
- `planEquip`: ao equipar armadura (`isBodyArmor`), inclui `{ id: outra, equipped: false }` para cada outra armadura equipada; ao equipar escudo, o mesmo para outros escudos; ao desequipar, só o próprio item. A lista começa pelo próprio item. Id desconhecido: lista vazia.
- `armorTags`: `Stealth disadvantage` se `grants_stealth_disadvantage`; `Needs Str N` se `strength_score_required` for maior que `strScore`, nessa ordem.
- `totalWeightLb`: soma de `quantity * weightLb` dos itens com peso, arredondada a 2 casas.
- `clampSlotMax`: `max` inteiro entre 0 e 9 (não inteiro ou fora da faixa é cortado, `NaN` vira 0) e `used = min(used, max)`, nunca negativo.

- [ ] **Step 1: Escrever os testes que falham** em `inventory.test.ts`, usando fábricas `armor(...)`, `weapon(...)`, `entry(...)` locais. Casos e valores:

`computeArmorClass` (mod de Destreza +3 salvo indicação):

| Caso | Esperado |
|---|---|
| sem itens | total 13, partes `[{base,10},{Dex,3}]`, `conflict` nulo |
| leve, `ac_base` 11 | 14 |
| leve com Destreza -1 | 10 |
| média `ac_base` 14, `ac_cap_dexmod` 2, Destreza +3 | 16; com Destreza +1: 15 |
| média com `ac_cap_dexmod` nulo | cap 2: Destreza +3 dá 16 |
| pesada `ac_base` 16, `ac_add_dexmod` falso | 16 com Destreza +3 e com -1 |
| pesada mais escudo (categoria `shield`) | 18, com a parte `{shield, 2}` |
| `bonus` 1 na armadura e `bonus` 1 no escudo | +2 no total, duas partes `bonus` |
| `adjust` -2 | total reduz em 2, com a parte `{adjustment, -2}`; com `adjust` 0 a parte não existe |
| armadura não equipada | ignorada: total 13 |
| item de categoria `armor` sem `armor_detail` (`known: false`) | ignorado: total 13 |
| item de categoria `armor` com `ac_base` nulo | ignorado |
| duas armaduras equipadas (leve 14 e pesada 16) | total 16, `conflict` `'armor'` |
| dois escudos equipados | só um conta (+2), `conflict` `'shield'` |

`weaponAttack` (Força +3, Destreza +1, proficiência +2 salvo indicação):

| Caso | Esperado |
|---|---|
| espada longa sem propriedades, proficiente | `ability` `str`, `toHit` 5, `damageBonus` 3, dado `1d8`, tipo `slashing` |
| mesma arma, `proficient` falso | `toHit` 3 |
| mesma arma, `bonus` 1 | `toHit` 6, `damageBonus` 4 |
| arma com `Finesse`, Destreza +3 e Força +1 | `ability` `dex` |
| arma com `Finesse`, Destreza +3 e Força +3 | `ability` `str` |
| arco com `Ammunition (Range 150/600; Arrow)`, Força +3 e Destreza +1 | `ability` `dex` |
| propriedade em minúsculas `ammunition (range 80/320)` | `ability` `dex` |
| arma só com `Thrown (Range 20/60)` | `ability` `str` |
| mod 0 | `damageBonus` com `parts` vazio e total 0 |
| não equipada, sem `weapon_detail`, ou `damage_dice` nulo | nulo, nulo, e `damageDice` `''` respectivamente |

Demais:

| Caso | Esperado |
|---|---|
| `canAttune` com 3 outros sintonizados | `{ ok: false, error: 'You can attune to at most 3 items.' }`; com 2: `{ ok: true }`; candidato já sintonizado entre os 3: `{ ok: true }` |
| `planEquip` equipando armadura com outra equipada | duas mudanças, o próprio primeiro, a outra `false` |
| `planEquip` equipando arma | só o próprio |
| `planEquip` desequipando, e id desconhecido | só o próprio; `[]` |
| `planEquip` equipando escudo com outro equipado | o outro desequipa |
| `armorTags` placa (`grants_stealth_disadvantage` verdadeiro, `strength_score_required` 15) com Força 10 | `['Stealth disadvantage', 'Needs Str 15']`; com Força 15: `['Stealth disadvantage']` |
| `totalWeightLb` 2 itens de 3 lb e 1 de 0,5 lb; item próprio sem peso ignorado | 6.5 |
| `clampSlotMax(12, 3)`, `(-1, 2)`, `(4, 6)`, `(NaN, 1)`, `(2.5, 1)` | `{9,3}`, `{0,0}`, `{4,4}`, `{0,0}`, `{0,0}` |
| `toInventoryEntry` com slug sem compendium | `known` falso, `name` igual ao slug, sem `armor` |
| `toInventoryEntry` item próprio com nome `'  Ring  '` | `name` `'Ring'`, `known` verdadeiro |
| `toInventoryEntry` com `armor_detail` que é um array ou `null` | `armor` nulo |

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npm test -- inventory`
Expected: FAIL, o módulo não existe.

- [ ] **Step 3: Implementar `inventory.ts`** conforme o bloco de Interfaces e as regras de forma.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npm test && npm run typecheck`
Expected: PASS, saída limpa.

- [ ] **Step 5: Commit**

```bash
git add app/src/lib/inventory.ts app/src/lib/inventory.test.ts
git commit -m "Add pure equipment rules: armor class, weapon attacks, attunement"
```

---

### Task 3: Regras de magia em funções puras

**Files:**
- Create: `app/src/lib/spells.ts`, `app/src/lib/spells.test.ts`

**Interfaces:**
- Consumes: `AbilityKey` e `ABILITIES` de `@/lib/dnd`; `parseDiceExpression`, `formatTerms`, `DICE_LIMITS`, `Term` de `@/lib/dice`.
- Produces, de `@/lib/spells`:

```ts
export type RollConfig = {
  attack?: boolean;
  save?: AbilityKey;
  damage_dice?: string;
  damage_type?: string;
  per_slot_dice?: string;
  confirmed?: boolean;
};

export function parseRollConfig(raw: unknown): RollConfig;            // tolerante: só campos válidos
export function validateRollConfig(cfg: RollConfig): string | null;   // null = válido
export function suggestSpellRolls(spell: { description: string | null; higher_levels: string | null }): RollConfig;
export function castDamageDice(cfg: RollConfig, spellLevel: number, slotLevel: number): string | null;
```

Regras:
- `parseRollConfig`: não objeto ou array dá `{}`. Mantém `attack` e `confirmed` só se forem booleanos; `save` só se for chave de atributo válida; `damage_dice`, `damage_type`, `per_slot_dice` só se forem strings. Qualquer outro valor é descartado.
- `validateRollConfig`, mensagens exatas: `damage_dice` não vazio e inválido (o parser falha, há rótulo, ou nenhum termo de dado) dá `Damage must be a dice expression like 1d8.`; `per_slot_dice` não vazio e inválido (mesmo critério, e só termos de dado positivos) dá `Extra dice per level must be a dice expression like 1d6.`; `damage_type` com mais de 30 caracteres dá `Damage type is too long (max 30 characters).`. Nessa ordem.
- `suggestSpellRolls` (sem diferenciar maiúsculas): `attack: true` se a descrição contém `spell attack`; `save` é o atributo (inglês por extenso, mapeado à chave) antes de `saving throw`, o primeiro que ocorrer; `damage_dice` e `damage_type` da primeira ocorrência de `<NdM>` ou `<NdM> + <K>` (aceita espaços e `-`) seguida de `<palavra> damage`, com o dado sem espaços e o tipo em minúsculas; `per_slot_dice` da frase `increases by <NdM> for each (spell )?slot level above` em `higher_levels`, e só se `damage_dice` foi encontrado. Campos não encontrados ficam ausentes. Descrição ou `higher_levels` nulos dão `{}`.
- `castDamageDice`: nulo se não houver `damage_dice` ou se ele for inválido. `extra = max(0, slotLevel - spellLevel)`. Se `per_slot_dice` for ausente, inválido ou `extra` for 0, devolve o dado base normalizado (`formatTerms` do resultado do parser). Senão soma `extra` vezes cada termo de dado de `per_slot_dice` ao termo de dado base de mesmo número de lados; se não houver, acrescenta um novo termo de dado logo depois do último termo de dado base e antes das constantes.

- [ ] **Step 1: Escrever os testes que falham** em `spells.test.ts`. Textos reais do `seed-data/spells.json` (ler o arquivo com `fs` no teste e buscar por `slug`) e valores:

| Magia (slug) | `suggestSpellRolls` esperado |
|---|---|
| `fireball` | `{ save: 'dex', damage_dice: '8d6', damage_type: 'fire', per_slot_dice: '1d6' }` |
| `fire-bolt` | `{ attack: true, damage_dice: '1d10', damage_type: 'fire' }` (o texto de nível do personagem não vira `per_slot_dice`) |
| `burning-hands` | `{ save: 'dex', damage_dice: '3d6', damage_type: 'fire', per_slot_dice: '1d6' }` |
| `cure-wounds` | `{}` (cura não é sugerida e não há dano) |
| `magic-missile` | `{ damage_dice: '1d4+1', damage_type: 'force' }` |
| `scorching-ray` | `{ attack: true, damage_dice: '2d6', damage_type: 'fire' }` |
| `shield` | `{}` |
| `acid-arrow` | `{ attack: true, damage_dice: '4d4', damage_type: 'acid', per_slot_dice: '1d4' }` |
| `guiding-bolt` | `{ attack: true, damage_dice: '4d6', damage_type: 'radiant', per_slot_dice: '1d6' }` |
| `hold-person` | `{ save: 'wis' }` |

Sintéticos:

| Caso | Esperado |
|---|---|
| `{ description: null, higher_levels: null }` | `{}` |
| descrição `Make a MELEE SPELL ATTACK ...` | `attack: true` |
| duas resistências no texto (`Wisdom saving throw ... Dexterity saving throw`) | `save: 'wis'` |
| `takes 2d8 + 3 Radiant damage` | `damage_dice: '2d8+3'`, `damage_type: 'radiant'` |
| `higher_levels` `increases by 1d8 for each slot level above 2` (sem `spell`), com dano na descrição | `per_slot_dice: '1d8'` |
| `higher_levels` com `per_slot` mas descrição sem dano | sem `per_slot_dice` |

Propriedade sobre todos os dados: para as 339 magias do seed, `suggestSpellRolls` nunca lança, todo `damage_dice` e `per_slot_dice` sugerido passa em `validateRollConfig`, e a contagem de magias com `attack: true` é igual à contagem de descrições que casam `/spell attack/i`.

`parseRollConfig`: `[]` e `'x'` e `null` dão `{}`; `{ attack: 'yes' }` dá `{}`; `{ save: 'foo' }` dá `{}`; `{ damage_dice: 5 }` dá `{}`; `{ attack: true, save: 'cha', damage_dice: '1d6', damage_type: 'fire', per_slot_dice: '1d6', confirmed: true, extra: 1 }` mantém os seis campos e descarta `extra`.

`validateRollConfig`: cada uma das três mensagens com um caso; válidos: `{}`, `{ damage_dice: '1d8' }`, `{ damage_dice: '2d6+1', per_slot_dice: '1d6' }`; inválidos: `damage_dice` `'abc'`, `'5'`, `'1d8 # x'`; `per_slot_dice` `'-1d6'` e `'abc'`; `damage_type` de 31 caracteres.

`castDamageDice`:

| Caso | Esperado |
|---|---|
| base `8d6`, por nível `1d6`, magia 3, espaço 5 | `'10d6'` |
| base `4d4`, por nível `1d4`, magia 2, espaço 4 | `'6d4'` |
| base `1d4+1`, sem `per_slot_dice`, magia 1, espaço 3 | `'1d4+1'` |
| base `1d6+2`, por nível `1d8`, magia 1, espaço 3 | `'1d6+2d8+2'` |
| espaço igual ao nível da magia | dado base |
| espaço abaixo do nível da magia | dado base |
| truncos: base `'abc'`, e configuração sem `damage_dice` | `null`, `null` |
| `per_slot_dice` inválido | dado base |
| truque (magia 0, espaço 0) | dado base |

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npm test -- spells`
Expected: FAIL, o módulo não existe.

- [ ] **Step 3: Implementar `spells.ts`** conforme as regras.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/src/lib/spells.ts app/src/lib/spells.test.ts
git commit -m "Add pure spell rules: roll config, suggestions from text, upcast damage"
```

---

### Task 4: Migração A, regras de acesso e funções dos espaços de magia

**Files:**
- Create: `app/supabase/migrations/20261115130000_character_spells_items_slots.sql`, `app/supabase/tests/characters_inventory.test.sql`
- Modify: `app/src/lib/database.types.ts`

**Interfaces:**
- Consumes: `public.characters`, `public.is_campaign_dm(uuid)`. Ler `app/supabase/migrations/20261113140000_characters_campaign_immutable.sql` (padrão do gatilho de imutabilidade) e `app/supabase/tests/characters_campaign_immutable.test.sql` (estrutura pgTAP e troca de usuário).
- Produces: tabelas e funções com estes nomes exatos, usados pelas tasks seguintes.

Tabelas (spec seção 4):
- `character_spells`: `id uuid primary key default gen_random_uuid()`, `character_id uuid not null references public.characters(id) on delete cascade`, `spell_slug text not null check (char_length(spell_slug) between 1 and 120)`, `prepared boolean not null default true`, `roll_config jsonb not null default '{}' check (jsonb_typeof(roll_config) = 'object')`, `created_at timestamptz not null default now()`, `unique (character_id, spell_slug)`.
- `character_items`: `id`, `character_id` (igual), `item_slug text check (item_slug is null or char_length(item_slug) between 1 and 120)`, `custom_name text`, `custom_notes text not null default '' check (char_length(custom_notes) <= 2000)`, `quantity int not null default 1 check (quantity between 1 and 9999)`, `equipped boolean not null default false`, `attuned boolean not null default false`, `proficient boolean not null default true`, `bonus int not null default 0 check (bonus between 0 and 10)`, `created_at`, e a restrição `check (item_slug is not null or (custom_name is not null and char_length(btrim(custom_name)) between 1 and 80))`.
- `character_spell_slots`: `character_id uuid not null references public.characters(id) on delete cascade`, `level int not null check (level between 1 and 9)`, `max int not null default 0 check (max between 0 and 9)`, `used int not null default 0 check (used >= 0)`, `primary key (character_id, level)`, `check (used <= max)`.
- `public.characters.armor_class_adjust int not null default 0 check (armor_class_adjust between -20 and 20)`.

Acesso: `enable row level security` nas três. Uma política `for all to authenticated` por tabela, com `using` e `with check` iguais: `exists (select 1 from public.characters c where c.id = character_id and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id)))`. `revoke all on ... from anon, authenticated; grant select, insert, update, delete on ... to authenticated;` nas três.

Imutabilidade: função `public.character_child_id_immutable()` (`returns trigger`, plpgsql, `set search_path = public`, SECURITY INVOKER) que levanta `character_id cannot be changed` quando `new.character_id is distinct from old.character_id`, e um gatilho `before update of character_id for each row` em cada uma das três tabelas.

Funções, ambas plpgsql, `set search_path = public`, SECURITY INVOKER (a regra de acesso da tabela continua valendo), `revoke all ... from public, anon; grant execute ... to authenticated`:
- `spend_spell_slot(p_character_id uuid, p_level int) returns void`: `update public.character_spell_slots set used = used + 1 where character_id = p_character_id and level = p_level and used < max;` e, se `not found`, `raise exception 'no spell slot available'`.
- `restore_spell_slots(p_character_id uuid) returns void`: `update ... set used = 0 where character_id = p_character_id and used > 0;`.

Fim da migração: `alter publication supabase_realtime add table` para as três tabelas.

- [ ] **Step 1: Subir a stack local** e rodar `npx supabase db reset`.
Expected: todas as migrações existentes aplicadas, incluindo a Task 1.

- [ ] **Step 2: Escrever o pgTAP que falha** em `characters_inventory.test.sql`. Fixtures: `dm`, `owner`, `other` (jogador da campanha), `outsider` (fora); campanha `c1` com `owner` e `other` como membros; ficha `s1` do `owner` e ficha `s2` do `owner` (para o teste de imutabilidade); sem linhas de compêndio. Casos, cada um com asserção real:

| # | Como | Ação | Esperado |
|---|---|---|---|
| 1 | postgres | `has_table` para as três, `has_column` de `armor_class_adjust`, `col_default_is` 0 | passam |
| 2 | owner | insere magia `fireball`; insere a mesma de novo | primeira ok; segunda `23505` |
| 3 | owner | insere item com `item_slug`; insere item próprio com nome | ok |
| 4 | owner | item sem slug e sem nome; nome só com espaços; nome com 81 caracteres; notas com 2001 | `23514` em cada |
| 5 | owner | `quantity` 0 e 10000; `bonus` -1 e 11 | `23514` em cada |
| 6 | owner | `roll_config` `'[]'` | `23514` |
| 7 | owner | espaço com `level` 0 e 10; `max` 10; `used` maior que `max`; `used` -1 | `23514` em cada |
| 8 | owner | espaço duplicado para o mesmo nível | `23505` |
| 9 | owner | `armor_class_adjust` 21 e -21 em `characters` | `23514` |
| 10 | dm | lê, insere, atualiza e apaga em cada tabela | ok (uma asserção por tabela) |
| 11 | other | `select` em cada tabela | `is_empty` |
| 12 | other | insere magia na ficha do owner | `42501` |
| 13 | other | atualiza e apaga a linha do owner | nenhuma linha afetada; valor intacto conferido como postgres |
| 14 | outsider | `select` em cada tabela; insere | `is_empty`; `42501` |
| 15 | anon | `select` na tabela de magias | `42501` |
| 16 | owner | muda `character_id` de uma linha de cada tabela para `s2` | `character_id cannot be changed` (três asserções) |
| 17 | postgres | apaga a ficha `s1` | as três tabelas ficam sem linhas dessa ficha |
| 18 | owner | com `max` 2 no nível 1: gasta duas vezes | `used` 1 e depois 2 |
| 19 | owner | terceiro gasto no nível 1; gasto em nível sem linha | `no spell slot available` (duas asserções) |
| 20 | dm | gasta um espaço da ficha do owner | ok |
| 21 | other | `spend_spell_slot` e `restore_spell_slots` na ficha do owner | o gasto falha com `no spell slot available`; o `restore` não altera nada (conferir como postgres) |
| 22 | owner | `restore_spell_slots` | `used` volta a 0 em todos os níveis |
| 23 | anon | executa `spend_spell_slot` | `42501` |
| 24 | postgres | publicação | as três tabelas estão em `supabase_realtime` (três asserções) |

- [ ] **Step 3: Rodar e confirmar a falha**

Run: `npx supabase test db`
Expected: o arquivo novo falha (tabelas inexistentes). Os outros arquivos continuam passando.

- [ ] **Step 4: Escrever a migração.**

- [ ] **Step 5: Aplicar e testar**

Run: `npx supabase db reset && npx supabase test db`
Expected: todos os arquivos de teste passam. Anotar a contagem de asserções por arquivo.

- [ ] **Step 6: Atualizar `database.types.ts`.** Gerar com `npx supabase gen types typescript --local` em um arquivo fora do repositório e mesclar à mão só o que é novo, no formato do arquivo: as três tabelas (`Row`, `Insert`, `Update`, sem alterar o resto), `armor_class_adjust` em `Row`, `Insert` e `Update` de `characters`, e as duas funções em `Functions` (`spend_spell_slot: { Args: { p_character_id: string; p_level: number }; Returns: undefined }`, `restore_spell_slots: { Args: { p_character_id: string }; Returns: undefined }`). `git diff` do arquivo deve mostrar só adições.

Run: `npm run typecheck && npm test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add app/supabase/migrations/20261115130000_character_spells_items_slots.sql app/supabase/tests/characters_inventory.test.sql app/src/lib/database.types.ts
git commit -m "Add spell, item and spell slot tables with atomic slot spending"
```

---

### Task 5: Hook `useCharacterInventory` e consultas ao compêndio

**Files:**
- Create: `app/src/lib/compendiumLookup.ts`, `app/src/lib/useCharacterInventory.ts`

**Interfaces:**
- Consumes: `createClient`; `CompendiumSpellRow`, `CompendiumItemRow` de `@/lib/compendium`; `toInventoryEntry`, `planEquip`, `canAttune`, `clampSlotMax`, `InventoryEntry`, `ItemRowInput` de `@/lib/inventory`; `parseRollConfig`, `suggestSpellRolls`, `RollConfig` de `@/lib/spells`; tabelas e funções da Task 4. Ler `app/src/lib/useCharacter.ts` e `app/src/lib/useCampaignChat.ts` e seguir o mesmo padrão: cliente memoizado, efeito com flags locais, tópico único, máquina de estados, recarga ao reconectar, `removeChannel` na limpeza, seguro sob Strict Mode.
- Produces:

```ts
// compendiumLookup.ts
export async function fetchSpellsBySlugs(supabase: SupabaseClient<Database>, slugs: string[]): Promise<Map<string, CompendiumSpellRow>>;
export async function fetchItemsBySlugs(supabase: SupabaseClient<Database>, slugs: string[]): Promise<Map<string, CompendiumItemRow>>;
export async function searchSpells(supabase: SupabaseClient<Database>, f: { query: string; level: number | null; className: string | null }): Promise<CompendiumSpellRow[]>;   // até 30, por nível e nome
export async function searchItems(supabase: SupabaseClient<Database>, f: { query: string; category: string | null }): Promise<CompendiumItemRow[]>;       // até 30, por nome
export const SPELL_CLASSES: string[];   // 'Bard','Cleric','Druid','Paladin','Ranger','Sorcerer','Warlock','Wizard'

// useCharacterInventory.ts
export type Result = { error: string | null };
export type SpellEntry = { id: string; spell_slug: string; prepared: boolean; roll_config: RollConfig; created_at: string; spell: CompendiumSpellRow | null };
export type SlotState = Record<number, { max: number; used: number }>;
export type InventoryStatus = 'connecting' | 'live' | 'reconnecting';

export function useCharacterInventory(args: {
  characterId: string; campaignId: string; userId: string; characterName: string;
}): {
  spells: SpellEntry[];                 // ordenadas por nível da magia e nome (desconhecidas no fim)
  items: InventoryEntry[];              // por created_at
  slots: SlotState;                     // só os níveis que têm linha
  status: InventoryStatus;
  spellsError: string | null;           // 'Could not load spells.'
  itemsError: string | null;            // 'Could not load items.'
  addSpell: (spell: CompendiumSpellRow) => Promise<Result>;      // grava roll_config = { ...suggestSpellRolls(spell), confirmed: false }
  removeSpell: (id: string) => Promise<Result>;
  setPrepared: (id: string, prepared: boolean) => Promise<Result>;
  setRollConfig: (id: string, config: RollConfig) => Promise<Result>;
  addItem: (input: { slug: string } | { customName: string; customNotes: string; quantity: number }) => Promise<Result>;
  removeItem: (id: string) => Promise<Result>;
  updateItem: (id: string, patch: { quantity?: number; proficient?: boolean; bonus?: number; customNotes?: string }) => Promise<Result>;
  setEquipped: (id: string, equipped: boolean) => Promise<Result>;
  setAttuned: (id: string, attuned: boolean) => Promise<Result>;
  setSlotMax: (level: number, max: number) => Promise<Result>;
  spendSlot: (level: number) => Promise<Result>;
  restoreSlots: () => Promise<Result>;
  announceCast: (spellName: string, slotLevel: number) => Promise<Result>;
};
```

Comportamento:
- Carrega as três tabelas da ficha em paralelo e resolve os `slug` no compêndio em lote (uma consulta por tipo, `.in('slug', slugs)`), com cache em memória por instância. Falha ao carregar magias ou itens preenche o erro correspondente e mantém o resto.
- Tempo real: um canal `inventory:${characterId}:${crypto.randomUUID()}` com, por tabela, `INSERT` e `UPDATE` filtrados por `character_id=eq.${characterId}` e `DELETE` sem filtro, conferido contra as linhas em memória (para `character_spell_slots` pelo par `character_id` e `level`). Linhas novas cujo `slug` não está no cache disparam a consulta ao compêndio. Eventos mesclam por id e ignoram duplicatas (o eco da própria gravação).
- Estado de conexão e recarga: mesma máquina dos outros hooks (`connecting`, `live`, `reconnecting`); a cada `SUBSCRIBED` depois do primeiro, recarregar as três tabelas e substituir o estado.
- Gravação: inserções e remoções aplicam o estado quando a resposta chega (`.select().single()` na inserção). `setPrepared`, `updateItem`, `setEquipped`, `setAttuned` e `setRollConfig` são otimistas com reversão em erro, como em `useCharacter`. Qualquer falha de gravação devolve `{ error: 'Could not save. Try again.' }`, exceto as duas abaixo.
- `setEquipped` aplica `planEquip` e grava todas as mudanças (uma atualização por item), revertendo todas em caso de erro. `setAttuned(id, true)` consulta `canAttune` e devolve o erro dele sem gravar.
- `setSlotMax(level, max)`: faz `upsert` da linha `{ character_id, level, max: m, used: min(used atual, m) }` com `clampSlotMax`.
- `spendSlot(level)`: chama `rpc('spend_spell_slot', ...)`; em qualquer erro devolve `{ error: 'No spell slot available at that level.' }`; em sucesso atualiza `used` localmente.
- `restoreSlots`: chama `rpc('restore_spell_slots', ...)` e zera `used` localmente.
- `announceCast`: insere em `chat_messages` `{ campaign_id, author_user_id: userId, kind: 'message', visibility: 'public', body: '<characterName> casts <spellName> (level <slotLevel> slot)' }`; em erro devolve `{ error: 'Slot spent, but the message could not be posted.' }`.
- Trocar `characterId` reinicia tudo.

- [ ] **Step 1: Ler o guia de Client Components** em `node_modules/next/dist/docs/`.

- [ ] **Step 2: Implementar `compendiumLookup.ts` e `useCharacterInventory.ts`.** Sem teste unitário: a lógica testável está nas Tasks 2 e 3, e o comportamento é verificado em navegador nas Tasks 6 e 7. Se o hook passar de cerca de 250 linhas, extrair as ações de gravação para `app/src/lib/inventoryActions.ts` sem mudar a interface pública.

- [ ] **Step 3: Verificar**

Run: `npm run typecheck && npm test`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add app/src/lib/compendiumLookup.ts app/src/lib/useCharacterInventory.ts
git commit -m "Add character inventory hook and compendium lookups"
```

---

### Task 6: Magias na interface e verificação em navegador

**Files:**
- Create: `app/src/components/character/play/SpellsBlock.tsx`, `SlotsRow.tsx`, `SpellRow.tsx`, `SpellPicker.tsx`, `RollConfigEditor.tsx`
- Modify: `app/src/components/character/play/PlayView.tsx`, `app/src/components/character/CharacterSheet.tsx`, `app/src/app/campaigns/[id]/characters/[characterId]/page.tsx`
- Delete: `app/src/components/character/play/SpellcastingBlock.tsx`

**Interfaces:**
- Consumes: `useCharacterInventory` e seus tipos; `searchSpells`, `SPELL_CLASSES`; `suggestSpellRolls`, `castDamageDice`, `validateRollConfig`, `RollConfig`; `ComputedSheet`, `useSheetRoller` (`roller.rollD20(key, what, modifier, event?)`, `roller.rollDamage(key, what, dice, bonus)`), `RollButton`, `MathLine`, `mathText`; `formatModifier`, `ABILITIES`. Ler os blocos atuais em `play/` para o estilo.
- Produces:

```tsx
export function SpellsBlock(props: {
  sheet: ComputedSheet;
  roller: Roller;
  showMath: boolean;
  inventory: ReturnType<typeof useCharacterInventory>;
}): JSX.Element;
```

`CharacterSheet` ganha a prop `userId: string` e a repassa ao `PlayView`, que cria `useCharacterInventory({ characterId: character.id, campaignId, userId, characterName: character.name })` e passa `inventory` aos blocos. A página passa `user.id`. No `PlayView`, `SpellcastingBlock` sai e entra `SpellsBlock`; os textos livres de magias e equipamento passam a se chamar `Spell notes` e `Equipment notes` (`TextBlock`, escondidos quando vazios).

Interface (spec seção 6):
- Cabeçalho: `Spellcasting (<atributo>)`, `Spell save DC <valor>` e o botão `Spell attack <valor>` (rótulo `Spell attack`, chave `spell.attack`), só com atributo de conjuração definido. Sem atributo: uma linha `Set a spellcasting ability in Edit to roll spell attacks.` e os botões de ataque e CD das magias não aparecem.
- `SlotsRow`: marcadores `o` livre e `x` gasto por nível com linha; botão `Edit slots` troca por um campo numérico de `max` por nível (1 a 9, usando `IntInput` de `edit/` ou campo equivalente com `parseIntDraft`), gravando na hora com `setSlotMax`; botão `Restore spell slots`. Sem nenhum nível: `No spell slots. Use Edit slots to set them.`
- Lista de magias agrupada por `Cantrips` e `Level N`. Cada `SpellRow` mostra nome (clicar abre a descrição: escola, tempo de conjuração, alcance, componentes, duração, classes, texto e `higher_levels`), etiquetas `ritual` e `concentration`, alternância de preparada (níveis 1 ou mais) e `Remove`. Magia sem linha no compêndio mostra `Unknown spell (<slug>)` e só `Remove`.
- `Cast` (níveis 1 ou mais): abre um seletor inline com os níveis de espaço maiores ou iguais ao da magia que tenham espaço livre (padrão: o menor), e um botão de confirmar. Ao confirmar: `spendSlot(nível)`; em erro mostra a mensagem e para; em sucesso `announceCast`, e se este falhar mostra `Slot spent, but the message could not be posted.` sem desfazer o gasto. A linha passa a mostrar `Cast at level N` (estado só em memória, por magia). `Cast` fica desabilitado quando nenhum nível elegível tem espaço.
- Rolagens da magia a partir de `roll_config`: `attack` verdadeiro mostra o botão `Attack` (valor = `sheet.spellcasting.attack.total`, rótulo `<magia> attack`, chave `spell.<id>.hit`); `damage_dice` válido mostra `Damage` (valor = `castDamageDice(config, nível da magia, nível da conjuração ou da magia)`, rótulo `<magia> damage` ou `<magia> damage (<tipo>)`, chave `spell.<id>.damage`, bônus 0); `save` mostra o texto `DC <valor> <Atributo> save` (sem botão).
- Enquanto `confirmed` for falso e houver alguma sugestão: aviso `Suggested from the spell text - check it`, botão `Confirm` (grava `confirmed: true`) e botão `Edit rolls`. `RollConfigEditor` edita os cinco campos com `validateRollConfig`, mostra a mensagem junto do campo e só grava se for válido.
- `Add spell` abre `SpellPicker`: busca por nome, filtro de nível (`All`, `Cantrips`, 1 a 9) e de classe (`SPELL_CLASSES`), até 30 resultados via `searchSpells`, com a magia já adicionada marcada `Added` e sem botão. Clicar em `Add` chama `addSpell` e mantém o seletor aberto.
- Erros de carregamento (`spellsError`) no topo do bloco, com `role="alert"`; erros de gravação junto da linha.
- Arquivos até cerca de 200 linhas cada.

- [ ] **Step 1: Ler o guia de Server and Client Components** em `node_modules/next/dist/docs/`.

- [ ] **Step 2: Implementar os componentes, ligar `PlayView`, `CharacterSheet` e a página, e apagar `SpellcastingBlock.tsx`.**

- [ ] **Step 3: Verificar tipos, testes e build**

Run: `npm run typecheck && npm test && npm run build`
Expected: tudo passa. O build usa `app/.env.local` apontando para a stack local (ignorado pelo git).

- [ ] **Step 4: Verificação em navegador na stack local.** Stack no ar e migrada (`npx supabase db reset`). Carregar no compêndio local as magias do `seed-data/spells.json` e os itens do `items.json` LIMPO (`insert ... select * from json_populate_recordset(...)` via `psql`). Semear por SQL: mestre, dois jogadores (dono e `other`), campanha, ficha de nível 5 com `cha 18` e `spellcasting_ability` `cha`. Dois contextos (dono e mestre). Seguir a preparação de login e Playwright do `common.md` do workspace da execução. Linhas:

| # | Ação | Esperado |
|---|---|---|
| 1 | Dono adiciona `fireball`, `acid-arrow`, `fire-bolt`, `magic-missile`, `cure-wounds`, `hold-person` | Aparecem agrupadas por nível; `fireball` mostra `Damage 8d6` e `DC <n> Dex save`; `fire-bolt` mostra `Attack` e `Damage 1d10`; `magic-missile` mostra `Damage 1d4+1` sem `Attack`; `hold-person` mostra só `DC <n> Wis save`; todas com o aviso de sugestão |
| 2 | `Edit slots`: nível 1 com 2 e nível 3 com 1 | Marcadores `o o` no nível 1 e `o` no nível 3; no banco, as duas linhas |
| 3 | `Cast` de `fireball` no nível 3 | `used` 1 no nível 3; o log do mestre mostra `<Nome> casts Fireball (level 3 slot)`; `Damage` rola `8d6` com rótulo `<Nome>: Fireball damage (fire)` |
| 4 | Novo `Cast` de `fireball` | `Cast` desabilitado (nenhum nível elegível) |
| 5 | Com o nível 3 esgotado e sem linha de espaço no nível 2, olhar o `Cast` de `acid-arrow` (nível 2) | `Cast` desabilitado, porque nenhum nível igual ou maior que 2 tem espaço livre |
| 6 | Dar ao nível 4 máximo 1 e conjurar `acid-arrow` no nível 4 | `Damage` rola `6d4`; a linha mostra `Cast at level 4` |
| 7 | `Confirm` em uma magia | O aviso some; no banco `roll_config.confirmed` é `true` |
| 8 | `Edit rolls` com dano `abc` | Aparece `Damage must be a dice expression like 1d8.`, nada grava; corrigir para `2d6` grava |
| 9 | Dono e mestre conjuram no nível 1 ao mesmo tempo (dois contextos disparados juntos) | `used` 2 no banco, sem perda; um terceiro `Cast` no nível 1 mostra `No spell slot available at that level.` |
| 10 | `Restore spell slots` | `used` 0 em todos os níveis, no banco |
| 11 | Inserir por SQL uma magia com `spell_slug` `nao-existe` | Linha `Unknown spell (nao-existe)`, remover funciona |
| 12 | Mestre adiciona uma magia com o dono olhando | A linha aparece no dono em menos de 2 segundos, sem recarregar |
| 13 | Truque (`fire-bolt`) | Sem botão `Cast`; sem alternância de preparada; `Attack` rola com rótulo `<Nome>: Fire Bolt attack` |
| 14 | `SpellPicker` filtrando por nível 1 e classe `Wizard` | Só magias de nível 1 de mago; a já adicionada aparece como `Added` |

Registrar no relatório o que foi observado em cada linha. Não afirmar o que não foi visto.

- [ ] **Step 5: Commit**

```bash
git add app/src/components/character app/src/app
git commit -m "Add spells, spell slots and casting to the character sheet"
```

---

### Task 7: Equipamento, CA calculada e ataques de arma, com verificação em navegador

**Files:**
- Create: `app/src/components/character/play/EquipmentBlock.tsx`, `ItemRow.tsx`, `ItemPicker.tsx`, `CustomItemForm.tsx`
- Modify: `app/src/components/character/play/PlayView.tsx`, `CombatBlock.tsx`, `AttacksBlock.tsx`

**Interfaces:**
- Consumes: `useCharacterInventory` (já criado em `PlayView`); `computeArmorClass`, `weaponAttack`, `armorTags`, `totalWeightLb`, `InventoryEntry` de `@/lib/inventory`; `searchItems`; `ComputedSheet`; `formatModifier`; o `RollButton` e os componentes das tasks anteriores.
- Produces:

```tsx
export function EquipmentBlock(props: {
  entries: InventoryEntry[];
  strScore: number;
  inventory: ReturnType<typeof useCharacterInventory>;
}): JSX.Element;
```

`PlayView` calcula, memoizados: `armorClass = computeArmorClass({ dexModifier: sheet.abilities.dex.modifier, entries: inventory.items, adjust: character.armor_class_adjust })` e a lista de ataques de arma com `weaponAttack(entry, { strModifier: sheet.abilities.str.modifier, dexModifier: sheet.abilities.dex.modifier, proficiencyBonus: sheet.proficiencyBonus.total })` para cada item, descartando os nulos. `CombatBlock` recebe `armorClass` e mostra `Armor Class <total>` com a conta em `title` e em `MathLine` quando `showMath` (nunca para partes vazias), mais o aviso `Two armors equipped` ou `Two shields equipped` quando `conflict` não for nulo; deixa de ler `character.armor_class`. `AttacksBlock` recebe `weaponAttacks` e os mostra depois dos ataques manuais, com `Attack` (chave `weapon.<id>.hit`, rótulo `<arma> attack`) e `Damage` (chave `weapon.<id>.damage`, rótulo `<arma> damage (<tipo>)` ou `<arma> damage`), sem alterar os ataques manuais da 2A. O texto vazio `No attacks yet. Add them in Edit.` só aparece quando não há ataques de nenhum tipo.

`EquipmentBlock`, `ItemRow`, `ItemPicker`, `CustomItemForm` (spec seção 6):
- Cabeçalho `Equipment` e `Carrying <n> lb` (`totalWeightLb`), e os botões `Add item` e `Custom item`.
- `ItemRow`: nome (clicar abre a descrição do compêndio, ou as notas do item próprio), alternância `equipped` (itens com `armor` ou `weapon` ou categoria `shield`), alternância `attuned` (qualquer item, o erro de `setAttuned` aparece junto da linha), `quantity` (campo numérico de 1 a 9999), `proficient` (só armas e armaduras), `bonus` (0 a 10, só arma, armadura e escudo), etiquetas de `armorTags(entry, strScore)`, e `Remove` com `window.confirm('Remove <nome>?')` para itens com `bonus` maior que 0 ou notas. Item desconhecido mostra `Unknown item (<slug>)` e só `Remove`.
- `ItemPicker`: busca por nome e filtro de categoria, até 30 resultados via `searchItems`, `Add` chama `addItem({ slug })`.
- `CustomItemForm`: nome (até 80, obrigatório), quantidade e notas; erros junto do campo; chama `addItem({ customName, customNotes, quantity })`.
- Erro de carregamento (`itemsError`) no topo, com `role="alert"`.
- Arquivos até cerca de 200 linhas cada.

- [ ] **Step 1: Implementar os componentes e ligar `PlayView`, `CombatBlock` e `AttacksBlock`.**

- [ ] **Step 2: Verificar tipos, testes e build**

Run: `npm run typecheck && npm test && npm run build`
Expected: tudo passa.

- [ ] **Step 3: Verificação em navegador na stack local** (mesma preparação da Task 6, itens do `items.json` limpo carregados, ficha com Força 10, Destreza 16, nível 5). Linhas:

| # | Ação | Esperado |
|---|---|---|
| 1 | Adicionar `chain-mail` e `srd_shield` e equipar os dois | `Armor Class 18` (16 mais 2); com `Show math` a conta mostra `armor`, `shield` |
| 2 | Adicionar `leather-armor` e equipá-lo | A cota de malha desequipa sozinha; CA 14 mais Destreza +3 mais 2 do escudo |
| 3 | Adicionar `longsword` e equipar | Em `Attacks` aparece a espada longa com `Attack` e `Damage 1d8+<mod>`; rolar o ataque gera `<Nome>: Longsword attack` no log do mestre |
| 4 | Adicionar `rapier` (Finesse) equipado, com Destreza maior que Força | O bônus de ataque usa Destreza |
| 5 | `bonus` 1 na espada longa | Ataque e dano sobem 1 |
| 6 | `bonus` 1 no escudo | CA sobe 1 |
| 7 | Sintonizar três itens e tentar o quarto | Aparece `You can attune to at most 3 items.`, nada muda no banco |
| 8 | `Custom item` `Ring of Protection`, sintonizado | Aparece na lista, não altera a CA; `Remove` pede confirmação por ter notas |
| 9 | Adicionar três itens com peso | `Carrying` mostra a soma |
| 10 | Adicionar `plate-armor` com Força 10 | Etiquetas `Stealth disadvantage` e `Needs Str 15` |
| 11 | Mestre e dono adicionam um item ao mesmo tempo | As duas linhas aparecem nos dois lados |
| 12 | Equipar por SQL duas armaduras ao mesmo tempo | A ficha mostra `Two armors equipped` e usa a de maior CA |
| 13 | Inserir por SQL um item com `item_slug` `nao-existe` | Linha `Unknown item (nao-existe)`; `Remove` funciona; a CA não muda |
| 14 | `ItemPicker` filtrando por categoria `weapon` | Só armas; o item já adicionado aparece marcado |
| 15 | Sem itens equipados e `armor_class_adjust` 2 (por SQL) | `Armor Class` mostra 10 mais Destreza mais 2 |

Registrar no relatório o que foi observado em cada linha.

- [ ] **Step 4: Commit**

```bash
git add app/src/components/character
git commit -m "Add equipment, computed armor class and weapon attacks to the sheet"
```

---

### Task 8: Formulário de edição, remover `armor_class`, limpeza e documentação

**Files:**
- Create: `app/supabase/migrations/20261115140000_characters_drop_armor_class.sql`, `app/src/components/character/edit/formState.test.ts`
- Modify: `app/src/components/character/edit/CombatSection.tsx`, `formState.ts`, `SpellcastingSection.tsx`, `TextsSection.tsx`, `app/src/lib/database.types.ts`, `app/supabase/tests/characters_inventory.test.sql`, `ARCHITECTURE.md`, `app/README.md`

**Interfaces:**
- Consumes: tudo das tasks anteriores. Ler `edit/formState.ts` (`toFormState`, `toPatch`, `SheetFormState`) e `edit/fields.tsx` (`AdjustField`).
- Produces: nada para outras tasks.

Mudanças:
- `SheetFormState` perde `armor_class` e ganha `armor_class_adjust: number` (padrão 0, faixa -20 a 20, lido de `character.armor_class_adjust`). `CombatSection` troca o campo `Armor Class` por `AdjustField` com rótulo `Armor class adjustment` e a dica `Added to the armor class computed from equipped items.`
- `SpellcastingSection`: o rótulo do texto livre vira `Spell notes`. `TextsSection`: `Equipment` vira `Equipment notes`.
- `characters_drop_armor_class.sql`: `alter table public.characters drop column armor_class;` e nada mais.
- Nenhum arquivo em `app/src` pode ler ou gravar `armor_class` da ficha depois desta task (`app/src/lib/compendium.ts` tem um `armor_class` de monstro, não relacionado, e fica).

- [ ] **Step 1: Escrever os testes que falham.** (a) `edit/formState.test.ts`: `toFormState` devolve `armor_class_adjust` igual ao da linha e não tem a chave `armor_class`; `toPatch({ armor_class_adjust: 3 })` devolve `{ armor_class_adjust: 3 }`; um `toPatch` sem a chave não a inclui. (b) Em `characters_inventory.test.sql`, acrescentar uma asserção `hasnt_column('public', 'characters', 'armor_class')` e ajustar o `plan`.

Run: `npm test -- formState && npx supabase test db`
Expected: os dois falham (o teste de banco falha pela coluna ainda existir).

- [ ] **Step 2: Implementar as mudanças de formulário e rótulos.**

- [ ] **Step 3: Escrever a migração, aplicar e testar**

Run: `npx supabase db reset && npx supabase test db`
Expected: todos os arquivos passam.

- [ ] **Step 4: Atualizar `database.types.ts`** removendo só as linhas de `armor_class` de `characters` (`Row`, `Insert`, `Update`); o diff do arquivo deve ter só remoções. Confirmar por `grep -rn "armor_class" app/src` que só restam o `armor_class_adjust` e o campo de monstro.

Run: `npm run typecheck && npm test && npm run build`
Expected: PASS.

- [ ] **Step 5: Verificação em navegador** (mesma preparação, ficha do dono). (a) Em `Edit`, o campo `Armor class adjustment` existe e o `Armor Class` antigo não; definir `+1`, salvar, e o `Armor Class` do modo jogo sobe 1. (b) Os rótulos `Spell notes` e `Equipment notes` aparecem no formulário e no modo jogo. (c) Uma ficha com magias, espaços e itens continua abrindo e editando sem erro. Registrar o observado.

- [ ] **Step 6: Documentar.** `ARCHITECTURE.md` (português, deve ficar com zero em-dash): lista de tabelas com `character_spells`, `character_items`, `character_spell_slots` e a coluna `armor_class_adjust`; canal `inventory:{characterId}:{sufixo aleatório}`; as regras de CA, ataque de arma, magia e sintonização, e onde ficam (`inventory.ts`, `spells.ts`); a decisão de gasto atômico com as duas funções; a limpeza do compêndio e por que existiu; limites conhecidos (armadura e sintonização conferidas só no cliente, magias de projéteis e curas sem sugestão, sem tabela de espaços por classe). `app/README.md` (inglês): as três tabelas, as duas funções, o fluxo de `Cast`, e a nota de que o seed de itens foi limpo e deve ser importado pelo painel `/admin/compendium` (e as magias que faltam, `seed-data/spells.json`, também). Remover de "Known limitations" apenas o item sobre a ficha não estar ligada ao compêndio, depois de conferir que os outros continuam verdadeiros. Verificar que cada arquivo, tabela, função, comando e rótulo citado existe (`grep`).

Run (na raiz do repositório): `git diff HEAD --unified=0 -- ARCHITECTURE.md app/README.md | grep '^+' | grep -c '—'` e `grep -c '—' ARCHITECTURE.md`
Expected: os dois imprimem 0.

- [ ] **Step 7: Commit**

```bash
git add app/supabase app/src ARCHITECTURE.md app/README.md
git commit -m "Replace manual armor class with an adjustment, drop the old column and document the inventory"
```

- [ ] **Step 8 (coordenador, não do subagente): produção.** Com autorização do dono do projeto e na ordem: aplicar a migração A (Task 4); depois de o dono mesclar e o deploy ficar pronto, aplicar a migração B (esta task). Conferir cada uma no banco e rodar o linter de segurança. Lembrar o dono de importar as magias que faltam (`seed-data/spells.json`) pelo painel `/admin/compendium`.
