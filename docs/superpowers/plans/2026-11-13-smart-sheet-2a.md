# Ficha Inteligente 2A - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A ficha de personagem abre em modo jogo, com valores calculados pelas regras, botões que rolam no log da mesa, PV e testes de morte salvos na hora e sincronização em tempo real entre dono e mestre.

**Architecture:** As regras ficam em funções puras em `app/src/lib/` (`sheet.ts`, `sheetRolls.ts`, `sheetForm.ts`). Dois hooks ligam isso ao Supabase: `useCharacter` (estado, gravação parcial, tempo real) e `useSheetRoller` (modo de vantagem, segredo, chamada a `roll_dice`). A interface é dividida em blocos pequenos sob `app/src/components/character/`. O banco muda em duas migrações: uma aditiva no começo e uma que remove as colunas antigas no fim, para que o app compile e funcione depois de cada tarefa.

**Tech Stack:** Next.js 16 (App Router), React 18, TypeScript, Tailwind, Supabase (Postgres, RLS, Realtime), Vitest, pgTAP via Supabase CLI.

**Spec:** `docs/superpowers/specs/2026-11-13-smart-sheet-design.md`. Ler inteira. O roteiro geral está em `docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md` (seção 4, princípios).

## Global Constraints

- Todos os comandos rodam a partir de `app/`, salvo indicação contrária.
- Antes de escrever código Next.js ou React, ler o guia relevante em `app/node_modules/next/dist/docs/` (exigência do `app/AGENTS.md`).
- Textos da interface em inglês. Documentação em português, exceto `app/README.md`, que é em inglês.
- Nunca usar em-dash em texto novo. Usar hífen.
- Sem dependências novas. Sem bibliotecas de teste de componente React.
- Ajuste manual: inteiro entre -20 e 20, padrão 0. Nível entre 1 e 20. No máximo 20 ataques por ficha. Nome de ataque até 60 caracteres, tipo de dano até 30.
- Rótulo de rolagem: `<Nome do personagem>: <o quê>`, com o nome cortado em 60 caracteres.
- Vantagem é `2d20kh1`, desvantagem é `2d20kl1`.
- Nenhuma migração vai ao projeto Supabase de produção (`xmmuneqqylatynfogids`) por subagente. Sem `supabase link` e sem `supabase db push`. Desenvolver e testar na stack local.
- Nunca editar um arquivo de migração já existente.
- Canais de tempo real usam tópico único por instância: `<prefixo>:<id>:<crypto.randomUUID()>`, como em `app/src/lib/useCampaignChat.ts`.
- Linhas vindas do Supabase são convertidas no limite com `as unknown as <Tipo>`, como o resto do app faz.

## Desvios da spec, decididos aqui

1. **Duas migrações em vez de uma.** A primeira só acrescenta. A segunda, na última tarefa, remove `proficiency_bonus`, `spell_save_dc` e `spell_attack_bonus`. Motivo: o formulário antigo usa essas colunas até ser substituído, e cada tarefa precisa terminar com o app compilando.
2. **Composição do valor por um controle `Show math`**, além do atributo `title`. A spec pede "ao passar o mouse ou tocar". Um interruptor no topo que mostra a conta sob cada valor funciona igual em mouse e toque.
3. **Clique repetido durante uma rolagem é ignorado.** A spec não cobre. Evita duas rolagens por clique duplo.

## Review Focus

1. Modificador negativo ou zero: atributo 8 rola `1d20-1`, atributo 10 rola `1d20` sem termo constante. Teste na Task 1.
2. `attacks` no formato antigo (`{name, bonus, damage}`) ou com lixo no JSON: a ficha abre e mostra o que conseguir ler, sem quebrar. Teste na Task 1.
3. PV: dano maior que temporário mais atual para em 0; cura com PV atual já acima do máximo não reduz o PV. Teste na Task 1.
4. Jogador que não é o dono continua sem ler nem alterar a ficha depois das migrações. Teste na Task 2.
5. Editar um texto da ficha enquanto o mestre aplica dano não desfaz o dano. Teste na Task 1 (funções puras) e verificação em navegador na Task 5.

## File Structure

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `app/src/lib/sheet.ts` | Criar | Valores derivados, ajustes, ataques estruturados, regras de PV |
| `app/src/lib/sheet.test.ts` | Criar | Testes de `sheet.ts` |
| `app/src/lib/sheetRolls.ts` | Criar | Termos e rótulos das rolagens da ficha |
| `app/src/lib/sheetRolls.test.ts` | Criar | Testes de `sheetRolls.ts` |
| `app/src/lib/sheetForm.ts` | Criar | Diferença e reconciliação entre formulário e linha remota |
| `app/src/lib/sheetForm.test.ts` | Criar | Testes de `sheetForm.ts` |
| `app/supabase/migrations/20261113120000_characters_smart_sheet.sql` | Criar | Colunas de ajuste, restrições, tempo real |
| `app/supabase/tests/characters_smart_sheet.test.sql` | Criar | Testes pgTAP da ficha |
| `app/src/lib/database.types.ts` | Modificar | Tipos após cada migração |
| `app/src/lib/useCharacter.ts` | Criar | Estado da ficha, gravação parcial, tempo real |
| `app/src/lib/useSheetRoller.ts` | Criar | Modo de rolagem, segredo, chamada a `roll_dice` |
| `app/src/components/character/CharacterSheet.tsx` | Criar | Alterna modo jogo e modo edição |
| `app/src/components/character/play/*.tsx` | Criar | Blocos do modo jogo |
| `app/src/components/character/edit/*.tsx` | Criar | Seções do formulário |
| `app/src/components/CharacterSheetForm.tsx` | Remover (Task 5) | Substituído |
| `app/src/app/campaigns/[id]/characters/[characterId]/page.tsx` | Modificar | Monta `CharacterSheet` e `ChatPanel` |
| `app/supabase/migrations/20261113130000_characters_drop_manual_bonuses.sql` | Criar (Task 6) | Remove as três colunas antigas |
| `app/src/lib/dnd.ts` | Modificar (Task 6) | Remove os helpers antigos |
| `ARCHITECTURE.md`, `app/README.md` | Modificar (Task 6) | Documentação |

