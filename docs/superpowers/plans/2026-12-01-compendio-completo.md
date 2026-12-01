# Compêndio completo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um modelo único de inclusão para as 23 categorias de conteúdo do pedido: pacotes com direitos e visibilidade, tabela genérica `compendium_entries` ao lado das três tabelas tipadas, validação Zod por categoria, importador com prévia, conteúdo do SRD 5.2.1, busca com facetas e painel no mapa.

**Architecture:** Híbrido (spec D1 c). `compendium_monsters`, `compendium_spells` e `compendium_items` ficam e ganham colunas comuns aditivas. As outras 24 categorias vão para `compendium_entries` (`category`, `slug`, colunas de faceta, `data jsonb`). Origem, licença, atribuição e visibilidade moram em `compendium_packs`; a RLS das quatro tabelas usa `compendium_readable_pack_ids()`. A validação mora em `app/src/lib/compendium/schemas/` (Zod), e o importador planeja no navegador (função pura `planImport`) antes de gravar em partes de 200. A busca usa uma coluna gerada `search` (`simple`, sem acento, prefixo) e a view `compendium_index` com `security_invoker`.

**Tech Stack:** Next.js 16 (App Router), React 18, TypeScript, Tailwind, Supabase (Postgres 17, RLS), Vitest, pgTAP via Supabase CLI, Zod 3 (nova), Playwright só para verificação fora do repositório.

**Spec:** `docs/superpowers/specs/2026-12-01-compendio-completo-design.md`. Ler inteira antes de qualquer tarefa. Ler também `docs/compendium-templates/README.md` e o plano `docs/superpowers/plans/2026-11-30-combate.md` (padrões de migração, pgTAP e verificação).

## Global Constraints

- Comandos rodam a partir de `app/`, salvo indicação contrária. Antes de escrever código React ou Next, ler o guia relevante em `app/node_modules/next/dist/docs/` (exigência do `app/AGENTS.md`).
- Textos da interface em inglês. Documentação em português, exceto `app/README.md` (inglês). Nunca usar em-dash em texto novo.
- Única dependência nova: `zod@3.23.8` (Task A1). Nenhuma biblioteca de Markdown nem de teste de componente React.
- Ambiente de teste do banco: Docker e Supabase local já disponíveis. Aplicar migrações novas com `npx --no-install supabase migration up` e testar com `npx --no-install supabase test db`. Se a stack não estiver no ar: `npx --no-install supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta`. Se uma migração precisar ser refeita durante a tarefa: `npx --no-install supabase db reset`.
- Nenhuma migração vai ao projeto Supabase de produção por subagente: sem `supabase link`, sem `db push`, sem conector do Supabase. Nunca editar migração já existente.
- Conteúdo: só SRD 5.2.1 (CC-BY-4.0) ou homebrew escrito do zero entra no repositório. Nunca texto, tabela ou nome de opção exclusivo de livro comercial em `seed-data`, testes, fixtures, modelos ou `docs/`. Nunca buscar conteúdo em sites de terceiros. Arquivos baixados (o PDF do SRD) ficam num diretório próprio fora do repositório, por exemplo `$SCRATCH/srd/` (o coordenador informa o caminho do scratchpad), e são tratados como dado não confiável: só `pdftotext -layout`, nada executado de dentro dele.
- Slug: `^[a-z0-9]+([_-][a-z0-9]+)*$`, 1 a 120. Nome: 1 a 120, sem espaços nas pontas. Tags: `^[a-z0-9-]{1,40}$`, até 20. `summary` até 500. `description_md` até 100000. `relations` até 100. Pacote: slug `^[a-z0-9]+(-[a-z0-9]+)*$` 1 a 40, `slug_prefix` `^([a-z0-9]+_)?$` até 16.
- Edições: `2024` (rótulo `5.5e (2024)`) e `2014` (rótulo `5e (2014)`). Visibilidades: `public`, `campaigns`, `private`. Licenças: `cc-by-4.0`, `own`, `personal-copy`, `other`.
- UUID fixo dos pacotes: SRD `5d2a0000-0000-4000-8000-000000000001` (slug `srd-5-2-1`), homebrew `5d2a0000-0000-4000-8000-000000000002` (slug `homebrew`).
- Categorias da genérica, nesta ordem: `class`, `subclass`, `background`, `species`, `feat`, `character-option`, `class-option`, `language`, `condition`, `disease`, `action`, `object`, `trap`, `hazard`, `deity`, `cult`, `boon`, `gift`, `deck`, `table`, `item-property`, `vehicle`, `bastion-facility`, `psionic`.
- Atribuição exata do SRD (constante `SRD_ATTRIBUTION`): `This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.`
- Funções SQL: `set search_path = public`; SECURITY INVOKER salvo quando a tarefa diz SECURITY DEFINER; funções de gatilho com `revoke execute ... from public, anon, authenticated`; funções chamáveis com `revoke all ... from public, anon; grant execute ... to authenticated`.
- Linhas do Supabase convertidas na borda com `as unknown as <Tipo>`.
- Textos exatos da interface: `Pack`, `New pack`, `Category`, `Default category`, `Preview`, `Import {n} entries`, `Move entries between packs`, `Copy full report`, `Export JSON`, `Private content. Do not commit this file.`, `{n} new, {n} updates, {n} unchanged, {n} invalid, {n} conflicts, {n} warnings`, `File too large. Split it into files of up to 10 MB.`, `Too many records. Split it into files of up to 5000 records.`, `Import stopped at part {k} of {total}: {message}. {n} entries were saved. Fixing the file and importing again is safe.`, `Compendium`, `Search`, `Edition`, `All editions`, `Send to chat`, `Add to encounter`, `Place on map`, `This entry has invalid data.`, `Credits`, `Roll`, `Draw a card`, `Trigger`.

## Modelos e revisão

| Marca | Significado |
|---|---|
| **Haiku** | Tarefa mecânica: tudo que precisa ser escrito está especificado no plano. |
| **Sonnet** | Tarefa com lógica, interface, integração ou transcrição de dados. Não decide arquitetura: segue as interfaces daqui. |
| **Revisão do Opus** | Antes do commit, o coordenador pede ao Opus a revisão do diff com o foco listado. Obrigatória em migração, RLS e função SECURITY DEFINER. |

## Decisões adotadas (padrão da spec, seção 18)

D1 (c); D2 (a); D3 (a); D4 (a); D5 (a); D6 (a); D7 (a); D8 (a); D9 (a); D10 (a); D11 (a); D12 (a); D13 (a); D14 (a); D15 (a); D16 (a). Se o dono escolher diferente, o coordenador ajusta as tarefas afetadas antes de despachar.

## Review Focus

1. Nenhuma linha atual de monstro, magia ou item muda de slug, de conteúdo ou some; ficha e combate funcionam igual. pgTAP na B1 e navegador na B4.
2. Conteúdo de pacote `campaigns` não chega a membro de outra campanha por select, view, função SECURITY DEFINER ou gatilho. pgTAP na B1 e B2, E2E na C6 e F7.
3. Nenhum texto comercial no repositório. Teste de seed por pacote na D4; revisão de cada PR de seed.
4. O importador nunca grava sem prévia e nunca grava registro inválido. Vitest na C1, E2E na C6.
5. Tabelas numéricas do SRD (progressão de classe, espaços de magia) conferidas por um segundo revisor. D6.

## File Structure

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `app/package.json`, `app/package-lock.json` | Modificar (A1) | Zod |
| `app/src/lib/compendium/kinds.ts` / `.test.ts` | Criar (A1) | Union de tipos, rótulos, grupos, `tableOf`, constantes |
| `app/src/lib/compendium/schemas/base.ts` / `.test.ts` | Criar (A2) | Campos comuns, dado, atributo, perícia, feature, escolha, efeito |
| `app/src/lib/compendium/schemas/monster.ts`, `spell.ts`, `item.ts` / `.test.ts` | Criar (A3), modificar (E4) | Tipos que já existem |
| `app/src/lib/compendium/slugRules.ts` / `.test.ts` | Criar (A4) | Prefixo, sufixo de edição, normalização |
| `app/src/lib/compendium/registry.ts` / `.test.ts` | Criar (A4), modificar (D1 a E3) | `SCHEMAS`, `FACETS_OF`, `toRow`, `parseEntryData` |
| `app/src/lib/compendium/markdownLite.ts` / `.test.ts` | Criar (A5) | Markdown seguro em árvore |
| `app/src/components/compendium/CompendiumMarkdown.tsx` | Criar (A5) | Árvore para React |
| `app/src/lib/compendium/templates.test.ts`, `seed.test.ts` | Criar (A3), modificar (D4, E5) | Modelos e seed passam nos schemas |
| `app/supabase/migrations/20261210120000_compendium_packs_entries.sql`, `app/supabase/tests/compendium_packs.test.sql`, `compendium_entries.test.sql` | Criar (B1) | Pacotes, genérica, colunas comuns, RLS, view |
| `app/supabase/migrations/20261210130000_compendium_token_pack_guard.sql`, `app/supabase/tests/compendium_token_guard.test.sql` | Criar (B2) | Gatilho de pacote no token |
| `app/src/lib/database.types.ts`, `app/src/lib/compendium.ts` | Modificar (B3) | Tipos |
| `app/src/lib/compendium/importPlan.ts` / `.test.ts` | Criar (C1) | Planejamento da importação (puro) |
| `app/src/lib/compendium/importIo.ts` / `.test.ts` | Criar (C2) | Leitura do existente e gravação em partes |
| `app/src/components/compendium/admin/CompendiumImportForm.tsx`, `ImportPreview.tsx`, `PackSelect.tsx`, `PackForm.tsx`, `PackCampaigns.tsx`, `ExportButton.tsx` | Criar (C3 a C5) | Admin |
| `app/src/app/admin/compendium/page.tsx` | Modificar (C3) | Usa o formulário novo |
| `app/src/components/CompendiumBulkImportForm.tsx` | Apagar (C3) | Substituído |
| `app/src/lib/compendium/schemas/<categoria>.ts` / `.test.ts` | Criar (D1 a D3, E1 a E3) | Uma por categoria |
| `docs/compendium-templates/*.json`, `README.md` | Modificar e criar (D1 a D3, E1 a E3, A6) | Modelos no formato final |
| `app/src/lib/compendium/references.ts` / `.test.ts` | Criar (D4) | `checkReferences` |
| `app/supabase/seed-data/<categoria>.json`, `items-magic.json`, `README.md` | Criar (D5 a D7, E5, E6) | SRD 5.2.1 |
| `app/supabase/migrations/20261210140000_compendium_search_indexes.sql` | Criar (F1) | Troca dos índices antigos |
| `app/src/lib/compendium/facets.ts`, `search.ts` / `.test.ts` | Criar (F2) | Facetas, `buildPrefixQuery`, `facetsToFilters` |
| `app/src/lib/compendium/query.ts` | Criar (F3) | Consultas |
| `app/src/components/compendium/*` (navegador e painel) | Criar (F4, F5) | Interface |
| `app/src/components/CompendiumBrowser.tsx` | Apagar (F4) | Substituído |
| `app/src/app/compendium/page.tsx`, `app/src/app/credits/page.tsx` | Modificar e criar (F4, F6) | Páginas |
| `app/src/components/vtt/MapTable.tsx` | Modificar (F5, G2) | Aba do compêndio |
| `app/supabase/migrations/20261210150000_compendium_tokens_entries.sql`, `app/supabase/tests/compendium_tokens_entries.test.sql` | Criar (G1) | Fase G |
| `ARCHITECTURE.md`, `app/README.md` | Modificar (A6, B4, C6, F7, G3) | Documentação |

---

# Fase A: base de validação (PR próprio, sem migração)

### Task A1: Zod e tipos de categoria

**Modelo:** Haiku. **Revisão do Opus:** não.

**Files:**
- Modify: `app/package.json`, `app/package-lock.json`
- Create: `app/src/lib/compendium/kinds.ts`, `app/src/lib/compendium/kinds.test.ts`

**Interfaces:** exatamente as da spec, seção 11, mais:

```ts
export const SRD_PACK_ID = '5d2a0000-0000-4000-8000-000000000001';
export const HOMEBREW_PACK_ID = '5d2a0000-0000-4000-8000-000000000002';
export const SRD_ATTRIBUTION: string; // texto exato das Global Constraints
export const EDITION_LABEL: Record<Edition, string>; // '5.5e (2024)', '5e (2014)'
export type Edition = (typeof EDITIONS)[number];
export type PackVisibility = (typeof PACK_VISIBILITIES)[number];
export type PackLicense = (typeof PACK_LICENSES)[number];
```

`KIND_LABEL`: `monster` `Bestiary`, `spell` `Spells`, `item` `Items`, `class` `Classes`, `subclass` `Subclasses`, `background` `Backgrounds`, `species` `Species`, `feat` `Feats`, `character-option` `Other Character Creation Options`, `class-option` `Other Options and Features`, `language` `Languages`, `condition` `Conditions`, `disease` `Diseases`, `action` `Actions`, `object` `Objects`, `trap` `Traps`, `hazard` `Hazards`, `deity` `Deities`, `cult` `Cults`, `boon` `Supernatural Boons`, `gift` `Supernatural Gifts & Rewards`, `deck` `Decks`, `table` `Tables`, `item-property` `Item Properties`, `vehicle` `Vehicles`, `bastion-facility` `Bastions`, `psionic` `Psionics`.

`KIND_GROUP`: `character` para `class`, `subclass`, `background`, `species`, `feat`, `character-option`, `class-option`, `language`; `rules` para `condition`, `disease`, `action`, `item-property`; `bestiary` para `monster`; `gear` para `spell`, `item`, `vehicle`, `deck`; `dm` para o resto.

- [ ] **Step 1: Instalar.** Run: `npm install zod@3.23.8`. Expected: `zod` em `dependencies`.
- [ ] **Step 2: Testes que falham** em `kinds.test.ts`:

| Caso | Esperado |
|---|---|
| `ENTRY_CATEGORIES.length` | 24 |
| `TYPED_KINDS.length + ENTRY_CATEGORIES.length` | 27 |
| todas as chaves de `KIND_LABEL` e `KIND_GROUP` | exatamente as 27, sem repetição |
| `tableOf('monster')`, `tableOf('spell')`, `tableOf('item')`, `tableOf('feat')` | `compendium_monsters`, `compendium_spells`, `compendium_items`, `compendium_entries` |
| `isCompendiumKind('trap')`, `isCompendiumKind('weapon')`, `isCompendiumKind(3)` | true, false, false |
| `SRD_ATTRIBUTION` | igual à string das Global Constraints |

- [ ] **Step 3: Falha.** Run: `npm test -- kinds`. Expected: FAIL.
- [ ] **Step 4: Implementar.**
- [ ] **Step 5: Passar.** Run: `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 6: Commit**

```bash
git add app/package.json app/package-lock.json app/src/lib/compendium/kinds.ts app/src/lib/compendium/kinds.test.ts
git commit -m "Add zod and the compendium kind registry"
```

---

### Task A2: Schemas comuns

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/lib/compendium/schemas/base.ts`, `app/src/lib/compendium/schemas/base.test.ts`

**Interfaces:**

```ts
import { z } from 'zod';
export const slugSchema: z.ZodString;          // regra das Global Constraints
export const nameSchema: z.ZodString;          // trim, 1 a 120
export const editionSchema: z.ZodEnum<['2024', '2014']>;
export const tagSchema: z.ZodString;
export const diceSchema: z.ZodString;          // ^\d{1,3}d\d{1,3}([+-]\d{1,3})?$
export const abilitySchema: z.ZodEnum<['str', 'dex', 'con', 'int', 'wis', 'cha']>;
export const skillSchema: z.ZodEnum<...>;      // chaves de SKILLS em app/src/lib/dnd.ts, montado a partir dela
export const creatureSizeSchema: z.ZodEnum<...>; // CREATURE_SIZES de compendium.ts
export const damageSchema = z.object({ dice: diceSchema, type: z.string().regex(/^[a-z]+$/) }).strict();
export const relationSchema = z.object({
  type: z.enum(['edition-variant', 'grants', 'requires', 'see-also', 'item', 'stat-block']),
  kind: z.string(), // validado com isCompendiumKind por refine
  slug: slugSchema,
}).strict();
export const effectSchema: z.ZodTypeAny;   // { type: enum da spec 6.3 } .passthrough()
export const choiceSchema: z.ZodTypeAny;   // spec 6.3
export const featureSchema: z.ZodTypeAny;  // spec 6.3; key = slugSchema; desc = string até 20000
export const entryCommonShape: {           // usado com .extend() pelos schemas de categoria
  slug: z.ZodOptional<typeof slugSchema>; // opcional na importação (gerado do nome)
  name: typeof nameSchema;
  name_pt: z.ZodOptional<z.ZodNullable<z.ZodString>>;
  edition: z.ZodOptional<typeof editionSchema>;
  source: z.ZodOptional<z.ZodString>;      // até 200
  summary: z.ZodOptional<z.ZodString>;     // até 500
  tags: z.ZodOptional<z.ZodArray<typeof tagSchema>>; // até 20
  relations: z.ZodOptional<z.ZodArray<typeof relationSchema>>; // até 100
  schema_version: z.ZodOptional<z.ZodNumber>; // inteiro >= 1
  category: z.ZodOptional<z.ZodString>;    // conferido pelo registry
  kind: z.ZodOptional<z.ZodString>;        // aceito por compatibilidade com parser/
  data: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
};
export const markdownSchema: z.ZodString;  // até 100000
export function formatZodIssues(error: z.ZodError): string[]; // 'caminho.do.campo: mensagem', caminho vazio vira '(root)'
```

- [ ] **Step 1: Testes que falham:**

| Caso | Esperado |
|---|---|
| `slugSchema` com `fireball`, `srd_longsword`, `homebrew_lantern-of-embers`, `a` | válido |
| `slugSchema` com `Fireball`, `fire ball`, `-x`, `x-`, `x--y`, `''`, 121 letras | inválido |
| `nameSchema.parse('  Goblin ')` | `'Goblin'` |
| `diceSchema` com `1d6`, `2d10+5`, `10d6-1` válidos; `d6`, `1d`, `1 d6`, `1d6+` inválidos | |
| `skillSchema` com `animal_handling` válido, `animal-handling` inválido | |
| `relationSchema` com `{type:'grants', kind:'feat', slug:'alert'}` válido; `kind:'weapon'` inválido; chave extra inválida | |
| `featureSchema` mínimo `{key:'rage', name:'Rage', desc:'...'}` válido; `uses.recharge:'weekly'` inválido | |
| `choiceSchema` `{id:'l1-skills', type:'skill', count:2, from:['athletics','perception']}` válido; `count:0` inválido | |
| `effectSchema` `{type:'sense', sense:'darkvision', range_ft:60}` válido (passthrough); `{type:'magic'}` inválido | |
| `formatZodIssues` de erro em `progression[3].level` | `['progression.3.level: ...']` |

- [ ] **Step 2: Falha.** Run: `npm test -- schemas/base`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Passar.** Run: `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add app/src/lib/compendium/schemas/base.ts app/src/lib/compendium/schemas/base.test.ts
git commit -m "Add shared compendium validation schemas"
```

---

### Task A3: Schemas de monstro, magia e item contra seed e modelos

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/lib/compendium/schemas/monster.ts`, `spell.ts`, `item.ts`, `monster.test.ts`, `spell.test.ts`, `item.test.ts`, `app/src/lib/compendium/templates.test.ts`, `app/src/lib/compendium/seed.test.ts`

**Interfaces:**

```ts
export const monsterSchema: z.ZodTypeAny; export type MonsterRecord = z.infer<typeof monsterSchema>;
export const spellSchema: z.ZodTypeAny;   export type SpellRecord = z.infer<typeof spellSchema>;
export const itemSchema: z.ZodTypeAny;    export type ItemRecord = z.infer<typeof itemSchema>;
```

Regras:
- Cada um é `z.object({...entryCommonShape, <colunas da tabela>}).strict()`, com as colunas exatamente como em `20260916190000_compendium_monsters_spells_items.sql` (sem `id`, `created_by`, `created_at`, `updated_at`, que o importador põe), e `description: z.string().max(100000).nullable().optional()`, `source`, `data`.
- Monstro: `size` em `creatureSizeSchema` (opcional, padrão do banco); números inteiros de 0 a 10000 para PV, 0 a 50 para CA, 1 a 30 para atributos; `challenge_rating` texto `^(0|1/8|1/4|1/2|[1-9]|[12][0-9]|30)$`; `superRefine`: `challenge_rating_decimal` igual ao valor do texto quando os dois existem; `senses` objeto de números com `passive_perception` obrigatório quando `senses` existe; `traits`, `actions`, `bonus_actions`, `reactions`, `legendary_actions` arrays de `actionSchema` = `{name, desc}` mais opcionais `kind` (`attack`, `save`, `other`), `attack_type` (`melee`, `ranged`), `attack_bonus` (int), `reach_ft`, `range_ft` (`{normal, long?}`), `damage` (`damageSchema[]`), `save_ability`, `save_dc`, `on_success` (`half`, `none`), `recharge` (texto), `uses` (texto), `.strict()`. Exportar `actionSchema` (reusado por objeto e veículo).
- Magia: `level` inteiro 0 a 9; `superRefine`: `material_note` não vazio só se `material`.
- Item: `rarity` nulo ou `common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact` (com hífen, igual à genérica; o seed atual não tem item com raridade, e a A6 corrige a convenção `very rare` do `README.md` dos modelos); `weapon_detail` nulo ou `{damage_dice?, damage_type?, properties?: string[], is_simple?, is_martial?, mastery?, range?}` com `passthrough` (o seed tem chaves extras do open5e: listar as que aparecem e incluir, sem `passthrough` se a lista for fechada); `armor_detail` idem.
- `templates.test.ts`: para `monster.json`, `spell.json`, `item.json` de `docs/compendium-templates/` (caminho `join(__dirname, '../../../../docs/compendium-templates/<arquivo>')`), cada registro passa no schema.
- `seed.test.ts`: cada registro de `app/supabase/seed-data/monsters.json`, `spells.json`, `items.json` passa; slugs únicos por arquivo. Mensagem de falha com o slug e `formatZodIssues`.
- Se o seed falhar: ajustar o schema quando o valor é legítimo no SRD e só a convenção estava incompleta (ex.: chave extra de `weapon_detail`); corrigir o seed quando o valor está errado. Se forem mais de 10 registros a corrigir no seed, parar e reportar ao coordenador com a lista.

- [ ] **Step 1: Testes que falham** em `monster.test.ts`, `spell.test.ts`, `item.test.ts` (mínimo de cada um válido; `COMPENDIUM_EXAMPLE` de `compendium.ts` válido; chave desconhecida `foo` inválida; `size: 'colossal'` inválido; `challenge_rating: '1/4'` com decimal 0,5 inválido; magia nível 10 inválida; `material_note` sem `material` inválido; arma com `weapon_detail.damage_dice: '1d'` inválida) e os dois testes de arquivo.
- [ ] **Step 2: Falha.** Run: `npm test -- compendium/`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Passar.** Run: `npm test && npm run typecheck`. Expected: PASS, incluindo os 1003 registros do seed.
- [ ] **Step 5: Commit**

```bash
git add app/src/lib/compendium/schemas app/src/lib/compendium/templates.test.ts app/src/lib/compendium/seed.test.ts
git commit -m "Validate monsters, spells and items against seed and templates"
```

(Acrescentar ao `git add` os arquivos de seed corrigidos, se houver.)

---

### Task A4: Regras de slug, registro e `toRow`

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/lib/compendium/slugRules.ts`, `slugRules.test.ts`, `registry.ts`, `registry.test.ts`

**Interfaces:**

```ts
// slugRules.ts
export type PackSlugInfo = { id: string; slug_prefix: string; edition: Edition };
export function slugForRecord(name: string, explicitSlug: string | undefined, pack: PackSlugInfo, edition: Edition): string;
export function slugProblems(slug: string, pack: PackSlugInfo): string[];
export function normalizeName(name: string): string; // minúsculas, sem acento, espaços simples; para aviso de duplicata

// registry.ts
export type FacetColumns = { subtype: string | null; parent_slug: string | null; level: number | null; rarity: string | null };
export const SCHEMAS: Partial<Record<CompendiumKind, z.ZodTypeAny>>; // A4: monster, spell, item; D e E acrescentam
export const FACETS_OF: Partial<Record<EntryCategory, (r: Record<string, unknown>) => FacetColumns>>;
export const COMMON_KEYS: readonly string[]; // slug, name, name_pt, edition, source, summary, tags, relations, schema_version
export type RowPack = { id: string; edition: Edition };
export function toRow(kind: CompendiumKind, record: Record<string, unknown>, pack: RowPack, userId: string, now: string): Record<string, unknown>;
export function parseEntryData<T = unknown>(category: EntryCategory, data: unknown): T | null;
```