---

### Task 1: Regras da ficha em funções puras

**Files:**
- Create: `app/src/lib/sheet.ts`, `app/src/lib/sheet.test.ts`, `app/src/lib/sheetRolls.ts`, `app/src/lib/sheetRolls.test.ts`, `app/src/lib/sheetForm.ts`, `app/src/lib/sheetForm.test.ts`

**Interfaces:**
- Consumes: `ABILITIES`, `SKILLS`, `AbilityKey`, `SkillProficiencyLevel`, `abilityModifier`, `formatModifier` de `@/lib/dnd`; `Term`, `parseDiceExpression`, `DICE_LIMITS` de `@/lib/dice`. Não importar `CharacterRow` nem nada de `database.types`.
- Produces, de `@/lib/sheet`:

```ts
export const ADJUST_MIN = -20;
export const ADJUST_MAX = 20;
export const MAX_ATTACKS = 20;

// Subconjunto estrutural da linha de characters. Campos jsonb chegam como unknown.
export type SheetInput = {
  name: string;
  level: number;
  str_score: number; dex_score: number; con_score: number;
  int_score: number; wis_score: number; cha_score: number;
  saving_throw_proficiencies: unknown;   // AbilityKey[]
  skill_proficiencies: unknown;          // Record<skillKey, 'proficient' | 'expertise'>
  initiative_bonus: number;              // ajuste da iniciativa
  proficiency_bonus_adjust: number;
  spellcasting_ability: string | null;
  spell_save_dc_adjust: number;
  spell_attack_adjust: number;
  roll_adjustments: unknown;             // Record<'ability.str' | 'save.dex' | 'skill.stealth', number>
  attacks: unknown;                      // SheetAttack[]
};

export type Part = { label: string; value: number };
export type Computed = { total: number; parts: Part[] };

export type SheetAttack = {
  name: string;
  ability: AbilityKey;
  proficient: boolean;
  attack_adjust: number;
  damage_dice: string;
  damage_ability: boolean;
  damage_adjust: number;
  damage_type: string;
};

export type ComputedSheet = {
  proficiencyBonus: Computed;
  abilities: Record<AbilityKey, { score: number; modifier: number; check: Computed; save: Computed; saveProficient: boolean }>;
  skills: Record<string, Computed & { proficiency: SkillProficiencyLevel | null }>;
  passivePerception: number;
  initiative: Computed;
  spellcasting: { ability: AbilityKey; saveDc: Computed; attack: Computed } | null;
  attacks: { attack: SheetAttack; toHit: Computed; damageBonus: Computed }[];
};

export function clampAdjust(value: unknown): number;                    // inteiro em [-20, 20]; qualquer outra coisa vira 0; fora da faixa é cortado
export function readAdjustment(raw: unknown, key: string): number;      // lê roll_adjustments[key] com clampAdjust
export function proficiencyBonusForLevel(level: number): number;        // 2 + floor((nível - 1) / 4), com nível cortado em [1, 20]
export function computeSheet(input: SheetInput): ComputedSheet;
export function describeParts(c: Computed, opts?: { signed?: boolean }): string;
export function parseSheetAttacks(raw: unknown): SheetAttack[];
export function validateAttack(attack: SheetAttack): string | null;     // null = válido
export function applyDamage(hp: { current: number; temp: number }, amount: number): { current: number; temp: number };
export function applyHealing(hp: { current: number; max: number }, amount: number): number;
```

Regras de `parts` (ordem fixa, e partes de valor 0 são omitidas, exceto a do atributo):
- Rótulos: atributo em três letras (`Str`, `Dex`, `Con`, `Int`, `Wis`, `Cha`), `proficiency`, `expertise` (valor = 2x o bônus de proficiência), `adjustment`, `base` (o 8 da CD), `level` (a parte do nível no bônus de proficiência).
- Bônus de proficiência: `level`, `adjustment`.
- Teste de atributo: atributo, `adjustment` (`ability.<key>`).
- Resistência: atributo, `proficiency` se proficiente, `adjustment` (`save.<key>`).
- Perícia: atributo, `proficiency` ou `expertise`, `adjustment` (`skill.<key>`).
- Iniciativa: `Dex`, `adjustment` (`initiative_bonus`).
- CD de magia: `base` 8, `proficiency`, atributo, `adjustment`.
- Ataque de magia: `proficiency`, atributo, `adjustment`.
- Ataque: atributo, `proficiency` se `proficient`, `adjustment`.
- Bônus de dano: atributo se `damage_ability`, `adjustment`. Sem partes, total 0.
- `proficiency` usa sempre o total do bônus de proficiência, já com o ajuste dele.

`describeParts`: `signed` padrão `true`. Formato `"<total> = <parte>, <parte>"`. Total e partes com sinal (`+3`, `-1`, `+0`), exceto quando `signed` é `false`: aí o total e a parte `base` saem sem sinal. Exemplos exatos:
- `{ total: 7, parts: [Dex 3, proficiency 3, adjustment 1] }` → `+7 = +3 Dex, +3 proficiency, +1 adjustment`
- CD com `signed: false`: `15 = 8 base, +3 proficiency, +3 Int, +1 adjustment`
- Só o atributo: `-1 = -1 Str`

`parseSheetAttacks`: devolve `[]` se `raw` não for array. Ignora entradas que não sejam objeto ou sem `name` texto não vazio. Para cada entrada válida, preenche o que faltar ou vier errado com os padrões `ability: 'str'`, `proficient: true`, `attack_adjust: 0`, `damage_dice: ''`, `damage_ability: true`, `damage_adjust: 0`, `damage_type: ''`. Ajustes passam por `clampAdjust`. Corta em 20 entradas. Uma entrada antiga `{ name: 'Sword', bonus: '+5', damage: '1d8+3' }` vira um ataque com `name: 'Sword'` e todos os padrões.

`validateAttack`, mensagens exatas:

| Condição | Mensagem |
|---|---|
| Nome vazio após trim | `Give the attack a name.` |
| Nome com mais de 60 caracteres | `Attack name is too long (max 60 characters).` |
| Tipo de dano com mais de 30 caracteres | `Damage type is too long (max 30 characters).` |
| `damage_dice` não vazio e inválido (`parseDiceExpression` falha, tem rótulo, ou não tem nenhum termo de dado) | `Damage must be a dice expression like 1d8.` |

`applyDamage`: `amount` menor ou igual a 0 ou não inteiro devolve o mesmo valor. Consome `temp` primeiro, depois `current`, que para em 0.
`applyHealing`: `amount` menor ou igual a 0 ou não inteiro devolve `current`. Devolve `max(current, min(max, current + amount))`.

- Produces, de `@/lib/sheetRolls`:

```ts
export type RollMode = 'normal' | 'advantage' | 'disadvantage';

export function d20Terms(modifier: number, mode: RollMode): Term[];
export function damageTerms(damageDice: string, bonus: number): Term[] | null;  // null se o dado for vazio ou inválido
export function rollLabel(characterName: string, what: string): string;
export function modeFromClick(event: { shiftKey: boolean; altKey: boolean }, selected: RollMode): RollMode;
```

- `d20Terms`: primeiro termo `1d20`, `2d20kh1` ou `2d20kl1`. Modificador diferente de 0 acrescenta um termo constante com `sign` 1 ou -1 e `value` absoluto. Modificador 0 não acrescenta termo.
- `damageTerms`: usa os termos de `parseDiceExpression(damageDice)` e acrescenta a constante do bônus pela mesma regra. Devolve `null` nas condições inválidas de `validateAttack` ou se o total passar de 20 termos.
- `rollLabel`: `` `${nome}: ${what}` `` com o nome após trim e cortado em 60 caracteres. Nome vazio vira `Character`.
- `modeFromClick`: só Shift → `advantage`. Só Alt → `disadvantage`. Os dois ou nenhum → `selected`.

- Produces, de `@/lib/sheetForm`:

```ts
// Chaves cujo valor em form difere do baseline (comparação por JSON.stringify).
export function diffForm<T extends Record<string, unknown>>(baseline: T, form: T): Partial<T>;

// Aplica uma linha remota nova: chaves não alteradas pelo usuário recebem o valor remoto
// em baseline e em form; chaves alteradas mantêm o valor do usuário em form e
// atualizam só o baseline. Chaves de incoming que não existem em baseline são ignoradas.
export function rebaseForm<T extends Record<string, unknown>>(
  baseline: T, form: T, incoming: Partial<T>,
): { baseline: T; form: T };
```

- [ ] **Step 1: Escrever os testes que falham** nos três arquivos de teste, cobrindo no mínimo:

`sheet.test.ts`, com uma ficha base de nível 5, `str 8, dex 16, con 14, int 10, wis 12, cha 18`, resistências `['dex', 'cha']`, perícias `{ stealth: 'expertise', perception: 'proficient' }`, conjuração `cha`, todos os ajustes 0:

| Caso | Esperado |
|---|---|
| `proficiencyBonusForLevel` para 1, 4, 5, 8, 9, 13, 17, 20 | 2, 2, 3, 3, 4, 5, 6, 6 |
| `proficiencyBonusForLevel` para 0, -3, 25 | 2, 2, 6 |
| `proficiencyBonus.total` | 3 |
| `abilities.str.modifier`, `abilities.dex.modifier` | -1, 3 |
| `abilities.str.check.total` | -1 |
| `abilities.dex.save.total` e `saveProficient` | 6, true |
| `abilities.str.save.total` e `saveProficient` | -1, false |
| `skills.stealth.total` e `proficiency` | 9, `'expertise'` |
| `skills.perception.total` | 4 |
| `skills.athletics.total` e `proficiency` | -1, null |
| `passivePerception` | 14 |
| `initiative.total` | 3 |
| `spellcasting.saveDc.total`, `spellcasting.attack.total` | 15, 7 |
| `spellcasting` com `spellcasting_ability` nulo ou `'foo'` | null |
| Com `proficiency_bonus_adjust: 1` | `proficiencyBonus.total` 4, `skills.stealth.total` 11, `spellcasting.saveDc.total` 16 |
| Com `roll_adjustments: { 'skill.stealth': 2, 'save.dex': -1, 'ability.str': 1 }` | 11, 5, 0 |
| Com `roll_adjustments: { 'skill.stealth': 99, 'save.dex': 'x', 'ability.str': 1.5 }` | ajustes 20, 0, 0 |
| Com `roll_adjustments` igual a `null`, `[]` ou `'x'` | todos os ajustes 0, sem erro |
| `skills.stealth.parts` | `[{ label: 'Dex', value: 3 }, { label: 'expertise', value: 6 }]` |
| `describeParts` | os três exemplos exatos acima |
| Ataque `{ ability: 'dex', proficient: true, attack_adjust: 1, damage_ability: true, damage_adjust: 0 }` | `toHit.total` 7, `damageBonus.total` 3 |
| Ataque com `proficient: false` e `damage_ability: false` | `toHit.total` 3, `damageBonus.total` 0 com `parts` vazio |
| `parseSheetAttacks` | não array → `[]`; entrada antiga → padrões; `null`, número e objeto sem nome são ignorados; 25 entradas → 20 |
| `validateAttack` | uma linha por mensagem da tabela; `damage_dice` `''`, `'1d8'`, `'2d6+1'` válidos; `'abc'`, `'5'`, `'1d8 # x'` inválidos |
| `applyDamage({ current: 10, temp: 5 }, 3)` | `{ current: 10, temp: 2 }` |
| `applyDamage({ current: 10, temp: 5 }, 8)` | `{ current: 7, temp: 0 }` |
| `applyDamage({ current: 10, temp: 5 }, 100)` | `{ current: 0, temp: 0 }` |
| `applyDamage` com 0, -4 e 2.5 | valor inalterado |
| `applyHealing({ current: 5, max: 20 }, 10)` | 15 |
| `applyHealing({ current: 18, max: 20 }, 10)` | 20 |
| `applyHealing({ current: 25, max: 20 }, 3)` | 25 |
| `applyHealing` com 0, -4 e 2.5 | `current` inalterado |