Regras:
- `slugForRecord`: slug explícito vale como veio; sem slug: `slugify(name)`, com sufixo `-2014` quando `edition === '2014'` e `pack.slug_prefix === ''`, e com `pack.slug_prefix` na frente.
- `slugProblems`: `'Slug must start with <prefix>'` quando o pacote tem prefixo e o slug não começa com ele; `'Invalid slug'` quando falha a regex.
- `toRow` para `monster`, `spell`, `item`: copia as chaves do registro, remove `kind` e `category`, põe `pack_id`, `edition` (registro ou pacote), `created_by = userId`, `updated_at = now`; mantém `data` como veio ou `{}`.
- `toRow` para a genérica: colunas `category`, comuns, `description_md` (de `description_md` ou `description`), `pack_id`, `edition`, `created_by`, `updated_at`, `schema_version` (padrão 1), as quatro colunas de `FACETS_OF[category](record)` (função ausente: todas nulas), e `data` = registro sem as chaves comuns, sem `description`, `description_md`, `category`, `kind`, `data`, mesclado por cima de `record.data` (os campos do registro vencem).
- `parseEntryData`: `safeParse` do schema da categoria aplicado a `{name: 'x', ...data}`; devolve `data` tipado ou `null`.

- [ ] **Step 1: Testes que falham:**

| Caso | Esperado |
|---|---|
| `slugForRecord('Fire Bolt', undefined, srd, '2024')` | `fire-bolt` |
| `slugForRecord('Fire Bolt', undefined, srd, '2014')` | `fire-bolt-2014` |
| `slugForRecord('Hex', undefined, {prefix 'phb24_'}, '2024')` | `phb24_hex` |
| `slugForRecord('X', 'custom-slug', srd, '2024')` | `custom-slug` |
| `slugProblems('hex', {prefix 'phb24_'})` | `['Slug must start with phb24_']` |
| `normalizeName(' Bola  de FOGO ')` | `bola de fogo` (e `Mãos` vira `maos`) |
| `toRow('spell', {name:'Fireball', slug:'fireball', level:3, kind:'spell'}, srdPack, 'u1', 't')` | sem `kind`; `pack_id` SRD; `edition` `2024`; `created_by` `u1`; `updated_at` `t` |
| `toRow('feat', {name:'Alert', slug:'alert', feat_category:'origin', benefits:[...], description:'d', tags:['x']}, ...)` com `FACETS_OF.feat` de teste | `category` `feat`; `description_md` `d`; `tags` `['x']`; `data` com `feat_category` e `benefits` e sem `name`, `slug`, `tags`, `description` |
| `toRow` genérica com `data: {extra: {a: 1}, feat_category: 'general'}` e `feat_category: 'origin'` no registro | `data.feat_category` `origin`, `data.extra.a` 1 |
| `parseEntryData('feat', 42)` | `null` |

(Os testes de `toRow` da genérica registram um schema e um `FACETS_OF` de teste por injeção: exportar também `registerKind(kind, schema, facets?)` usado só pelos arquivos de categoria e pelos testes.)

- [ ] **Step 2: Falha.** Run: `npm test -- slugRules registry`. Expected: FAIL.
- [ ] **Step 3: Implementar.** `SCHEMAS` começa com `monster`, `spell`, `item`.
- [ ] **Step 4: Passar.** Run: `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add app/src/lib/compendium/slugRules.ts app/src/lib/compendium/slugRules.test.ts app/src/lib/compendium/registry.ts app/src/lib/compendium/registry.test.ts
git commit -m "Add compendium slug rules and row builder"
```

---

### Task A5: Markdown seguro

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/lib/compendium/markdownLite.ts`, `markdownLite.test.ts`, `app/src/components/compendium/CompendiumMarkdown.tsx`

**Interfaces:**

```ts
export type Inline =
  | { t: 'text'; v: string } | { t: 'strong'; c: Inline[] } | { t: 'em'; c: Inline[] }
  | { t: 'link'; kind: string | null; slug: string | null; label: string }; // [[Nome]] ou [[kind:slug|Texto]]
export type Block =
  | { t: 'p'; c: Inline[] } | { t: 'h'; level: 3 | 4; c: Inline[] }
  | { t: 'ul'; items: Inline[][] } | { t: 'ol'; items: Inline[][] }
  | { t: 'table'; head: Inline[][]; rows: Inline[][][] };
export function parseMarkdownLite(src: string): Block[];
export function CompendiumMarkdown(props: { source: string; onLink?: (l: { kind: string | null; slug: string | null; label: string }) => void }): JSX.Element;
```

Regras: linhas em branco separam blocos; `### ` e `#### ` (e `#`, `##` viram nível 3); `- ` e `* ` lista; `1. ` lista numerada; tabela = linhas que começam com `|`, segunda linha de separador `|---|` obrigatória; `**x**` negrito, `*x*` e `_x_` itálico; `[[Nome]]` link sem kind; `[[kind:slug|Texto]]` e `[[kind:slug]]` (rótulo = slug); qualquer HTML fica como texto; `[texto](url)` fica como texto literal. O componente renderiza só elementos React (`p`, `h3`, `h4`, `ul`, `ol`, `li`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `strong`, `em`, `button` para link), sem `dangerouslySetInnerHTML`. Sem `onLink`, o link é `span` sublinhado.

- [ ] **Step 1: Testes que falham** (`parseMarkdownLite`): parágrafo simples; dois parágrafos; `### Título`; lista com negrito; lista numerada; tabela 2x2; `<script>alert(1)</script>` vira um `text` com o conteúdo literal; `[[Fireball]]`; `[[spell:fireball|Bola de Fogo]]`; `[x](http://a)` texto literal; asterisco solto (`5 * 3`) texto.
- [ ] **Step 2: Falha.** Run: `npm test -- markdownLite`. Expected: FAIL.
- [ ] **Step 3: Implementar** a função e o componente.
- [ ] **Step 4: Passar.** Run: `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add app/src/lib/compendium/markdownLite.ts app/src/lib/compendium/markdownLite.test.ts app/src/components/compendium/CompendiumMarkdown.tsx
git commit -m "Add safe Markdown subset renderer for compendium text"
```

---

### Task A6: Documentação da fase A

**Modelo:** Haiku. **Revisão do Opus:** não.

- [ ] **Step 1:** Em `docs/compendium-templates/README.md`, na convenção de item, trocar `very rare` por `very-rare`. Logo abaixo da tabela de estado, um parágrafo: os schemas de validação ficam em `app/src/lib/compendium/schemas/` e são a referência; o checklist manual continua até o importador novo (fase C). Em `ARCHITECTURE.md`, na seção do compêndio (ou no fim, se não houver), três frases sobre o modelo híbrido da spec (seção 4.2).
- [ ] **Step 2:** Run (raiz): `LC_ALL=C.UTF-8 grep -cP '\x{2014}' ARCHITECTURE.md docs/compendium-templates/README.md`. Expected: `0` nos dois (o padrão é o código do em-dash, escrito assim para o plano não conter o caractere).
- [ ] **Step 3:** Run (`app/`): `npm test && npm run typecheck && npm run build`. Expected: PASS.
- [ ] **Step 4: Commit** `git add ARCHITECTURE.md docs/compendium-templates/README.md && git commit -m "Document compendium validation schemas"`.

---

# Fase B: banco (PR próprio, depois da A)

### Task B1: Migração de pacotes, entradas e colunas comuns

**Modelo:** Sonnet. **Revisão do Opus:** sim. Foco: nenhuma linha existente muda de slug ou conteúdo nem perde leitura; `compendium_readable_pack_ids` é SECURITY DEFINER com `search_path` fixo, não recebe parâmetro e não vaza pacotes de campanha alheia; políticas antigas `members can read *` foram removidas (senão a nova regra não vale, porque políticas permissivas se somam); `check` de licença impede livro público; coluna gerada usa só função `immutable`; view com `security_invoker`.

**Files:**
- Create: `app/supabase/migrations/20261210120000_compendium_packs_entries.sql`, `app/supabase/tests/compendium_packs.test.sql`, `app/supabase/tests/compendium_entries.test.sql`

**Interfaces:**
- Consumes: `public.is_site_admin()`, `public.is_campaign_dm(uuid)`, `public.campaign_members`, `public.campaigns`, `public.profiles`, as três tabelas. Ler antes: `20260916190000_compendium_monsters_spells_items.sql`, `20260916180000_admin_compendium_sources.sql`, `20261201120000_combat_encounters.sql` (padrão de revoke), `app/supabase/tests/combat_encounters.test.sql` (fixtures: `auth.users`, `set local role authenticated`, `request.jwt.claims`).

Conteúdo da migração, nesta ordem:

```sql
-- 1. Busca
create function public.unaccent_basic(p text) returns text
language sql immutable parallel safe set search_path = public as $$
  select translate(lower(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
$$;
create function public.compendium_search_vector(p_name text, p_name_pt text, p_tags text[], p_summary text)
returns tsvector language sql immutable parallel safe set search_path = public as $$
  select setweight(to_tsvector('simple', public.unaccent_basic(p_name)), 'A')
      || setweight(to_tsvector('simple', public.unaccent_basic(p_name_pt)), 'A')
      || setweight(to_tsvector('simple', public.unaccent_basic(array_to_string(coalesce(p_tags, '{}'), ' '))), 'B')
      || setweight(to_tsvector('simple', public.unaccent_basic(p_summary)), 'C')
$$;

-- 2. Pacotes
create table public.compendium_packs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 1 and 40),
  name text not null check (char_length(btrim(name)) between 1 and 120 and name = btrim(name)),
  edition text not null default '2024' check (edition in ('2024', '2014')),
  license text not null check (license in ('cc-by-4.0', 'own', 'personal-copy', 'other')),
  visibility text not null default 'private' check (visibility in ('public', 'campaigns', 'private')),
  attribution text not null default '' check (char_length(attribution) <= 1000),
  slug_prefix text not null default '' check (slug_prefix ~ '^([a-z0-9]+_)?$' and char_length(slug_prefix) <= 16),
  in_repo boolean not null default false,
  notes text not null default '' check (char_length(notes) <= 2000),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint compendium_packs_in_repo_license check (not in_repo or license in ('cc-by-4.0', 'own')),
  constraint compendium_packs_personal_not_public check (license not in ('personal-copy', 'other') or visibility <> 'public'),
  constraint compendium_packs_personal_prefix check (license not in ('personal-copy', 'other') or slug_prefix <> '')
);
create table public.compendium_pack_campaigns (
  pack_id uuid not null references public.compendium_packs(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  primary key (pack_id, campaign_id)
);
create index compendium_pack_campaigns_campaign_idx on public.compendium_pack_campaigns(campaign_id);
insert into public.compendium_packs (id, slug, name, edition, license, visibility, attribution, slug_prefix, in_repo) values
  ('5d2a0000-0000-4000-8000-000000000001', 'srd-5-2-1', 'System Reference Document 5.2.1', '2024', 'cc-by-4.0', 'public', '<SRD_ATTRIBUTION>', '', true),
  ('5d2a0000-0000-4000-8000-000000000002', 'homebrew', 'Homebrew', '2024', 'own', 'public', '', 'homebrew_', true);
```

(`<SRD_ATTRIBUTION>` é o texto exato das Global Constraints, com as aspas simples do SQL escapadas.)

3. Função de leitura: exatamente a da spec, seção 10.1, com `revoke all on function public.compendium_readable_pack_ids() from public, anon; grant execute ... to authenticated;`.

4. Colunas comuns nas três tabelas, para cada `t` em `compendium_monsters`, `compendium_spells`, `compendium_items`:

```sql
alter table public.<t>
  add column pack_id uuid not null default '5d2a0000-0000-4000-8000-000000000002' references public.compendium_packs(id) on delete restrict,
  add column edition text not null default '2024' check (edition in ('2024', '2014')),
  add column name_pt text check (name_pt is null or char_length(btrim(name_pt)) between 1 and 120),
  add column summary text not null default '' check (char_length(summary) <= 500),
  add column tags text[] not null default '{}' check (cardinality(tags) <= 20),
  add column relations jsonb not null default '[]' check (jsonb_typeof(relations) = 'array'),
  add column schema_version int not null default 1 check (schema_version >= 1),
  add column search tsvector generated always as (public.compendium_search_vector(name, name_pt, tags, summary)) stored;
update public.<t> set pack_id = '5d2a0000-0000-4000-8000-000000000001' where source ilike 'SRD%';
alter table public.<t> add constraint <t>_slug_format
  check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$' and char_length(slug) <= 120) not valid;
alter table public.<t> validate constraint <t>_slug_format;
create index <t>_pack_idx on public.<t>(pack_id);
create index <t>_search_idx on public.<t> using gin (search);
drop policy "members can read <monsters|spells|items>" on public.<t>;
create policy "members read readable packs" on public.<t> for select to authenticated
  using (pack_id in (select public.compendium_readable_pack_ids()));
```

5. `compendium_entries` com as colunas da spec, seção 5.3, e os `check` das Global Constraints:
- `category` com `check (category in (<as 24 das Global Constraints>))`.
- `slug`, `name`, `name_pt`, `edition`, `pack_id` (sem padrão), `source text not null default ''` (até 200), `summary`, `description_md text not null default ''` (até 100000), `tags`, `relations` (array, `jsonb_array_length(relations) <= 100`), `data` (objeto), `schema_version`, `subtype` (`^[a-z0-9-]{1,40}$` ou nulo), `parent_slug` (regra de slug ou nulo), `level int` (0 a 30 ou nulo), `rarity` (`common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact` ou nulo), `search` gerada como acima, `created_by`, `created_at`, `updated_at`, `unique (category, slug)`.
- Índices da spec, seção 5.3 (o GIN de `data` com `jsonb_path_ops`).
- RLS: `enable row level security`; `members read readable packs` (select, mesma regra); `site admin manages entries` (all, `is_site_admin()` em `using` e `with check`).

6. RLS de pacotes: `compendium_packs` com select `using (id in (select public.compendium_readable_pack_ids()))` e all para admin; `compendium_pack_campaigns` com select `using (public.is_site_admin() or public.is_campaign_dm(campaign_id))` e all para admin.

7. Grants no padrão do projeto: `revoke all on table public.compendium_packs, public.compendium_pack_campaigns, public.compendium_entries from anon; grant select, insert, update, delete on ... to authenticated;` (a RLS decide).

8. View:

```sql
create view public.compendium_index with (security_invoker = true) as
  select 'monster'::text as kind, slug, name, name_pt, edition, pack_id, summary, tags, null::text as subtype,
         null::int as level, search from public.compendium_monsters
  union all select 'spell', slug, name, name_pt, edition, pack_id, summary, tags, school, level, search from public.compendium_spells
  union all select 'item', slug, name, name_pt, edition, pack_id, summary, tags, category, null, search from public.compendium_items
  union all select category, slug, name, name_pt, edition, pack_id, summary, tags, subtype, level, search from public.compendium_entries;
revoke all on public.compendium_index from anon;
grant select on public.compendium_index to authenticated;
```

- [ ] **Step 1: Escrever o pgTAP que falha.** Fixtures (como postgres): usuários `admin` (`...e1`, `profiles.is_site_admin = true`), `dmA` (`...d1`), `pA` (`...a1`), `dmB` (`...d2`), `pB` (`...b1`), `out` (`...f1`); campanha `cA` do `dmA` com `pA`; campanha `cB` do `dmB` com `pB`; pacote `bookA` (`personal-copy`, `campaigns`, prefixo `bka_`) ligado a `cA`; pacote `draft` (`personal-copy`, `private`, prefixo `drf_`); uma linha em cada tabela no pacote SRD, uma `compendium_entries` `feat` em `bookA` (`bka_secret-feat`), um monstro em `bookA` (`bka_secret-beast`), uma entrada em `draft`.

`compendium_packs.test.sql`, casos (registrar a contagem em `plan(n)`):
1. Os dois pacotes fixos existem com os UUIDs, `in_repo` verdadeiro e o `attribution` do SRD igual ao texto exato.
2. `pA` lê `srd-5-2-1`, `homebrew`, `bookA`; não lê `draft`.
3. `pB` e `dmB` não leem `bookA` nem `draft`.
4. `out` (sem campanha) lê só os dois públicos.
5. `admin` lê os quatro.
6. Insert de pacote por `dmA`: falha (RLS).
7. `check`: `personal-copy` com `public` falha; `personal-copy` sem prefixo falha; `in_repo` com `personal-copy` falha; slug `Book A` falha.
8. `compendium_pack_campaigns`: `dmA` lê a linha de `cA`; `pA` e `dmB` não leem; `dmA` não insere.
9. `compendium_readable_pack_ids` sem `execute` para `anon` (`has_function_privilege`).

`compendium_entries.test.sql`, casos:
1. Padrões: como postgres, inserir em cada uma das três tabelas uma linha só com `slug` e `name` (sem `pack_id`) e conferir que o `pack_id` é o do homebrew e a `edition` é `2024`. (O preenchimento por `source` da migração é conferido na B4 com os dados importados, porque os testes rodam depois da migração.)
2. `pA` lê `bka_secret-feat` e `bka_secret-beast`; `pB` não lê nenhum dos dois em `compendium_entries`, `compendium_monsters` nem `compendium_index`.
3. `pA` lê as linhas SRD das três tabelas (a mudança de política não tirou leitura).
4. `pA` não insere, não atualiza e não apaga em nenhuma das quatro tabelas; `admin` insere em `compendium_entries`.
5. `check`: categoria `weapon` falha; slug `Bad Slug` falha; `edition '2025'` falha; `data '[]'` falha; `level 31` falha; `rarity 'very rare'` falha; duplicata `(feat, bka_secret-feat)` falha; mesmo slug em outra categoria passa.
6. `search`: `select count(*) from compendium_entries where search @@ to_tsquery('simple', 'secr:*')` como `admin` é 1; com `name_pt 'Talento Secreto'` atualizado, `to_tsquery('simple', 'secreto')` acha.
7. `unaccent_basic('Mãos Mágicas')` é `maos magicas`.
8. `compendium_index` como `pA` contém o `feat` e as linhas SRD; como `pB` não contém `bka_`.

- [ ] **Step 2: Rodar e confirmar a falha.** Run: `npx --no-install supabase test db`. Expected: FAIL nos arquivos novos (tabelas não existem); os antigos passam.
- [ ] **Step 3: Escrever a migração.**
- [ ] **Step 4: Aplicar e testar.** Run: `npx --no-install supabase migration up && npx --no-install supabase test db`. Expected: PASS em todos os arquivos, incluindo `combat_encounters.test.sql` e `combat_add_monsters.test.sql`.
- [ ] **Step 5: Commit**

```bash
git add app/supabase/migrations/20261210120000_compendium_packs_entries.sql app/supabase/tests/compendium_packs.test.sql app/supabase/tests/compendium_entries.test.sql
git commit -m "Add compendium packs, generic entries and pack-based read rules"
```

---

### Task B2: Gatilho de pacote no token

**Modelo:** Sonnet. **Revisão do Opus:** sim. Foco: a função SECURITY DEFINER só lê, não escreve, recusa monstro de pacote não público e não ligado à campanha do token, roda também dentro de `add_encounter_monsters` e `open_encounter`, não bloqueia `update` de outras colunas (o jogador arrastando token), e não tem `execute` para clientes.

**Files:**
- Create: `app/supabase/migrations/20261210130000_compendium_token_pack_guard.sql`, `app/supabase/tests/compendium_token_guard.test.sql`

**Interfaces:**

```sql
create function public.compendium_pack_visible_in_campaign(p_pack_id uuid, p_campaign_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.compendium_packs p where p.id = p_pack_id and (
    p.visibility = 'public'
    or (p.visibility = 'campaigns' and exists (select 1 from public.compendium_pack_campaigns pc
          where pc.pack_id = p.id and pc.campaign_id = p_campaign_id))))
$$;
revoke all on function public.compendium_pack_visible_in_campaign(uuid, uuid) from public, anon, authenticated;

create function public.tokens_monster_pack_visible() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_pack uuid;
begin
  if new.monster_slug is null then return new; end if;
  if tg_op = 'UPDATE' and new.monster_slug is not distinct from old.monster_slug then return new; end if;
  select pack_id into v_pack from public.compendium_monsters where slug = new.monster_slug;
  if v_pack is null then return new; end if; -- slug desconhecido: comportamento de hoje
  if not public.compendium_pack_visible_in_campaign(v_pack, new.campaign_id) then
    raise exception 'monster not available in this campaign';
  end if;
  return new;
end;
$$;
revoke execute on function public.tokens_monster_pack_visible() from public, anon, authenticated;
create trigger tokens_monster_pack_visible before insert or update of monster_slug on public.tokens
  for each row execute function public.tokens_monster_pack_visible();
```

Pacote `private` não é visível em campanha nenhuma: o admin que quer usar no jogo muda para `campaigns`.

- [ ] **Step 1: pgTAP que falha.** Fixtures como na B1 (copiar o bloco de fixtures), mais mapa `mA` em `cA` e `mB` em `cB`, monstro SRD `goblin-warrior` e monstro `bka_secret-beast` em `bookA` (ligado a `cA`). Casos:
  1. `dmA` chama `add_encounter_monsters` em `mA` com `bka_secret-beast`: passa, cria token.
  2. `dmB` chama `add_encounter_monsters` em `mB` com `bka_secret-beast`: lança `monster not available in this campaign`.
  3. `dmB` insere token direto em `mB` com `monster_slug` `bka_secret-beast`: lança.
  4. `dmB` com `goblin-warrior` em `mB`: passa.
  5. `pA` arrasta o próprio token destravado em `mA` depois do gatilho: passa (o gatilho não dispara).
  6. Slug desconhecido `nao-existe` inserido por `dmA` direto: passa como hoje.
  7. Funções sem `execute` para `authenticated`.
  (Ler `combat_add_monsters.test.sql` para o formato do JSON de `add_encounter_monsters`.)
- [ ] **Step 2: Falha.** Run: `npx --no-install supabase test db`. Expected: FAIL no arquivo novo.
- [ ] **Step 3: Escrever a migração.**
- [ ] **Step 4: Passar.** Run: `npx --no-install supabase migration up && npx --no-install supabase test db`. Expected: PASS em todos.
- [ ] **Step 5: Commit**

```bash
git add app/supabase/migrations/20261210130000_compendium_token_pack_guard.sql app/supabase/tests/compendium_token_guard.test.sql
git commit -m "Block tokens that use monsters from packs outside the campaign"
```

---

### Task B3: Tipos do banco

**Modelo:** Haiku. **Revisão do Opus:** não.

**Files:**
- Modify: `app/src/lib/database.types.ts`, `app/src/lib/compendium.ts`

- [ ] **Step 1:** Run: `npx --no-install supabase gen types typescript --local --schema public > /tmp/compendium-types.ts`. Copiar para `database.types.ts` só os blocos de `compendium_packs`, `compendium_pack_campaigns`, `compendium_entries`, as colunas novas das três tabelas (Row, Insert, Update; `search` como `unknown` só em Row, ausente em Insert e Update) e a view `compendium_index` em `Views`, no mesmo estilo do arquivo. Não mexer em outros blocos.
- [ ] **Step 2:** Em `compendium.ts`: `export type CompendiumEntryRow = Tables['compendium_entries']['Row']`, `CompendiumEntryInsert`, `CompendiumPackRow`, `CompendiumIndexRow` (`Database['public']['Views']['compendium_index']['Row']`). `CompendiumEntityKind` vira `export type CompendiumEntityKind = TypedKind` (importado de `./compendium/kinds`).
- [ ] **Step 3:** Run: `npm run typecheck && npm test && npm run build`. Expected: PASS.
- [ ] **Step 4: Commit** `git add app/src/lib/database.types.ts app/src/lib/compendium.ts && git commit -m "Add compendium pack and entry types"`.

---

### Task B4: Verificação e documentação da fase B

**Modelo:** Sonnet. **Revisão do Opus:** não.

Verificação em navegador, com a stack local migrada e o seed completo importado pelo painel antigo (ainda é o da fase A):

| # | Ação | Esperado |
|---|---|---|
| 1 | Jogador abre `/compendium` | Monstros, magias e itens como antes |
| 2 | Jogador adiciona magia e item na ficha | Funciona; rolagem de magia igual |
| 3 | Mestre monta encontro com goblins e abre combate | PV e CA copiados como antes |
| 4 | Admin importa um JSON de 3 magias pelo painel antigo | Funciona (as colunas novas têm padrão) |
| 5 | Como postgres: pacote `campaigns` ligado a outra campanha, um monstro nele; jogador da campanha atual busca o monstro | Não aparece; resposta de rede sem a linha |