`sheetRolls.test.ts`:

| Caso | Esperado |
|---|---|
| `d20Terms(5, 'normal')` | dado `1d20` sem `keep`, constante `+5` |
| `d20Terms(-1, 'normal')` | dado `1d20`, constante com `sign: -1, value: 1` |
| `d20Terms(0, 'normal')` | um único termo, o dado |
| `d20Terms(2, 'advantage')` | dado `count: 2, sides: 20, keep: { mode: 'h', n: 1 }`, constante `+2` |
| `d20Terms(2, 'disadvantage')` | `keep: { mode: 'l', n: 1 }` |
| `formatTerms(d20Terms(-1, 'disadvantage'))` | `'2d20kl1-1'` |
| `damageTerms('1d8', 3)` formatado | `'1d8+3'` |
| `damageTerms('2d6+1', -2)` formatado | `'2d6+1-2'` |
| `damageTerms('1d8', 0)` formatado | `'1d8'` |
| `damageTerms` com `''`, `'abc'`, `'5'`, `'1d8 # x'` | `null` |
| `rollLabel('Aria', 'Stealth')` | `'Aria: Stealth'` |
| `rollLabel('  ', 'Stealth')` | `'Character: Stealth'` |
| `rollLabel` com nome de 80 caracteres | nome cortado em 60 |
| `modeFromClick` | Shift → `advantage`; Alt → `disadvantage`; ambos com `selected` `'disadvantage'` → `disadvantage`; nenhum com `selected` `'advantage'` → `advantage` |

`sheetForm.test.ts`:

| Caso | Esperado |
|---|---|
| `diffForm` com formulário igual ao baseline | `{}` |
| `diffForm` com `name` e um array alterados | só essas duas chaves, com os valores do formulário |
| `diffForm` com array de mesmo conteúdo e outra referência | `{}` |
| `rebaseForm` com usuário alterando `ideals` e remoto alterando `hit_points_current` | `form.hit_points_current` e `baseline.hit_points_current` com o valor remoto; `form.ideals` mantido; depois `diffForm` devolve só `ideals` |
| `rebaseForm` com usuário e remoto alterando a mesma chave | `form` mantém o valor do usuário, `baseline` recebe o remoto, e `diffForm` ainda devolve a chave |
| `rebaseForm` com chave de `incoming` que não existe no baseline | ignorada |

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npm test`
Expected: FAIL, os três módulos não existem.

- [ ] **Step 3: Implementar `sheet.ts`, `sheetRolls.ts` e `sheetForm.ts`** conforme o bloco de Interfaces.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npm test && npm run typecheck`
Expected: PASS, saída limpa.

- [ ] **Step 5: Commit**

```bash
git add app/src/lib/sheet.ts app/src/lib/sheet.test.ts app/src/lib/sheetRolls.ts app/src/lib/sheetRolls.test.ts app/src/lib/sheetForm.ts app/src/lib/sheetForm.test.ts
git commit -m "Add pure rules for the smart character sheet"
```

---

### Task 2: Migração aditiva da tabela `characters`

**Files:**
- Create: `app/supabase/migrations/20261113120000_characters_smart_sheet.sql`, `app/supabase/tests/characters_smart_sheet.test.sql`
- Modify: `app/src/lib/database.types.ts`

**Interfaces:**
- Consumes: tabela `public.characters` e suas políticas (ver `20260916164000_characters.sql` e `20260916174500_characters_dnd_format.sql`), `is_campaign_dm`, `is_campaign_member`.
- Produces: colunas novas em `characters`, usadas pelas tarefas seguintes com estes nomes exatos:

| Coluna | Definição |
|---|---|
| `proficiency_bonus_adjust` | `int not null default 0`, `check (... between -20 and 20)` |
| `spell_save_dc_adjust` | idem |
| `spell_attack_adjust` | idem |
| `roll_adjustments` | `jsonb not null default '{}'`, `check (jsonb_typeof(roll_adjustments) = 'object')` |

Restrições novas em colunas existentes: `initiative_bonus between -20 and 20`; `level between 1 and 20`; `spellcasting_ability is null or spellcasting_ability in ('str','dex','con','int','wis','cha')`; `jsonb_typeof(attacks) = 'array'`.

Fim da migração: `alter publication supabase_realtime add table public.characters;`

Esta migração não remove nenhuma coluna e não altera políticas nem privilégios.

- [ ] **Step 1: Subir a stack local**

Run: `(dockerd > /tmp/dockerd.log 2>&1 &)` se `docker ps` falhar, esperar 10 segundos, depois `npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta` e `npx supabase db reset`.
Expected: as 14 migrações existentes aplicadas.

- [ ] **Step 2: Escrever os testes pgTAP que falham** em `supabase/tests/characters_smart_sheet.test.sql`

Mesma estrutura e mesma técnica de troca de usuário de `supabase/tests/chat_messages.test.sql` (ler esse arquivo). Preparação: usuários `dm`, `owner`, `other` (jogador da campanha que não é dono) e `outsider`; uma campanha; uma ficha de `owner`.

| # | Como | Ação | Esperado |
|---|---|---|---|
| 1 | postgres | colunas novas | `has_column` para as quatro, e `col_default_is` `0` ou `'{}'` |
| 2 | owner | `update` com `proficiency_bonus_adjust = 21`, e com `-21` | `throws_ok` 23514 (dois testes) |
| 3 | owner | `spell_save_dc_adjust = 21`, `spell_attack_adjust = -21`, `initiative_bonus = 21` | `throws_ok` 23514 (três testes) |
| 4 | owner | `level = 0`, `level = 21` | `throws_ok` 23514 (dois testes) |
| 5 | owner | `spellcasting_ability = 'foo'` | `throws_ok` 23514 |
| 6 | owner | `spellcasting_ability = 'cha'`, depois `null` | aceitos (dois testes) |
| 7 | owner | `roll_adjustments = '[]'` | `throws_ok` 23514 |
| 8 | owner | `attacks = '{}'` | `throws_ok` 23514 |
| 9 | owner | `update` de `hit_points_current` e de `roll_adjustments = '{"skill.stealth": 2}'` | valores gravados (dois testes) |
| 10 | dm | `update` de `hit_points_current` | valor gravado |
| 11 | other | `select` da ficha | `is_empty` |
| 12 | other | `update` de `hit_points_current` | valor inalterado, conferido como postgres |
| 13 | outsider | `select` da ficha | `is_empty` |
| 14 | postgres | publicação | `characters` está em `supabase_realtime` |