- [ ] **Step 1:** Rodar a tabela acima (dois navegadores como em `docs/superpowers/plans/2026-11-30-combate.md`, A8). Registrar no PR.
- [ ] **Step 2:** `ARCHITECTURE.md`: pacotes, regra de leitura, gatilho do token e o limite (`monster_slug` visível). `app/README.md` (inglês): como criar pacote e ligar a campanha (até a fase C, por SQL do admin). Conferir em-dash com o `grep` da A6.
- [ ] **Step 3: Commit** `git add ARCHITECTURE.md app/README.md && git commit -m "Document compendium packs and read rules"`.

---

# Fase C: importador com prévia (PR próprio, depois da B)

### Task C1: Planejamento da importação (puro)

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/lib/compendium/importPlan.ts`, `app/src/lib/compendium/importPlan.test.ts`

**Interfaces:**

```ts
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
export const IMPORT_MAX_RECORDS = 5000;
export const IMPORT_PART_SIZE = 200;
export type PackInfo = { id: string; slug: string; slug_prefix: string; edition: Edition };
export type ExistingRow = { kind: CompendiumKind; slug: string; pack_id: string; name: string; edition: string; row: Record<string, unknown> };
export type RecordStatus = 'new' | 'update' | 'unchanged' | 'invalid' | 'conflict';
export type PlannedRecord = {
  index: number; kind: CompendiumKind | null; slug: string | null; name: string | null;
  status: RecordStatus; errors: string[]; warnings: string[];
  row: Record<string, unknown> | null; movesFromPack: string | null;
};
export type ImportPlan = { records: PlannedRecord[]; counts: Record<RecordStatus, number> & { warnings: number } };
export function extractRecords(text: string, byteLength: number, defaultKind: CompendiumKind | null):
  { records: { index: number; kind: CompendiumKind | null; value: Record<string, unknown> }[]; fatal: string | null };