- [ ] **Step 3: Rodar e confirmar a falha**

Run: `npx supabase test db`
Expected: o arquivo novo falha (colunas inexistentes). `chat_messages.test.sql` continua passando.

- [ ] **Step 4: Escrever a migração.**

- [ ] **Step 5: Aplicar e testar**

Run: `npx supabase db reset && npx supabase test db`
Expected: os dois arquivos de teste passam.

- [ ] **Step 6: Atualizar `database.types.ts`**

Gerar com `npx supabase gen types typescript --local` em um arquivo fora do repositório e copiar para `src/lib/database.types.ts` só as linhas novas da tabela `characters` (em `Row`, `Insert` e `Update`), no formato já usado pelo arquivo. O diff deve ter só adições.

Run: `npm run typecheck && npm test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add app/supabase/migrations/20261113120000_characters_smart_sheet.sql app/supabase/tests/characters_smart_sheet.test.sql app/src/lib/database.types.ts
git commit -m "Add adjustment columns and realtime to characters"
```

---

### Task 3: Hooks `useCharacter` e `useSheetRoller`

**Files:**
- Create: `app/src/lib/useCharacter.ts`, `app/src/lib/useSheetRoller.ts`

**Interfaces:**
- Consumes: `createClient` de `@/lib/supabase/client`; `CharacterRow` de `@/lib/types`; `Database` de `@/lib/database.types`; `d20Terms`, `damageTerms`, `rollLabel`, `modeFromClick`, `RollMode` de `@/lib/sheetRolls`; `RollPayload` de `@/lib/dice`; RPC `roll_dice(p_campaign_id, p_terms, p_label, p_visibility)`. Ler `app/src/lib/useCampaignChat.ts` e seguir o mesmo padrão de efeito, tópico único e reconexão.
- Produces:

```ts
// useCharacter.ts
export type CharacterPatch = Database['public']['Tables']['characters']['Update'];
export type SheetStatus = 'connecting' | 'live' | 'reconnecting';

export function useCharacter(initial: CharacterRow): {
  character: CharacterRow;
  status: SheetStatus;
  deleted: boolean;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
};

// useSheetRoller.ts
export type RollOutcome =
  | { key: string; roll: RollPayload }
  | { key: string; error: string };

export function useSheetRoller(campaignId: string, characterName: string): {
  mode: RollMode;
  setMode: (mode: RollMode) => void;
  secret: boolean;
  setSecret: (secret: boolean) => void;
  pending: boolean;
  last: RollOutcome | null;
  rollD20: (key: string, what: string, modifier: number, event?: { shiftKey: boolean; altKey: boolean }) => Promise<void>;
  rollDamage: (key: string, what: string, damageDice: string, bonus: number) => Promise<void>;
};
```

`useCharacter`:
- `save` aplica o patch no estado na hora, envia `update(patch).eq('id', id)` e, em erro, devolve as chaves do patch aos valores anteriores e retorna `{ error: 'Could not save. Try again.' }`. Patch vazio retorna `{ error: null }` sem chamar o banco.
- Canal `` `character:${id}:${crypto.randomUUID()}` `` com `postgres_changes` em `characters`: `UPDATE` filtrado por `id=eq.${id}` mescla `payload.new` no estado; `DELETE` sem filtro marca `deleted` quando `payload.old.id` é o id da ficha.
- `status` com a mesma máquina de estados do chat. A cada `SUBSCRIBED` depois do primeiro, buscar a linha de novo: se vier, substitui o estado; se não vier linha, marca `deleted`.
- Trocar `initial.id` reinicia tudo. Limpeza com `supabase.removeChannel`.

`useSheetRoller`:
- `key` identifica o botão clicado, para o retorno visual aparecer junto dele (por exemplo `skill.stealth`, `attack.0.hit`).
- `rollD20` calcula o modo com `modeFromClick(event, mode)` quando há evento, senão usa `mode`. Depois de uma rolagem de d20 bem sucedida, `mode` volta a `'normal'`. `rollDamage` ignora o modo e não o altera.
- Visibilidade: `secret` → `'gm'`, senão `'public'`. `secret` não muda sozinho.
- Enquanto uma rolagem está em andamento (`pending`), novas chamadas são ignoradas.
- `last` recebe o resultado e volta a `null` depois de 4 segundos. Uma rolagem nova substitui o `last` anterior e reinicia o tempo. O temporizador é limpo ao desmontar.
- Erro da RPC, ou `damageTerms` devolvendo `null`: `last = { key, error: 'Could not roll. Try again.' }`.

- [ ] **Step 1: Ler o guia de Client Components** em `node_modules/next/dist/docs/`.

- [ ] **Step 2: Implementar os dois hooks.** Sem teste unitário: a lógica testável está na Task 1, e o comportamento é verificado em navegador na Task 4.

- [ ] **Step 3: Verificar**