export function slugsToLookup(records: ReturnType<typeof extractRecords>['records'], pack: PackInfo): Map<CompendiumKind, string[]>;
export function planImport(a: {
  records: ReturnType<typeof extractRecords>['records']; pack: PackInfo; existing: ExistingRow[];
  allowMove: boolean; userId: string; now: string;
}): ImportPlan;
export function partsOf<T>(items: T[], size?: number): T[][];
export function formatSummary(c: ImportPlan['counts']): string; // texto exato das Global Constraints
```

Regras:
- `extractRecords`: `byteLength > IMPORT_MAX_BYTES` dá `fatal` `File too large. Split it into files of up to 10 MB.`; JSON inválido dá `fatal` `Invalid JSON: <mensagem>`; aceita array, `{monsters|spells|items: [...]}` (kind do nome da chave) e `{entries: [...]}` ou `{pack, entries}`; outro formato dá `fatal` `Expected a JSON array or an object with "entries".`; mais de `IMPORT_MAX_RECORDS` dá `fatal` com o texto exato; item que não é objeto vira registro com `value = {}` e erro na planificação (`Not an object`). O kind de cada registro: `value.category` ou `value.kind` se `isCompendiumKind`, senão o da chave, senão `defaultKind`.
- `planImport`, por registro, na ordem:
  1. Sem kind: `invalid`, `Unknown category`.
  2. Schema não registrado (`SCHEMAS[kind]` ausente): `invalid`, `Category not supported yet`.
  3. `name` ausente: `invalid`, `Missing "name"`.
  4. Slug por `slugForRecord`; `slugProblems` vira erro.
  5. `safeParse` do schema com o registro (com o slug calculado); erros por `formatZodIssues`.
  6. Duplicata no arquivo (mesmo kind e slug): os dois `invalid`, `Duplicate slug in file (records #i and #j)`.
  7. `row = toRow(...)`.
  8. Existente com mesmo kind e slug: pacote diferente: `conflict` com `movesFromPack` (vira `update` se `allowMove`); mesmo pacote: `unchanged` se `stableEqual(row sem created_by e updated_at, existente.row sem created_by, updated_at, id, created_at, search)` senão `update`. Sem existente: `new`.
  9. Aviso `Possible duplicate of <slug> (same name and edition)` quando outro existente ou outro registro do arquivo do mesmo kind tem `normalizeName` e `edition` iguais e slug diferente.
- `stableEqual`: igualdade profunda com chaves em qualquer ordem; `null` e ausente são iguais.
- `counts.warnings` = registros com pelo menos um aviso.

- [ ] **Step 1: Testes que falham** (com schemas de `spell` e um `feat` de teste registrado):

| Caso | Esperado |
|---|---|
| Arquivo com 11 MB declarado | `fatal` de tamanho |
| `'{x'` | `fatal` começando com `Invalid JSON` |
| `{"spells":[{name:'Fireball',...}]}` | 1 registro, kind `spell` |
| 5001 registros | `fatal` de quantidade |
| Registro sem `name` | `invalid`, `Missing "name"` |
| Magia nível 12 | `invalid`, erro com `level:` |
| Duas magias `fireball` | as duas `invalid` com `Duplicate slug in file` |
| `fireball` existente no mesmo pacote, igual | `unchanged` |
| igual mas com `level` diferente | `update` |
| `fireball` existente em outro pacote | `conflict`, `movesFromPack`; com `allowMove` vira `update` |
| Pacote `phb24_` e slug `hex` | `invalid`, `Slug must start with phb24_` |
| `Goblin Warrior` novo com slug `homebrew_goblin-warrior` e existente `goblin-warrior` mesmo nome e edição | `new` com aviso `Possible duplicate of goblin-warrior` |
| `formatSummary` | `2 new, 1 updates, 0 unchanged, 3 invalid, 1 conflicts, 1 warnings` |
| `partsOf` de 450 itens | partes de 200, 200, 50 |

- [ ] **Step 2: Falha.** Run: `npm test -- importPlan`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Passar.** Run: `npm test && npm run typecheck`. Expected: PASS. Medir também num teste: planejar 5000 magias geradas leva menos de 2000 ms (`expect(ms).toBeLessThan(2000)`).
- [ ] **Step 5: Commit**

```bash
git add app/src/lib/compendium/importPlan.ts app/src/lib/compendium/importPlan.test.ts
git commit -m "Plan compendium imports with per-record errors and duplicates"
```

---

### Task C2: Leitura do existente e gravação em partes

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/lib/compendium/importIo.ts`, `app/src/lib/compendium/importIo.test.ts`

**Interfaces:**

```ts
type Client = SupabaseClient<Database>;
export async function fetchExisting(supabase: Client, lookup: Map<CompendiumKind, string[]>): Promise<ExistingRow[]>;
export async function fetchExistingByNames(supabase: Client, kinds: CompendiumKind[], names: string[]): Promise<ExistingRow[]>; // para avisos de nome
export async function writePlan(supabase: Client, plan: ImportPlan,
  onProgress: (done: number, total: number) => void): Promise<{ saved: number; error: { part: number; total: number; message: string } | null }>;
```

Regras: `fetchExisting` consulta a tabela de cada kind (`tableOf`) em partes de 200 slugs (`.in('slug', part)`, e `.eq('category', kind)` na genérica) e devolve as linhas completas; `fetchExistingByNames` usa `ilike` escapado por nome, até 200 nomes por consulta, só na genérica e nas três tabelas do kind presente. `writePlan` grava só `new` e `update`, agrupados por tabela, em partes de 200, em sequência, com `upsert(rows, { onConflict: 'slug' })` nas três e `'category,slug'` na genérica; para na primeira falha. Testes com um cliente falso (objeto com `from()` encadeável que registra chamadas), sem rede.

- [ ] **Step 1: Testes que falham:** `fetchExisting` com 450 slugs de `spell` faz 3 consultas `.in` de 200, 200, 50; genérica inclui `.eq('category', ...)`; `writePlan` com 3 `new`, 1 `unchanged`, 1 `invalid` grava 3; com erro na parte 2 de 3 devolve `{saved: 200, error: {part: 2, total: 3, ...}}` e não chama a parte 3; `onConflict` certo por tabela.
- [ ] **Step 2: Falha.** Run: `npm test -- importIo`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Passar.** Run: `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git add app/src/lib/compendium/importIo.ts app/src/lib/compendium/importIo.test.ts && git commit -m "Read existing compendium rows and write import plans in parts"`.

---

### Task C3: Formulário de importação com prévia

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/components/compendium/admin/CompendiumImportForm.tsx`, `ImportPreview.tsx`, `PackSelect.tsx`
- Modify: `app/src/app/admin/compendium/page.tsx`
- Delete: `app/src/components/CompendiumBulkImportForm.tsx`

Comportamento:
- `PackSelect`: lista `compendium_packs` (nome, licença, visibilidade); padrão `srd-5-2-1`.
- `Default category`: `select` com `All in file` (nulo) e os 27 tipos por `KIND_LABEL`.
- Área de texto e envio de arquivo (como hoje); o tamanho em bytes vem de `file.size` ou `new Blob([text]).size`.
- `Preview`: `extractRecords`, `slugsToLookup`, `fetchExisting`, `fetchExistingByNames`, `planImport`. Mostra `formatSummary`, a tabela das 50 primeiras mensagens (registro `#n`, kind, slug, status, mensagem), as linhas `conflict` com `from <pacote>`, e `Copy full report` (copia JSON com todos os registros planejados, sem `row`).
- `Move entries between packs` (checkbox): refaz o plano.
- `Import {n} entries` (n = `new + update`), desabilitado com zero; durante a gravação, barra `done/total`; no fim, `formatSummary` do que foi gravado ou a mensagem exata de parada.
- Mudar texto, pacote ou categoria invalida a prévia (botão de importar some até nova prévia).
- Página do admin: contagem por tipo (três tabelas e genérica agrupada por `category`), um único `CompendiumImportForm`, e link para `/compendium`.

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar.** Run: `npm run typecheck && npm test && npm run build`. Expected: PASS.
- [ ] **Step 3: Commit**

```bash
git add app/src/components/compendium/admin app/src/app/admin/compendium/page.tsx
git rm app/src/components/CompendiumBulkImportForm.tsx
git commit -m "Replace bulk import with validated preview and confirmation"
```

---

### Task C4: Pacotes no admin

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/components/compendium/admin/PackForm.tsx`, `PackCampaigns.tsx`
- Modify: `app/src/app/admin/compendium/page.tsx`

Comportamento: `New pack` abre `PackForm` (slug, nome, edição, licença, visibilidade, prefixo, atribuição, notas; `in_repo` só quando licença `cc-by-4.0` ou `own`); erros de `check` do banco aparecem como `Could not save. <mensagem>`. `PackCampaigns` lista as campanhas ligadas a um pacote `campaigns` e permite ligar (por `select` das campanhas que o admin vê; o admin é membro das próprias campanhas) e desligar. Pacotes fixos não podem ter licença trocada (campos desabilitados).

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar.** Run: `npm run typecheck && npm test && npm run build`. Expected: PASS.
- [ ] **Step 3: Commit** `git add app/src/components/compendium/admin app/src/app/admin/compendium/page.tsx && git commit -m "Manage compendium packs and their campaigns"`.

---

### Task C5: Exportar JSON

**Modelo:** Haiku. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/components/compendium/admin/ExportButton.tsx`, `app/src/lib/compendium/exportPack.ts`, `exportPack.test.ts`

**Interfaces:** `export function rowsToExport(kind: CompendiumKind, rows: Record<string, unknown>[]): Record<string, unknown>[]` (inverso de `toRow`: remove `id`, `pack_id`, `created_by`, `created_at`, `updated_at`, `search`; na genérica espalha `data` no registro, renomeia `description_md` para `description` e põe `category`; remove colunas de faceta). Arquivo `{"pack": "<slug>", "entries": [...]}`, nome `<pack>-<kind>.json`. Pacote com licença `personal-copy` ou `other`: o botão mostra `Private content. Do not commit this file.`

- [ ] **Step 1: Teste que falha:** `planImport` de `rowsToExport(toRow(r))` dá `unchanged` contra a própria linha (ida e volta), para uma magia e para um talento de teste.
- [ ] **Step 2: Falha.** Run: `npm test -- exportPack`. Expected: FAIL.
- [ ] **Step 3: Implementar** a função e o botão (por pacote e tipo, na página do admin).
- [ ] **Step 4: Passar.** Run: `npm test && npm run typecheck && npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `git add app/src/lib/compendium/exportPack.ts app/src/lib/compendium/exportPack.test.ts app/src/components/compendium/admin/ExportButton.tsx app/src/app/admin/compendium/page.tsx && git commit -m "Export compendium packs as importable JSON"`.

---

### Task C6: Verificação E2E e documentação da fase C

**Modelo:** Sonnet. **Revisão do Opus:** não.

Padrão de verificação: Playwright com dois contextos (admin e jogador), sessões por cookie e conferência por `psql`, como nos roteiros já usados para o combate e a névoa (referência: `lib.js` e `s5.js` no diretório `e2e/` do scratchpad do coordenador). Copiar o padrão para um diretório novo no scratchpad; nada disso entra no repositório.

| # | Ação | Esperado |
|---|---|---|
| 1 | Admin cola arquivo misto: 2 magias novas, 1 igual à do banco, 1 com nível 12, 1 duplicada no arquivo | Prévia `2 new, 0 updates, 1 unchanged, 3 invalid, 0 conflicts, 0 warnings`; nada gravado (`psql`) |
| 2 | `Import 2 entries` | 2 linhas novas; rodar de novo dá `0 new ... 2 unchanged` |
| 3 | Arquivo com a `fireball` em outro pacote | `conflict`; com `Move entries between packs` vira update e muda `pack_id` |
| 4 | Importar `seed-data/spells.json` inteiro (339) | Prévia em menos de 5 s; gravação em 2 partes; contagem final 339 |
| 5 | Pacote `campaigns` ligado à campanha A com um talento; jogador de A e jogador de B buscam no `/compendium` (ainda o navegador antigo: conferir pela rede com `select` na genérica) | A recebe a linha; B não |

- [ ] **Step 1:** Rodar e registrar no PR.
- [ ] **Step 2:** `docs/compendium-templates/README.md`: trocar as seções "Como usar" e "Checklist de validação" pelo fluxo novo (pacote, prévia, confirmação, limites), manter as convenções. `app/README.md`: como importar. Conferir em-dash.
- [ ] **Step 3: Commit** `git add docs/compendium-templates/README.md app/README.md && git commit -m "Document the validated compendium importer"`.

---

# Fase D: categorias de personagem (PR próprio; D1 a D4 podem ir antes do seed)

Padrão de toda tarefa de schema (D1 a D3, E1 a E3), repetido aqui para não ser decidido por quem executa:
- Arquivo `app/src/lib/compendium/schemas/<categoria>.ts` exporta `<camel>Schema = z.object({...entryCommonShape, <campos da spec seção 7>, description: markdownSchema.optional(), extra: z.record(z.unknown()).optional()}).strict()` com os `superRefine` da spec seção 6.4, o tipo inferido e `facets<Camel>(r): FacetColumns` conforme a linha "Faceta" da spec; e chama `registerKind('<categoria>', schema, facets)` no carregamento.
- `app/src/lib/compendium/schemas/all.ts` importa todos os arquivos de categoria (efeito de registro) e é importado por `importPlan.ts`, `seed.test.ts` e `templates.test.ts`.
- Teste `<categoria>.test.ts`: um mínimo válido, o modelo completo válido, e os inválidos listados na tarefa.
- Modelo `docs/compendium-templates/<categoria>.json`: array com 1 registro completo no formato plano (spec 6.2), texto SRD marcado `(resumido)` só quando for do SRD, ou homebrew escrito do zero com slug `homebrew_...` e pacote homebrew. `templates.test.ts` passa a validar todos os modelos que têm schema registrado.
- Commit por tarefa: `git add app/src/lib/compendium/schemas docs/compendium-templates && git commit -m "<mensagem da tarefa>"`.
- Verificação de toda tarefa: Run `npm test && npm run typecheck`. Expected: PASS.

### Task D1: Classe e subclasse

**Modelo:** Sonnet. **Revisão do Opus:** não.

Campos: spec 7.1. `superRefine`: 20 níveis em ordem, bônus de proficiência pela fórmula, chaves de feature existentes, arrays de conjuração com 20 posições (cada valor inteiro 0 a 30), `saving_throw_proficiencies` com 2 atributos distintos, `subclass_level` 1 a 20. Faceta: tudo nulo na classe; subclasse `parent_slug = class_slug`.
Modelos: atualizar `class.json` (Fighter) e `subclass.json` para o formato plano final; o `class.json` atual tem a tabela "de memória": nesta tarefa ela só precisa passar no schema; a conferência com o SRD é da D6.
Inválidos: 19 níveis; nível 5 com bônus 2; feature `extra-attack` em `progression` sem existir em `features`; `hit_die: 7`; subclasse sem `class_slug`.
Mensagem de commit: `Add class and subclass compendium schemas`.

### Task D2: Espécie, antecedente e talento

**Modelo:** Sonnet. **Revisão do Opus:** não.

Campos: spec 7.2, 7.3, 7.4. Antecedente: `superRefine` por edição (2024 exige `ability_score_options` com 3 distintos, `origin_feat_slug`, 2 perícias; 2014 exige `feature`). Talento: `feat_category` vira `subtype`; `level` de `prerequisite_rule.level`.
Modelos: atualizar `species.json`, `background.json`, `feat.json`.
Inválidos: antecedente 2024 sem talento de origem; `ability_score_options` com `str` repetido; perícia `animal-handling`; talento `feat_category: 'heroic'`; espécie `size_options: ['colossal']`.
Mensagem: `Add species, background and feat compendium schemas`.

### Task D3: Outras opções de criação, opções de classe e idioma

**Modelo:** Sonnet. **Revisão do Opus:** não.

Campos: spec 7.5, 7.6, 7.19. Opção de classe: `class_slugs` não vazio; `subtype = option_kind`; `level` de `prerequisite_rule.level` ou `class_level`.
Modelos: criar `character-option.json` (registro SRD resumido: "Creating a Background" como `background-rule`), `class-option.json` (uma invocação do SRD resumida), e atualizar `language.json`. Não apagar `skill.json`, `tool.json`, `weapon-mastery.json` nem `rollable-table.json` nesta tarefa: marcá-los no `README.md` dos modelos como substituídos (spec 4.3); a E2 apaga os três últimos quando os substitutos existirem, e `skill.json` fica como referência (perícias continuam em `dnd.ts`).
Inválidos: `option_kind: 'spell'`; opção de classe sem `class_slugs`; idioma `language_rarity: 'common'`.
Mensagem: `Add character option, class option and language schemas`.

### Task D4: Referências e testes de seed por pacote

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/lib/compendium/references.ts`, `references.test.ts`
- Modify: `app/src/lib/compendium/seed.test.ts`, `app/src/lib/compendiumSeed.test.ts` (mantido como está)

**Interfaces:**

```ts
export type RefIssue = { kind: CompendiumKind; slug: string; path: string; target: { kind: CompendiumKind; slug: string } };
export function collectReferences(kind: CompendiumKind, record: Record<string, unknown>): { path: string; kind: CompendiumKind; slug: string }[];
export function checkReferences(records: { kind: CompendiumKind; record: Record<string, unknown> }[], known: ReadonlySet<string>): RefIssue[]; // known: 'kind:slug'
```

`collectReferences` lê: `relations[]`; `subclass.class_slug` (class); `background.origin_feat_slug` (feat); `background.starting_equipment[].items[].slug` e `class.starting_equipment` (item); `subclass.granted_spells[].spell_slugs` (spell); `class-option.class_slugs` (class); `item.weapon_detail.mastery` (item-property); `deck.item_slug`, `vehicle.item_slug` (item).
`seed.test.ts`: para cada arquivo de `app/supabase/seed-data/*.json`, a categoria vem do nome (`monsters.json` monster, `spells.json` spell, `items.json` e `items-magic.json` item, `<categoria>.json` a categoria); cada registro passa no schema; arquivos com `{"pack": ...}` só podem ter `srd-5-2-1` ou `homebrew` (falha com `Only SRD or own content may be committed`); `checkReferences` sobre o seed inteiro não tem problemas.

- [ ] **Step 1: Testes que falham** de `references.test.ts` (subclasse aponta classe inexistente; antecedente aponta talento existente; item de equipamento `srd_chain-mail` resolve com o seed de itens).
- [ ] **Step 2: Falha.** Run: `npm test -- references seed`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Passar.** Run: `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git add app/src/lib/compendium && git commit -m "Check compendium cross references and seed licensing"`.

### Task D5: Preparar a fonte do SRD e transcrever idiomas, talentos, antecedentes e espécies

**Modelo:** Sonnet. **Revisão do Opus:** não (revisão de dados pelo coordenador).

- [ ] **Step 1: Fonte.** Fora do repositório: `mkdir -p "$SCRATCH/srd" && cd "$SCRATCH/srd" && curl -sSL -o srd.pdf https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf && pdftotext -layout srd.pdf srd.txt`. Conferir que a primeira página diz `System Reference Document 5.2.1` e CC-BY-4.0. Se o download falhar, parar e pedir ao coordenador o PDF (não usar outro site).
- [ ] **Step 2: Transcrever** para `app/supabase/seed-data/`, cada arquivo `{"pack": "srd-5-2-1", "entries": [...]}`, texto copiado do SRD (sem resumir), regras em `rules_md`/`desc` em Markdown seguro:
  - `language.json`: Standard Languages e Rare Languages (Druidic e Thieves' Cant como `secret`), com `typical_speakers`, `script` quando a tabela tiver.
  - `feat.json`: todos os talentos de "Feats" (origem, gerais, estilos de luta, dádivas épicas), com `prerequisite_rule` quando o texto tiver nível ou atributo.
  - `background.json`: Acolyte, Criminal, Sage, Soldier (2024), `relations` `grants` para o talento.
  - `species.json`: as 9, com `lineage_options` (Dragonborn, Elf, Gnome, Goliath, Tiefling) e `effects` de `sense` para Darkvision.
- [ ] **Step 3: Verificar.** Acrescentar em `seed.test.ts` as contagens esperadas (`background` 4, `species` 9; `feat` e `language` com a contagem do SRD, registrando no PR a lista de nomes usada). Run: `npm test -- seed`. Expected: PASS.
- [ ] **Step 4: Commit** `git add app/supabase/seed-data app/src/lib/compendium/seed.test.ts && git commit -m "Add SRD 5.2.1 languages, feats, backgrounds and species"`.

### Task D6: Transcrever classes e subclasses

**Modelo:** Sonnet. **Revisão do Opus:** sim. Foco: conferência por amostragem das tabelas de progressão (Fighter, Wizard, Warlock, Paladin completas; demais em 5 níveis escolhidos) contra o `srd.txt`, e nenhum texto fora do SRD.

- [ ] **Step 1:** `class.json` com as 12 classes: `progression` com as colunas da tabela de cada classe em `columns` (ex.: `rages`, `rage_damage`, `weapon_mastery`), `features` com o texto completo, `spellcasting` com `cantrips_known`, `prepared_spells`, `slots` (ou `pact_slots`, `pact_slot_level` do Bruxo), `starting_equipment` com slugs de `items.json` (`srd_...`), escolhas por nível em `progression[].choices` (`subclass` no `subclass_level`, `asi-or-feat` nos níveis do SRD, `class-option` para invocações e metamagia com `filter`). Uma classe por commit é aceitável.
- [ ] **Step 2:** `subclass.json` com as 12 subclasses (spec 3.1), `granted_spells` onde o SRD tiver.
- [ ] **Step 3:** Atualizar `docs/compendium-templates/class.json` com o Fighter transcrito (agora conferido) e remover do `README.md` a nota "escrita de memória".
- [ ] **Step 4: Verificar.** Run: `npm test`. Expected: PASS (schemas checam 20 níveis e bônus; `checkReferences` resolve itens e talentos).
- [ ] **Step 5: Commit** `git add app/supabase/seed-data docs/compendium-templates && git commit -m "Add SRD 5.2.1 classes and subclasses"`.

### Task D7: Transcrever opções de classe e de criação

**Modelo:** Sonnet. **Revisão do Opus:** não.

- [ ] **Step 1:** `class-option.json`: Metamagic Options (`metamagic`, `class_slugs: ['sorcerer']`, `cost` em `sorcery-points`) e Eldritch Invocation Options (`eldritch-invocation`, `class_slugs: ['warlock']`, `prerequisite_rule` com nível e magia).
- [ ] **Step 2:** `character-option.json`: os métodos de gerar atributos de Character Creation (`ability-generation`) e "Creating a Background" (`background-rule`).
- [ ] **Step 3: Verificar e commit.** Run: `npm test`. `git add app/supabase/seed-data && git commit -m "Add SRD 5.2.1 class options and character creation options"`.

### Task D8: Verificação da fase D

**Modelo:** Sonnet. **Revisão do Opus:** não.

- [ ] **Step 1:** Stack local: importar pelo painel `language.json`, `feat.json`, `background.json`, `species.json`, `class.json`, `subclass.json`, `class-option.json`, `character-option.json`, nessa ordem; a prévia de cada um mostra 0 inválidos; uma segunda importação de cada um mostra tudo `unchanged`.
- [ ] **Step 2:** `app/supabase/seed-data/README.md`: lista dos arquivos novos, pacote, ordem de importação e a atribuição exata.
- [ ] **Step 3: Commit** `git add app/supabase/seed-data/README.md && git commit -m "Document character compendium seed files"`.

---

# Fase E: categorias de mundo e mestre (PR próprio, paralela à D depois da C)

Mesmo padrão de schema da fase D.

### Task E1: Condição, doença, ação, perigo e armadilha

**Modelo:** Sonnet. **Revisão do Opus:** não.

Campos: spec 7.10, 7.11, 7.12, 7.15. Condição: `condition_key` igual ao slug; `levels` só em `exhaustion`. Armadilha: `level_min <= level_max`, `scaling` sem sobreposição, `subtype = severity`, `level = level_min`.
Modelos: atualizar `condition.json`; criar `disease.json`, `action.json`, `hazard.json`, `trap.json` (registros SRD resumidos: Sight Rot, Dash, Strong Wind, Falling Net).
Inválidos: condição com `levels` sem ser exaustão; armadilha `level_min 5` e `level_max 4`; `severity: 'deadly'` com `edition 2024` válido e `severity: 'setback'` com `edition 2024` inválido; ação `action_time: 'swift'`.
Mensagem: `Add condition, disease, action, hazard and trap schemas`.

### Task E2: Objeto, veículo, propriedade de item, tabela e baralho

**Modelo:** Sonnet. **Revisão do Opus:** não.

Campos: spec 7.9, 7.16, 7.18 (`item-property`), 7.23, 7.24. Objeto e veículo usam `actionSchema` de `monster.ts`. Tabela: intervalos cobrindo o dado (função pura `diceRange(dice)` em `schemas/table.ts`: `1dN` dá 1 a N; `2d6` dá 2 a 12; `1d100` dá 1 a 100; outro formato inválido); tabela `reference` sem `dice` e com `entries` sem `min`/`max`. Baralho: chaves de carta únicas; `variants[].card_keys` existentes; `draw_die` cobre o total quando informado.
Modelos: criar `object.json` (homebrew: porta de ferro reforçado), `vehicle.json` (Sailing Ship do SRD resumido), `item-property.json` (Topple resumido), `table.json` (substitui `rollable-table.json`, que é apagado), `deck.json` (homebrew escrito do zero, 6 cartas). Apagar `weapon-mastery.json` e `tool.json` e atualizar o `README.md` dos modelos (ferramenta é item com `data.tool`).
Inválidos: tabela `1d6` com faixas 1-3 e 5-6; carta repetida; veículo sem `hit_points`; objeto `object_size: 'colossal'`.
Mensagem: `Add object, vehicle, item property, table and deck schemas`.

### Task E3: Deidade, culto, dádiva, recompensa, bastião e psiônico

**Modelo:** Sonnet. **Revisão do Opus:** não.

Campos: spec 7.7, 7.8, 7.13, 7.17, 7.20, 7.21. Bastião: `level` em 0, 5, 9, 13, 17; `orders` sem repetição.
Modelos: criar `deity.json`, `cult.json`, `boon.json`, `gift.json`, `bastion-facility.json`, `psionic.json`, todos homebrew escritos do zero (nenhum nome nem regra de livro), slugs `homebrew_...`.
Inválidos: bastião `level 6`; deidade sem `pantheon`; dádiva `subtype` fora da lista; psiônico `modes` com `cost.amount` negativo.
Mensagem: `Add deity, cult, boon, gift, bastion and psionic schemas`.

### Task E4: Campos estruturados opcionais de magia e item

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:** Modify `app/src/lib/compendium/schemas/spell.ts`, `item.ts` e testes.
`spell.data` aceita (além de qualquer chave já existente no seed) `area`, `save_ability`, `attack`, `damage`, `scaling` da spec 7.22, validados quando presentes. `item.weapon_detail.mastery` (slug), `range`; `item.data.magic` e `item.data.tool` da spec 7.18; `superRefine`: `rarity` presente exige `category` mágica ou `weapon`/`armor`; `data.magic.bonus` só 1, 2 ou 3.
Inválidos: `data.magic.bonus: 4`; `data.magic.charges.recharge: 'weekly'`; `scaling.kind: 'level'`.
Mensagem: `Validate structured spell and magic item fields`.

### Task E5: Transcrever regras do mundo

**Modelo:** Sonnet. **Revisão do Opus:** não.

Fonte: o `srd.txt` da D5 (repetir o Step 1 da D5 se não existir). Arquivos `{"pack": "srd-5-2-1", "entries": [...]}`:
- `condition.json`: as 15 do Rules Glossary; teste novo em `seed.test.ts`: toda chave de `CONDITIONS` de `combat.ts` mais `exhaustion` existe como slug.
- `disease.json`: Cackle Fever, Sewer Plague, Sight Rot, Demonic Possession.
- `action.json`: as 12 ações.
- `hazard.json`: Environmental Effects, Fear and Mental Stress, e os perigos do glossário (conferir a lista no `srd.txt` e registrar no PR).
- `trap.json`: as 8 armadilhas com `scaling` de "At Higher Levels".
- `item-property.json`: propriedades de arma e as 8 maestrias; e acrescentar `weapon_detail.mastery` aos itens de arma de `items.json` conforme a tabela de armas do SRD (alteração de seed; `seed.test.ts` confere que toda arma tem `mastery`).
- `vehicle.json`: os 7 navios da tabela, com `relations` `item` para o item correspondente de `items.json`.
- `table.json`: Object Armor Class, Object Hit Points e Travel Pace (`reference`).
- [ ] **Step 1:** Transcrever.
- [ ] **Step 2: Verificar.** Run: `npm test`. Expected: PASS.
- [ ] **Step 3: Commit** `git add app/supabase/seed-data app/src/lib/compendium/seed.test.ts && git commit -m "Add SRD 5.2.1 rules glossary, traps, hazards and vehicles"`.

### Task E6: Itens mágicos do SRD

**Modelo:** Sonnet. **Revisão do Opus:** não.

- [ ] **Step 1:** `items-magic.json` (array no formato de `compendium_items`, `source` `SRD 5.2.1`) com todos os itens de "Magic Items A-Z": slug `srd_<slugify(nome)>`, `category` pela linha de tipo do SRD (`wondrous-item`, `potion`, `ring`, `rod`, `scroll`, `staff`, `wand`, `weapon`, `armor`), `rarity` com hífen (`very-rare`), `requires_attunement`, `description` completa, `data.magic` (cargas, bônus, magias) quando o texto disser. Itens de variante (ex.: armas +1, +2, +3) viram um registro por variante com `data.magic.variant_of`.
- [ ] **Step 2:** Nenhum slug de `items-magic.json` repete um de `items.json` (teste em `seed.test.ts`); nenhum nome repete (o teste atual de nomes vale para os dois arquivos juntos).
- [ ] **Step 3: Verificar e commit.** Run: `npm test`. `git add app/supabase/seed-data app/src/lib/compendium/seed.test.ts && git commit -m "Add SRD 5.2.1 magic items"`.

### Task E7: Verificação da fase E

**Modelo:** Sonnet. **Revisão do Opus:** não.

- [ ] **Step 1:** Importar localmente todos os arquivos novos pelo painel; prévias sem inválidos; reimportar dá `unchanged`. Adicionar 3 itens mágicos a uma ficha (CA e ataque continuam certos).
- [ ] **Step 2:** Atualizar `app/supabase/seed-data/README.md` (arquivos, contagens, ordem) e `docs/compendium-templates/README.md` (tabela de estado: todas as categorias com schema e modelo).
- [ ] **Step 3: Commit** `git add app/supabase/seed-data/README.md docs/compendium-templates/README.md && git commit -m "Document world and DM compendium seed files"`.

---

# Fase F: busca e navegador (PR próprio, depois da B; melhor depois de D e E)

### Task F1: Índices de busca

**Modelo:** Haiku. **Revisão do Opus:** sim. Foco: só remove os três índices antigos (`compendium_monsters_name_idx`, `compendium_spells_name_idx`, `compendium_items_name_idx`) e acrescenta índice `(name)` b-tree nas três tabelas para ordenação; nada mais.

**Files:** Create `app/supabase/migrations/20261210140000_compendium_search_indexes.sql`.

- [ ] **Step 1:** Escrever (`drop index if exists ...`; `create index ... (name)`).
- [ ] **Step 2:** Run: `npx --no-install supabase migration up && npx --no-install supabase test db`. Expected: PASS.
- [ ] **Step 3: Commit** `git add app/supabase/migrations/20261210140000_compendium_search_indexes.sql && git commit -m "Replace unused Portuguese name indexes"`.

### Task F2: Facetas e consulta de texto (puras)

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:** Create `app/src/lib/compendium/facets.ts`, `search.ts`, `facets.test.ts`, `search.test.ts`.

**Interfaces:**

```ts
export type FacetDef =
  | { key: string; label: string; kind: 'enum'; column?: string; dataPath?: string; array?: boolean; options: { value: string; label: string }[] }
  | { key: string; label: string; kind: 'range'; column: string; min: number; max: number; step: number }
  | { key: string; label: string; kind: 'bool'; column?: string; dataPath?: string };
export const FACETS: Record<CompendiumKind, FacetDef[]>; // spec 9.1; comuns (pack, edition) ficam fora, em COMMON_FACETS
export const COMMON_FACETS: FacetDef[];
export type FacetValue = string | boolean | [number, number];
export type Filter =
  | { op: 'eq'; column: string; value: string | number | boolean }
  | { op: 'contains'; column: string; value: unknown } // array ou jsonb
  | { op: 'gte' | 'lte'; column: string; value: number };
export function facetsToFilters(kind: CompendiumKind, values: Record<string, FacetValue>): Filter[];
export function buildPrefixQuery(text: string): string | null; // spec 9.2
```

Regras: `dataPath` `class_slugs` vira `{op: 'contains', column: 'data', value: {class_slugs: [v]}}`; coluna array (`classes`, `tags`) vira `contains` com `[v]`; faixa vira `gte` e `lte`; valor vazio não gera filtro. `buildPrefixQuery('Bola de Fogo!')` dá `bola:* & de:* & fogo:*`; `'  '` dá `null`; `'Mãos'` dá `maos:*`; caracteres fora de `[a-z0-9]` separam tokens.

- [ ] **Step 1: Testes que falham** com os casos acima e: magia nível 3 e classe `Wizard`; monstro CR 1 a 5; opção de classe `warlock`; edição `2014`.
- [ ] **Step 2: Falha.** Run: `npm test -- facets search`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Passar.** Run: `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git add app/src/lib/compendium/facets.ts app/src/lib/compendium/search.ts app/src/lib/compendium/facets.test.ts app/src/lib/compendium/search.test.ts && git commit -m "Add compendium facets and prefix search"`.

### Task F3: Consultas

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:** Create `app/src/lib/compendium/query.ts`; modify `app/src/lib/compendiumLookup.ts` (só para reexportar ou manter; as funções antigas continuam).

**Interfaces:**

```ts
export const PAGE_SIZE = 50;
export async function searchKind(supabase: Client, a: { kind: CompendiumKind; text: string; facets: Record<string, FacetValue>; page: number; withCount: boolean }):
  Promise<{ rows: Record<string, unknown>[]; total: number | null }>;
export async function searchIndex(supabase: Client, a: { text: string; kinds: CompendiumKind[] | null; edition: Edition | null; limit: number }): Promise<CompendiumIndexRow[]>;
export async function fetchEntry(supabase: Client, kind: CompendiumKind, slug: string): Promise<Record<string, unknown> | null>;
export async function fetchEntriesBySlugs(supabase: Client, category: EntryCategory, slugs: string[]): Promise<Map<string, CompendiumEntryRow>>;
export async function fetchPacks(supabase: Client): Promise<CompendiumPackRow[]>;
```

Regras: texto com `buildPrefixQuery` vira `.textSearch('search', q, { config: 'simple' })` (sem `type`, para usar `to_tsquery`); filtros de `facetsToFilters` aplicados com `.eq`, `.contains`, `.gte`, `.lte`; genérica sempre com `.eq('category', kind)`; ordem por `level` e `name` em magias, `name` no resto; `range(page * 50, page * 50 + 49)`; `count: 'exact'` só com `withCount`.

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar.** Run: `npm run typecheck && npm test`. Expected: PASS.
- [ ] **Step 3: Commit** `git add app/src/lib/compendium/query.ts app/src/lib/compendiumLookup.ts && git commit -m "Add compendium search queries"`.

### Task F4: Navegador novo

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:**
- Create: `app/src/components/compendium/CompendiumExplorer.tsx`, `KindNav.tsx`, `FacetPanel.tsx`, `ResultList.tsx`, `EntryDetail.tsx`, `details/MonsterDetail.tsx`, `details/SpellDetail.tsx`, `details/ItemDetail.tsx`, `details/ClassDetail.tsx`, `details/TableDetail.tsx`, `details/DeckDetail.tsx`, `details/GenericDetail.tsx`
- Modify: `app/src/app/compendium/page.tsx`
- Delete: `app/src/components/CompendiumBrowser.tsx`

Comportamento: spec 9.5. `KindNav` mostra os 27 tipos agrupados por `KIND_GROUP`, sem consultar contagens; um tipo sem linhas legíveis mostra `No entries yet.` Filtro `Edition` com `All editions`, padrão `2024`, lembrado em `localStorage` (leitura em `try/catch`). `EntryDetail`: nome, `name_pt`, `EDITION_LABEL`, nome do pacote, `summary`, o detalhe do tipo e, para pacote SRD, `SRD_ATTRIBUTION` em texto pequeno; dados inválidos (`parseEntryData` nulo) mostram `This entry has invalid data.` e o JSON bruto só para admin. `ClassDetail` monta a tabela de 20 níveis de `progression` e `columns`. `GenericDetail` mostra `description_md` por `CompendiumMarkdown` e os campos de `data` conhecidos da categoria em lista rotulada (rótulo = chave com `_` virando espaço e primeira letra maiúscula). Links `[[...]]` abrem a entrada no próprio navegador (`kind:slug`) ou fazem busca pelo nome.

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar.** Run: `npm run typecheck && npm test && npm run build`. Expected: PASS.
- [ ] **Step 3: Commit** `git add app/src/components/compendium app/src/app/compendium/page.tsx && git rm app/src/components/CompendiumBrowser.tsx && git commit -m "Add faceted compendium explorer"`.

### Task F5: Painel do compêndio no mapa

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:** Create `app/src/components/compendium/CompendiumPanel.tsx`; modify `app/src/components/vtt/MapTable.tsx` (só a aba nova e as props) e o componente que renderiza mensagens do chat (localizar por `useCampaignChat` em `app/src/components/`) para transformar `[[kind:slug|Nome]]` em botão que abre o painel na entrada.

Comportamento: aba `Compendium` na coluna lateral; busca geral por `searchIndex` (20 resultados), detalhe compacto com `EntryDetail`; `Send to chat` manda `[[kind:slug|Nome]]` pelo envio de mensagem existente; para o mestre, em `monster`, `Add to encounter` abre o montador existente com o slug pré-selecionado (prop nova do montador; sem mudar a lógica dele).

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar.** Run: `npm run typecheck && npm test && npm run build`. Expected: PASS.
- [ ] **Step 3: Commit** `git add app/src/components && git commit -m "Add compendium side panel to the map"`.

### Task F6: Créditos

**Modelo:** Haiku. **Revisão do Opus:** não.

**Files:** Create `app/src/app/credits/page.tsx`; modify `app/src/components/compendium/CompendiumExplorer.tsx` (rodapé com link `Credits`).

Página `Credits`: título, `SRD_ATTRIBUTION` em parágrafo próprio, e a frase `This site is compatible with fifth edition (5E compatible).` Nenhuma outra menção à Wizards.

- [ ] **Step 1: Implementar.** **Step 2:** Run: `npm run typecheck && npm run build`. Expected: PASS. **Step 3: Commit** `git add app/src/app/credits app/src/components/compendium/CompendiumExplorer.tsx && git commit -m "Add SRD attribution credits page"`.

### Task F7: Verificação E2E e documentação da fase F

**Modelo:** Sonnet. **Revisão do Opus:** não.

| # | Ação | Esperado |
|---|---|---|
| 1 | Jogador busca `fire` em Spells | `Fire Bolt`, `Fireball` e outras com prefixo `fire` |
| 2 | Magias nível 3, classe Wizard | Só nível 3 de Wizard; contagem total certa na primeira página |
| 3 | Opções de classe, classe Warlock | Só invocações |
| 4 | Entrada com `name_pt` `Bola de Fogo`; buscar `bola` | Acha |
| 5 | Classe Fighter | Tabela de 20 níveis |
| 6 | Jogador de A e de B no mesmo mapa da campanha de cada um, pacote ligado a A | A vê a entrada no painel; B não (interface e rede) |
| 7 | `Send to chat` e clique no link no chat do outro jogador | Abre a entrada no painel dele |
| 8 | Mestre `Add to encounter` de um monstro | Montador abre com o monstro |
| 9 | Entrada SRD mostra a atribuição; `/credits` existe | Texto exato |

- [ ] **Step 1:** Rodar (padrão Playwright da C6) e registrar.
- [ ] **Step 2:** `ARCHITECTURE.md` (busca, view, painel) e `app/README.md`. Conferir em-dash.
- [ ] **Step 3: Commit** `git add ARCHITECTURE.md app/README.md && git commit -m "Document compendium search and side panel"`.

---

# Fase G: ligações em jogo (opcional, PR próprio, depois de E e F)

### Task G1: Token ligado a entrada e combatente de veículo e objeto

**Modelo:** Sonnet. **Revisão do Opus:** sim. Foco: a função nova segue o padrão de `add_encounter_monsters` (só o mestre da campanha do mapa, validação de cada item, limites), lê `compendium_entries` só de pacote visível na campanha, cria estatísticas de combate só para `vehicle` e `object`, não expõe PV ao jogador (mesma tabela `encounter_combatant_stats`), e o gatilho de pacote cobre `entry_slug`.

**Files:** Create `app/supabase/migrations/20261210150000_compendium_tokens_entries.sql`, `app/supabase/tests/compendium_tokens_entries.test.sql`.

**Interfaces:**
- `tokens.entry_category text` (`check` em `('trap','hazard','object','vehicle')` ou nulo) e `tokens.entry_slug text` (regra de slug ou nulo); `check ((entry_category is null) = (entry_slug is null))`; `check (entry_slug is null or monster_slug is null)`.
- A proteção de colunas do token (`tokens_guard_owner_columns`) já impede o jogador de mudar colunas além de posição; conferir no pgTAP.
- `public.add_encounter_entities(p_map_id uuid, p_items jsonb) returns void`, SECURITY DEFINER, mesmo formato de `p_items` de `add_encounter_monsters` com `category` e `slug` no lugar de `monster_slug`; `trap` e `hazard` criam token `custom` com `visible_to_players = false` e sem combatente; `object` e `vehicle` criam token `custom` com `size_cells` de `object_size`/`token_size` (`cells` limitado a 20), combatente e estatísticas (`hp` de `hit_points`, `ac` de `armor_class`) quando há encontro ativo. Erros: `invalid entities`, `unknown entry %`, `entry not available in this campaign`.
- `public.tokens_entry_pack_visible()` gatilho igual ao da B2 para `entry_slug`.
- [ ] **Step 1: pgTAP que falha:** mestre adiciona veículo e objeto (estatísticas certas), armadilha (token escondido, sem combatente); mestre de outra campanha com entrada de pacote alheio falha; jogador chamando a função falha; jogador não lê `encounter_combatant_stats` do veículo; jogador não muda `entry_slug` do próprio token.
- [ ] **Step 2: Falha, implementar, passar.** Run: `npx --no-install supabase migration up && npx --no-install supabase test db`. Expected: PASS.
- [ ] **Step 3: Commit** `git add app/supabase && git commit -m "Place traps, hazards, objects and vehicles on the map"`.

### Task G2: Botões do painel

**Modelo:** Sonnet. **Revisão do Opus:** não.

**Files:** Modify `app/src/lib/database.types.ts`, `app/src/components/compendium/CompendiumPanel.tsx`, `app/src/components/vtt/MapTable.tsx`; create `app/src/lib/compendium/rollHelpers.ts` / `.test.ts`.

`rollHelpers.ts` (puro): `trapRollExpression(trap, partyLevel?)` devolve a expressão de dano da faixa (`scaling` ou base), `tableResult(table, total)` devolve a linha do intervalo, `deckCardForRoll(deck, total, variantKey?)`. Botões: `Place on map` (usa o `placement` do montador e `add_encounter_entities`), `Trigger` em armadilha (rola pelo `roll_dice` existente e mostra a CD), `Roll` em tabela (rola `dice`, mostra a linha no chat), `Draw a card` em baralho (rola `1dN`, mostra a carta; mestre escolhe `Show to everyone` ou só ele, usando a rolagem secreta existente).

- [ ] **Step 1: Testes que falham** de `rollHelpers` (Falling Net nível 7 dá a CD 12 da faixa 5-10 do `scaling`; `tableResult` nos limites; carta pela variante).
- [ ] **Step 2: Implementar e verificar.** Run: `npm test && npm run typecheck && npm run build`. Expected: PASS.
- [ ] **Step 3: Commit** `git add app/src && git commit -m "Roll traps, tables and decks from the compendium panel"`.

### Task G3: Verificação da fase G

**Modelo:** Sonnet. **Revisão do Opus:** não.

Mestre põe um navio (pegada quadrada), uma porta e uma armadilha; abre combate; o navio entra com PV e CA; jogador vê o navio e a porta, não vê a armadilha, e não lê o PV do navio pela rede; `Trigger` e `Roll` aparecem no chat. Documentar em `ARCHITECTURE.md` e `app/README.md`. Commit `git add ARCHITECTURE.md app/README.md && git commit -m "Document compendium entities on the board"`.

---

## Ordem de execução e produção

1. A (PR) e B (PR, com as duas migrações aplicadas em produção pelo coordenador com autorização do dono, uma por vez, conferindo a seção 19 da spec).
2. C (PR). Depois do deploy, o admin importa em produção os monstros e magias que faltam, pelo painel novo.
3. D e E em paralelo (PRs de seed separados dos PRs de schema quando o volume pedir). Depois de cada deploy, o admin importa os arquivos novos em produção.
4. F (PR, migração pequena).
5. G (PR, migração), se o dono confirmar D13.

Fase H (unificar as três tabelas) não tem tarefas: a spec recomenda não fazer (D2).

## Fila: importar monstros e itens dos livros do dono (pacote privado)

Origem: pacote `compendio_34_livros_importacao_v2.zip` enviado pelo dono (1.434 monstros, 1.350 itens, mais talentos, espécies, antecedentes, condições, idiomas, perícias, ferramentas, maestrias; conteúdo 5etools de livros comerciais).

Regras (spec, D11 e seção de licenças):
- O conteúdo NÃO entra no repositório: nem em `seed-data`, nem em teste, nem em fixture, nem em `docs/`. O zip fica só no ambiente do dono.
- Entra só pelo painel `/admin/compendium` (importador com preview, fase C), num pacote `license = personal-copy`, `visibility = private` ou `campaigns` (nunca `public`, o banco recusa), com `slug_prefix` obrigatório (ex.: `xmm_`, `xdmg_`) para não colidir com o SRD.
- Sem arte. O campo `source` de cada registro vira a atribuição interna.

Pré-requisitos e ordem:
1. Fase B em produção (migrações de pacotes) com autorização do dono.
2. Fase C: importador escolhe o pacote de destino, valida com o schema estrito, mostra preview e avisa de duplicata por nome e slug.
3. Importar `monsters.json` e `items.json` (já validados, 0 erros nos schemas estritos segundo o README do zip) no pacote privado ligado à campanha do grupo; conferir por amostra (statblock, ações roláveis, item na ficha).
4. Depois: talentos, espécies, antecedentes etc., na fase D, quando os schemas dessas categorias existirem.