Run: `npm run typecheck && npm test`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add app/src/lib/useCharacter.ts app/src/lib/useSheetRoller.ts
git commit -m "Add character sync and sheet roller hooks"
```

---

### Task 4: Modo jogo

**Files:**
- Create: `app/src/components/character/CharacterSheet.tsx`, `app/src/components/character/play/PlayView.tsx`, `RollButton.tsx`, `RollToolbar.tsx`, `AbilitiesBlock.tsx`, `SkillsBlock.tsx`, `CombatBlock.tsx`, `AttacksBlock.tsx`, `SpellcastingBlock.tsx`, `TextBlock.tsx` (todos em `play/`)
- Modify: `app/src/app/campaigns/[id]/characters/[characterId]/page.tsx`

**Interfaces:**
- Consumes: `useCharacter`, `useSheetRoller`; `computeSheet`, `describeParts`, `applyDamage`, `applyHealing`, `ComputedSheet` de `@/lib/sheet`; `ABILITIES`, `SKILLS`, `formatModifier` de `@/lib/dnd`; `ChatPanel` e `ChatMember` (ver como `app/src/app/campaigns/[id]/page.tsx` monta o painel e busca os membros); o `CharacterSheetForm` existente, sem alterá-lo.
- Produces:

```tsx
export function CharacterSheet(props: {
  character: CharacterRow;
  campaignId: string;
  isDm: boolean;
  canDelete: boolean;
  players: { user_id: string; display_name: string }[];
}): JSX.Element;
```

`CharacterSheet`:
- Estado `mode: 'play' | 'edit'`, começando em `'play'`. Usa `useCharacter(props.character)`.
- Cabeçalho com o indicador de conexão (mesmo estilo do tabuleiro: `Live`, `Connecting...`, `Reconnecting...`) e o botão `Edit`, ou `Back to play` quando em edição.
- Em `'edit'`, nesta tarefa, renderiza o `CharacterSheetForm` antigo com `key={character.updated_at}` e as mesmas props de hoje. A Task 5 troca isso.
- Se `deleted`: mostra `This sheet was deleted.` e um link `Back to campaign`, no lugar da ficha.

`RollButton`: props `{ label: string; value: string; title?: string; outcome: RollOutcome | null; myKey: string; onRoll: (e: React.MouseEvent) => void; disabled?: boolean }`. É um `<button type="button">`. Quando `outcome?.key === myKey`, mostra junto ao botão o total e os dados (`17 [14]`, ou `17 [14, 3]` com o descartado riscado), ou a mensagem de erro com `role="alert"`.

`RollToolbar`: seletor de três estados `Normal` / `Advantage` / `Disadvantage` (botões com `aria-pressed`), caixa `Secret`, interruptor `Show math`.

Blocos do `PlayView` (todos recebem a ficha calculada e o roller):
- `AbilitiesBlock`: os seis atributos com valor e modificador. Dois botões por atributo: `Check` e `Save`. Resistência proficiente tem um marcador visual. Rótulos de rolagem: `Strength check`, `Strength save` (nome completo do atributo, de `ABILITIES`).
- `SkillsBlock`: as 18 perícias, cada uma um botão com o total. Marcador para proficiência e outro para especialização. Rótulo: o nome da perícia. Abaixo, `Passive Perception` sem botão.
- `CombatBlock`: `Armor Class`, `Speed`, `Proficiency Bonus` sem botão; botão `Initiative`; PV (`current / max`, mais `temp` quando maior que 0); campo de quantidade (inteiro de 1 a 9999) com `Damage` e `Heal`; campo `Temp HP`; testes de morte com três marcadores `Successes` e três `Failures` clicáveis, e botão `Death save` (d20 puro, rótulo `Death save`).
- `AttacksBlock`: por ataque, o nome, um botão com o bônus de ataque (rótulo `<nome> attack`) e, se `damage_dice` não for vazio, um botão com a expressão de dano e o tipo (rótulo `<nome> damage`, ou `<nome> damage (<tipo>)` quando houver tipo). Sem ataques: `No attacks yet. Add them in Edit.`
- `SpellcastingBlock`: só aparece com atributo de conjuração. Mostra `Spell save DC` sem botão e o botão `Spell attack`. Abaixo, o texto livre de magias.
- `TextBlock`: título e texto somente leitura com quebras de linha preservadas. Usado para `Features & Traits`, `Equipment`, `Proficiencies & Languages`, `Personality Traits`, `Ideals`, `Bonds`, `Flaws`. Texto vazio esconde o bloco.

Gravações dos controles rápidos, sempre com `save` e só as colunas alteradas:
- `Damage`: `applyDamage` → `{ hit_points_current, hit_points_temp }`.
- `Heal`: `applyHealing` → `{ hit_points_current }`.
- `Temp HP`: `{ hit_points_temp }`, inteiro de 0 a 9999, gravado ao sair do campo.
- Marcadores de morte: clicar no n-ésimo define o total em n; clicar no último marcado reduz em 1. Grava `{ death_save_successes }` ou `{ death_save_failures }`.
- Erro de `save`: mostrar a mensagem devolvida, com `role="alert"`, junto ao bloco de combate.

`Show math` ligado: sob cada valor rolável e sob bônus de proficiência e CD aparece `describeParts` (CD com `signed: false`). Desligado: o mesmo texto fica só no atributo `title`.

Página: buscar todos os membros da campanha e montar `<ChatPanel>` do mesmo jeito que a página da campanha faz, dar `lg:mr-80` ao `<main>`, e trocar `CharacterSheetForm` por `CharacterSheet`. O cabeçalho da página (link de volta, nome, aviso de visibilidade) continua.

- [ ] **Step 1: Ler o guia de Server and Client Components** em `node_modules/next/dist/docs/`.

- [ ] **Step 2: Implementar os componentes e ligar a página.**

- [ ] **Step 3: Verificar tipos, testes e build**

Run: `npm run typecheck && npm test && npm run build`
Expected: tudo passa. O build usa `app/.env.local` apontando para a stack local (ignorado pelo git).

- [ ] **Step 4: Verificação em navegador na stack local**

Stack local no ar e migrada (`npx supabase db reset`). Script Playwright fora do repositório. Criar usuários pela API de administração do GoTrue local e entrar pelo endpoint de senha, gravando o cookie `sb-127-auth-token` no formato `base64-` mais o JSON da sessão em base64url, como foi feito para o chat. Semear por SQL: mestre, jogador dono, uma campanha e uma ficha de nível 5 com `dex 16`, `str 8`, perícia `stealth` com especialização, conjuração `cha` e um ataque com `damage_dice` `1d8`. Dois contextos: mestre e dono, os dois na página da ficha.

| # | Ação | Esperado |
|---|---|---|
| 1 | Dono abre a ficha | Modo jogo, indicador `Live`, Stealth mostra `+9` |
| 2 | Dono clica em Stealth | Resultado junto ao botão por cerca de 4 segundos; no painel do mestre aparece `<nome>: Stealth` com `1d20+9` |
| 3 | Dono escolhe `Advantage` e clica em um teste de Força | Log mostra `2d20kh1-1` com um dado riscado; o seletor volta a `Normal` |
| 4 | Dono faz Shift+clique em Initiative | Log mostra `2d20kh1+3`; o seletor não muda |
| 5 | Dono marca `Secret` e rola uma perícia | Mestre vê com `Secret roll`; conferir por SQL que a linha tem `visibility = 'gm'` |
| 6 | Dono rola o ataque e o dano | Dois itens no log, o de dano com `1d8+3` |
| 7 | Mestre aplica `Damage` 7 na ficha | O PV do dono muda em menos de 2 segundos, sem recarregar |
| 8 | Dono aplica `Heal` 100 | PV vai ao máximo, não passa |
| 9 | Dono marca dois sucessos de morte | Mestre vê os dois marcadores |
| 10 | Dono dá dois cliques rápidos em uma perícia | Uma única rolagem nova no banco |
| 11 | Dono liga `Show math` | Aparece `+9 = +3 Dex, +6 expertise` sob Stealth |
| 12 | Dono clica em `Edit` | O formulário antigo aparece; `Back to play` volta |

Registrar no relatório o que foi observado em cada linha. Não afirmar o que não foi visto.

- [ ] **Step 5: Commit**

```bash
git add app/src/components/character "app/src/app/campaigns/[id]/characters/[characterId]/page.tsx"
git commit -m "Add play mode to the character sheet"
```

---

### Task 5: Modo edição

**Files:**
- Create: `app/src/components/character/edit/EditForm.tsx`, `IdentitySection.tsx`, `AbilitiesSection.tsx`, `CombatSection.tsx`, `AttacksSection.tsx`, `SpellcastingSection.tsx`, `TextsSection.tsx`, `formState.ts` (todos em `edit/`)
- Modify: `app/src/components/character/CharacterSheet.tsx`
- Delete: `app/src/components/CharacterSheetForm.tsx`

**Interfaces:**
- Consumes: `diffForm`, `rebaseForm` de `@/lib/sheetForm`; `computeSheet`, `parseSheetAttacks`, `validateAttack`, `clampAdjust`, `SheetAttack`, `MAX_ATTACKS`, `ADJUST_MIN`, `ADJUST_MAX` de `@/lib/sheet`; `save` e `character` de `useCharacter`; o `CharacterSheetForm.tsx` atual como referência de campos, rótulos e estilos antes de apagá-lo.
- Produces:

```ts
// edit/formState.ts
export type SheetFormState = { /* um campo por coluna editável, ver lista abaixo */ };
export function toFormState(character: CharacterRow): SheetFormState;
export function toPatch(changes: Partial<SheetFormState>): CharacterPatch;   // '' vira null onde a coluna aceita nulo; name passa por trim
```

```tsx
// edit/EditForm.tsx
export function EditForm(props: {
  character: CharacterRow;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
  isDm: boolean;
  canDelete: boolean;
  players: { user_id: string; display_name: string }[];
  onDone: () => void;
}): JSX.Element;
```

Campos de `SheetFormState`: `name`, `race`, `class`, `level`, `background`, `alignment`, os seis `*_score`, `armor_class`, `speed`, `hit_points_max`, `hit_dice`, `initiative_bonus`, `proficiency_bonus_adjust`, `saving_throw_proficiencies`, `skill_proficiencies`, `roll_adjustments`, `proficiencies_languages`, `attacks` (`SheetAttack[]`), `spellcasting_ability`, `spell_save_dc_adjust`, `spell_attack_adjust`, `spells`, `equipment`, `features_traits`, `personality_traits`, `ideals`, `bonds`, `flaws`, e `owner_user_id` (só editável pelo mestre).

Ficam fora do formulário, por serem do modo jogo: `hit_points_current`, `hit_points_temp`, `death_save_successes`, `death_save_failures`. Ficam fora também `proficiency_bonus`, `spell_save_dc` e `spell_attack_bonus`, que a Task 6 remove.

Comportamento:
- Ao abrir, `baseline` e `form` recebem `toFormState(character)`. Quando `character` muda por tempo real, aplicar `rebaseForm(baseline, form, toFormState(novo))`.
- `Save`: valida, calcula `diffForm(baseline, form)`, converte com `toPatch` e chama `save`. Sem diferença: só chama `onDone`. Em sucesso: `onDone`. Em erro: mensagem no topo com `role="alert"` e formulário preservado.
- `Cancel`: `onDone` sem gravar.
- Validação, mensagens exatas: nome vazio → `Give the character a name.`; nível fora de 1 a 20 → `Level must be between 1 and 20.`; qualquer ataque inválido → a mensagem de `validateAttack`, mostrada no ataque correspondente.
- Campos de ajuste aceitam inteiros de -20 a 20 (atributos `min` e `max` no input, e `clampAdjust` ao ler).
- `AbilitiesSection`: valores dos atributos, caixas de proficiência em resistência, ciclo de proficiência das perícias (nenhuma, proficiente, especialização) como hoje, e a prévia do total calculado ao lado de cada item. Um controle `Adjustments` mostra ou esconde um input de ajuste por teste de atributo, resistência e perícia. Ajuste 0 remove a chave de `roll_adjustments`.
- `CombatSection`: `Armor Class`, `Speed`, `Max HP`, `Hit Dice`, `Initiative adjustment`, `Proficiency bonus adjustment`, com a prévia do bônus de proficiência calculado.
- `AttacksSection`: lista de ataques com todos os campos da seção 5.3 da spec, botões `Add attack` (desabilitado com 20) e `Remove`, e a prévia do bônus de ataque e do dano.
- `SpellcastingSection`: seletor do atributo (`None` mais os seis), `Spell save DC adjustment`, `Spell attack adjustment`, prévia dos dois valores, e o texto de magias.
- `IdentitySection`: nome, raça, classe, nível, antecedente, alinhamento e, para o mestre, o dono da ficha.
- `TextsSection`: os sete textos livres.
- Apagar a ficha: botão `Delete sheet` para quem tem `canDelete`, com o mesmo `confirm` e o mesmo redirecionamento de hoje.

`CharacterSheet` passa a renderizar `EditForm` no modo edição, com `onDone` voltando ao modo jogo. `CharacterSheetForm.tsx` é apagado.

- [ ] **Step 1: Implementar `formState.ts`, as seções e o `EditForm`.**

- [ ] **Step 2: Ligar no `CharacterSheet` e apagar `CharacterSheetForm.tsx`.**

- [ ] **Step 3: Verificar**

Run: `npm run typecheck && npm test && npm run build`
Expected: tudo passa. `grep -rn "CharacterSheetForm" src` não encontra nada.

- [ ] **Step 4: Verificação em navegador na stack local** (mesma preparação da Task 4)

| # | Ação | Esperado |
|---|---|---|
| 1 | Dono abre `Edit`, muda o nível de 5 para 9 | A prévia do bônus de proficiência vai de `+3` para `+4` antes de salvar |
| 2 | Dono salva | Volta ao modo jogo com Stealth em `+11`; o mestre vê o mesmo sem recarregar |
| 3 | Dono abre `Edit` e digita em `Ideals`; enquanto isso o mestre aplica `Damage` 5; dono salva | `Ideals` gravado, e o PV continua com o dano aplicado (conferir por SQL) |
| 4 | Dono põe ajuste `+2` em Stealth e salva | Stealth mostra `+13`; `roll_adjustments` no banco é `{"skill.stealth": 2}` |
| 5 | Dono volta o ajuste para 0 e salva | `roll_adjustments` no banco é `{}` |
| 6 | Dono adiciona um ataque com dano `abc` e salva | Erro `Damage must be a dice expression like 1d8.`, nada gravado |
| 7 | Dono corrige para `2d6`, tipo `fire`, salva e rola o dano | Log mostra o rótulo com `damage (fire)` |
| 8 | Dono define conjuração `None` e salva | O bloco de conjuração some do modo jogo |
| 9 | Dono apaga o nome e salva | Erro `Give the character a name.` |
| 10 | Mestre apaga a ficha com o dono vendo | O dono vê `This sheet was deleted.` |

Registrar no relatório o que foi observado em cada linha.

- [ ] **Step 5: Commit**

```bash
git add app/src/components/character
git rm app/src/components/CharacterSheetForm.tsx
git commit -m "Add the sectioned edit form and remove the old sheet form"
```

---

### Task 6: Remover colunas antigas, limpar e documentar

**Files:**
- Create: `app/supabase/migrations/20261113130000_characters_drop_manual_bonuses.sql`
- Modify: `app/supabase/tests/characters_smart_sheet.test.sql`, `app/src/lib/database.types.ts`, `app/src/lib/dnd.ts`, `ARCHITECTURE.md`, `app/README.md`

**Interfaces:**
- Consumes: tudo das tarefas anteriores.
- Produces: nada para outras tarefas.

- [ ] **Step 1: Acrescentar ao teste pgTAP** três asserções `hasnt_column` para `proficiency_bonus`, `spell_save_dc` e `spell_attack_bonus` em `public.characters`, ajustando o `plan`.

Run: `npx supabase test db`
Expected: as três novas falham.

- [ ] **Step 2: Escrever a migração** `20261113130000_characters_drop_manual_bonuses.sql`: `alter table public.characters drop column proficiency_bonus, drop column spell_save_dc, drop column spell_attack_bonus;` e nada mais.

Run: `npx supabase db reset && npx supabase test db`
Expected: todos os testes de banco passam.

- [ ] **Step 3: Atualizar `database.types.ts`** removendo só as linhas dessas três colunas da tabela `characters` (em `Row`, `Insert` e `Update`).

- [ ] **Step 4: Limpar `app/src/lib/dnd.ts`**: remover `abilityScoreOf`, `isSavingThrowProficient`, `savingThrowBonus`, `skillProficiencyOf`, `skillBonus`, `passivePerception`, `initiativeBonus`, o tipo `Attack` e `parseAttacks`, e a importação de `CharacterRow` se não sobrar uso. Ficam `AbilityKey`, `SkillProficiencyLevel`, `ABILITIES`, `SKILLS`, `abilityModifier`, `formatModifier`. Antes de remover cada um, confirmar com `grep` que não há mais uso.

Run: `npm run typecheck && npm test && npm run build`
Expected: tudo passa.

- [ ] **Step 5: Documentar**

`ARCHITECTURE.md` (português): na lista de tabelas, atualizar `characters`; em tempo real, acrescentar o canal `character:{id}:{sufixo aleatório}`; uma seção curta "Ficha de personagem" com os dois modos, onde ficam as regras (`sheet.ts`, `sheetRolls.ts`, `sheetForm.ts`), a gravação parcial e o limite conhecido da seção 8.2 da spec; atualizar a nota do princípio 3 (as regras da ficha agora têm teste); link para a spec e para este plano.

`app/README.md` (inglês): atualizar a descrição de `characters` e do que o protótipo tem (modo jogo, clique para rolar, ajustes, tempo real na ficha); remover de "Known limitations" o item sobre a ficha não ter tempo real, e só ele; na parte de migrações, trocar a instrução de `supabase link && supabase db push` por um aviso de que as versões registradas no banco de produção não coincidem com os nomes dos arquivos, então cada migração nova é aplicada sozinha, como arquivo único, e `db push` não deve ser usado.

Run (na raiz do repositório): `git diff HEAD --unified=0 -- ARCHITECTURE.md app/README.md | grep '^+' | grep -c '—'`
Expected: 0.

- [ ] **Step 6: Commit**

```bash
git add app/supabase app/src/lib/database.types.ts app/src/lib/dnd.ts ARCHITECTURE.md app/README.md
git commit -m "Drop manual bonus columns and document the smart sheet"
```

- [ ] **Step 7: Aplicação em produção**

Não é feita por subagente. O coordenador pede autorização ao dono do projeto e aplica as duas migrações, uma por vez, na ordem dos nomes, pelo conector do Supabase.
