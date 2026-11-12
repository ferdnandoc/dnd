# Dados e Chat - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar à campanha um log em tempo real onde qualquer membro envia mensagens, sussurros e rolagens de dados sorteadas no servidor.

**Architecture:** O cliente só interpreta texto (funções puras em `app/src/lib/`). O sorteio acontece na função `roll_dice` do Postgres, que é a única que grava linhas de rolagem em `chat_messages`. RLS decide quem lê cada linha, e o Supabase Realtime entrega as linhas novas pelo canal `campaign:{campaignId}`.

**Tech Stack:** Next.js 16 (App Router), React 18, TypeScript, Tailwind, Supabase (Postgres, RLS, Realtime), Vitest, pgTAP via Supabase CLI.

**Spec:** `docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md`, seção 6. Ler também as seções 2, 3 e 4.

## Global Constraints

- Todos os comandos rodam a partir de `app/`, salvo indicação contrária.
- Antes de escrever código Next.js, ler o guia relevante em `app/node_modules/next/dist/docs/` (exigência do `app/AGENTS.md`).
- Sem servidor Node nem WebSocket próprios. Tudo via Supabase.
- Textos da interface em inglês (a UI foi traduzida no commit `37164e6`). Documentação em português.
- Nunca usar em-dash em texto novo. Usar hífen.
- Limites de rolagem: no máximo 100 dados por termo, lados entre 2 e 1000, expressão de até 200 caracteres. Este plano acrescenta: no máximo 20 termos, constante entre 0 e 10000, mensagem de até 2000 caracteres.
- Fora do escopo: dados explosivos, rerrolagem, contagem de sucessos, parênteses, multiplicação, dados 3D.
- Nenhuma migração é aplicada ao projeto Supabase de produção (`xmmuneqqylatynfogids`) sem o dono do projeto autorizar na hora. Desenvolver e testar na stack local.
- Não instalar bibliotecas de teste de componente React. A UI é verificada à mão (Task 5).

## Desvios da spec, decididos aqui

1. **`roll_dice` não recebe o texto da expressão.** Recebe só os termos e monta o texto canônico no servidor. Motivo: se o cliente mandasse texto e termos separados, poderia exibir `1d20` tendo rolado `1d1+19`.
2. **A rolagem aparece assim que a chamada retorna**, sem esperar o Realtime. A linha que chega depois pelo canal é descartada por `id` duplicado.
3. **CI roda typecheck e testes unitários, sem lint.** O script `"lint": "next lint"` não tem ESLint instalado e o comando foi removido no Next 16. Confirmar rodando `npm run lint`. Se falhar, remover o script. Se funcionar, incluir no workflow.
4. **Testes de banco não rodam no CI.** Rodam na stack local antes de cada PR.

## Review Focus

1. Expressão com maiúsculas e espaços (`/r 2D20KH1 + 5`): deve rolar igual a `2d20kh1+5`. Teste na Task 1.
2. Manter mais dados do que os rolados (`2d20kh3`) ou manter zero (`2d20kh0`): recusar com mensagem clara. Teste na Task 1.
3. Comando desconhecido (`/foo bar`): mostrar erro, e não publicar o texto como mensagem. Teste na Task 2.
4. Nome de membro com espaço no sussurro (`/w Ana Clara oi`): achar "Ana Clara", e não "Ana". Teste na Task 2.
5. Cliente adulterado chamando `roll_dice` direto com 100000 dados ou lados 1: o servidor recusa. Teste na Task 3.

## File Structure

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `app/vitest.config.ts` | Criar | Configuração do Vitest com o alias `@/` |
| `app/src/lib/dice.ts` | Criar | Tipos de termo, `parseDiceExpression`, `formatTerms` |
| `app/src/lib/dice.test.ts` | Criar | Testes do parser de dados |
| `app/src/lib/chat.ts` | Criar | `parseChatInput`, `mergeMessages`, tipos do chat |
| `app/src/lib/chat.test.ts` | Criar | Testes do parser de chat |
| `app/supabase/config.toml` | Criar | Gerado por `supabase init`, para a stack local |
| `app/supabase/migrations/20261112120000_chat_messages.sql` | Criar | Tabela, RLS, `roll_dice`, Realtime |
| `app/supabase/tests/chat_messages.test.sql` | Criar | Testes pgTAP |
| `app/src/lib/database.types.ts` | Regenerar | Tipos após a migração |
| `app/src/lib/types.ts` | Modificar | Tipo `ChatMessage` |
| `app/src/lib/useCampaignChat.ts` | Criar | Histórico, canal Realtime, envio |
| `app/src/components/chat/RollResult.tsx` | Criar | Exibe uma rolagem |
| `app/src/components/chat/ChatPanel.tsx` | Criar | Gaveta lateral com log, campo e botões |
| `app/src/app/campaigns/[id]/page.tsx` | Modificar | Monta o `ChatPanel` |
| `app/src/app/campaigns/[id]/maps/[mapId]/page.tsx` | Modificar | Monta o `ChatPanel` |
| `.github/workflows/ci.yml` | Criar | Typecheck e testes unitários |
| `ARCHITECTURE.md`, `app/README.md` | Modificar | Documentar o desenho real |

---

### Task 1: Parser de expressões de dado, com Vitest e CI

**Files:**
- Create: `app/vitest.config.ts`, `app/src/lib/dice.ts`, `app/src/lib/dice.test.ts`, `.github/workflows/ci.yml`
- Modify: `app/package.json` (scripts `test`, `typecheck`; devDependency `vitest`)

**Interfaces:**
- Consumes: nada.
- Produces, exportado de `@/lib/dice`:

```ts
export const DICE_LIMITS = {
  maxExpressionLength: 200,
  maxTerms: 20,
  maxDicePerTerm: 100,
  minSides: 2,
  maxSides: 1000,
  maxConstant: 10000,
} as const;

export type DiceTerm = {
  type: 'dice';
  sign: 1 | -1;
  count: number;
  sides: number;
  keep: { mode: 'h' | 'l'; n: number } | null;
};
export type ConstTerm = { type: 'const'; sign: 1 | -1; value: number };
export type Term = DiceTerm | ConstTerm;

// O que o servidor devolve dentro de chat_messages.roll
export type RolledTerm =
  | (DiceTerm & { rolls: number[]; kept: boolean[]; subtotal: number })
  | (ConstTerm & { subtotal: number });
export type RollPayload = { expression: string; terms: RolledTerm[]; total: number };

export type DiceParseResult =
  | { ok: true; terms: Term[]; label: string }
  | { ok: false; error: string };

export function parseDiceExpression(input: string): DiceParseResult;
export function formatTerms(terms: Term[]): string;
```

`subtotal` já inclui o sinal. `kept[i]` diz se `rolls[i]` entrou na soma.

Mensagens de erro, texto exato:

| Condição | `error` |
|---|---|
| Vazio ou só espaços | `Type a roll, like 1d20+5.` |
| Mais de 200 caracteres | `Roll expression is too long (max 200 characters).` |
| Mais de 20 termos | `Too many terms (max 20).` |
| `count` 0 ou acima de 100 | `Each term can roll between 1 and 100 dice.` |
| Lados fora de 2 a 1000 | `Dice must have between 2 and 1000 sides.` |
| `keep.n` 0 ou maior que `count` | `Cannot keep more dice than are rolled.` |
| Constante acima de 10000 | `Constants must be 10000 or less.` |
| Qualquer outra coisa | `Invalid roll expression.` |

- [ ] **Step 1: Instalar o Vitest e criar a configuração**

Run: `npm install --save-dev vitest`

`vitest.config.ts`: ambiente `node`, `include: ['src/**/*.test.ts']`, alias `@` apontando para `./src`. Em `package.json`, adicionar `"test": "vitest run"` e `"typecheck": "tsc --noEmit"`.

- [ ] **Step 2: Escrever os testes que falham em `src/lib/dice.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { formatTerms, parseDiceExpression } from '@/lib/dice';

const d = (count: number, sides: number, sign: 1 | -1 = 1, keep: { mode: 'h' | 'l'; n: number } | null = null) =>
  ({ type: 'dice' as const, sign, count, sides, keep });
const c = (value: number, sign: 1 | -1 = 1) => ({ type: 'const' as const, sign, value });

describe('parseDiceExpression', () => {
  it.each([
    ['2d6', [d(2, 6)]],
    ['d20', [d(1, 20)]],
    ['1d20+5', [d(1, 20), c(5)]],
    ['1d20-1', [d(1, 20), c(1, -1)]],
    ['1d20+2d4+3', [d(1, 20), d(2, 4), c(3)]],
    ['2d20kh1', [d(2, 20, 1, { mode: 'h', n: 1 })]],
    ['4d6kh3', [d(4, 6, 1, { mode: 'h', n: 3 })]],
    ['2d20kl1', [d(2, 20, 1, { mode: 'l', n: 1 })]],
    ['1d4-10', [d(1, 4), c(10, -1)]],
    ['5', [c(5)]],
    ['-1d4+2', [d(1, 4, -1), c(2)]],
    ['100d1000', [d(100, 1000)]],
  ])('parses %s', (input, terms) => {
    expect(parseDiceExpression(input)).toEqual({ ok: true, terms, label: '' });
  });

  it('ignores case and whitespace', () => {
    expect(parseDiceExpression('  2D20KH1 + 5 ')).toEqual({
      ok: true, terms: [d(2, 20, 1, { mode: 'h', n: 1 }), c(5)], label: '',
    });
  });

  it('reads the label after #', () => {
    expect(parseDiceExpression('1d20+5 # Stealth check ')).toEqual({
      ok: true, terms: [d(1, 20), c(5)], label: 'Stealth check',
    });
  });

  it.each([
    ['', 'Type a roll, like 1d20+5.'],
    ['   ', 'Type a roll, like 1d20+5.'],
    ['# only label', 'Type a roll, like 1d20+5.'],
    ['1d20+'.repeat(50) + '1', 'Roll expression is too long (max 200 characters).'],
    [Array(21).fill('1').join('+'), 'Too many terms (max 20).'],
    ['0d6', 'Each term can roll between 1 and 100 dice.'],
    ['101d6', 'Each term can roll between 1 and 100 dice.'],
    ['1d1', 'Dice must have between 2 and 1000 sides.'],
    ['1d1001', 'Dice must have between 2 and 1000 sides.'],
    ['2d20kh3', 'Cannot keep more dice than are rolled.'],
    ['2d20kh0', 'Cannot keep more dice than are rolled.'],
    ['1d20+10001', 'Constants must be 10000 or less.'],
    ['1d20++5', 'Invalid roll expression.'],
    ['1d20+', 'Invalid roll expression.'],
    ['2d', 'Invalid roll expression.'],
    ['(1d6+1)*2', 'Invalid roll expression.'],
    ['1d6!', 'Invalid roll expression.'],
    ['hello', 'Invalid roll expression.'],
    ['1.5d6', 'Invalid roll expression.'],
  ])('rejects %j', (input, error) => {
    expect(parseDiceExpression(input)).toEqual({ ok: false, error });
  });
});

describe('formatTerms', () => {
  it.each([
    [[d(1, 20), c(5)], '1d20+5'],
    [[d(2, 20, 1, { mode: 'h', n: 1 }), c(1, -1)], '2d20kh1-1'],
    [[d(1, 4, -1), c(2)], '-1d4+2'],
    [[d(4, 6, 1, { mode: 'l', n: 3 })], '4d6kl3'],
  ])('formats %j', (terms, text) => {
    expect(formatTerms(terms)).toBe(text);
  });

  it('round-trips through the parser', () => {
    const parsed = parseDiceExpression('2D20KH1 + 1d4 - 3');
    expect(parsed.ok && formatTerms(parsed.terms)).toBe('2d20kh1+1d4-3');
  });
});
```

- [ ] **Step 3: Rodar e confirmar a falha**

Run: `npm test`
Expected: FAIL, não encontra `@/lib/dice`.

- [ ] **Step 4: Implementar `src/lib/dice.ts`**

Exportar exatamente o bloco de Interfaces acima. Abordagem: separar o rótulo no primeiro `#`, remover espaços, pôr em minúsculas, checar o tamanho sobre o texto antes do `#`, e consumir termos com uma regex ancorada do tipo `([+-]?)(?:(\d*)d(\d+)(?:k([hl])(\d+))?|(\d+))`. Sinal só é opcional no primeiro termo. A ordem das validações segue a ordem da tabela de erros.

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npm test && npm run typecheck`
Expected: todos os testes PASS, typecheck sem erros.

- [ ] **Step 6: Criar `.github/workflows/ci.yml`**

Disparo em `pull_request` e em `push` para `main`. Um job em `ubuntu-latest`, `defaults.run.working-directory: app`, Node 20 com cache npm apontando para `app/package-lock.json`. Passos: `npm ci`, `npm run typecheck`, `npm test`. Aplicar o desvio 3 sobre o lint.

- [ ] **Step 7: Commit**

```bash
git add app/package.json app/package-lock.json app/vitest.config.ts app/src/lib/dice.ts app/src/lib/dice.test.ts .github/workflows/ci.yml
git commit -m "Add dice expression parser with Vitest and CI"
```

---

### Task 2: Parser da entrada do chat

**Files:**
- Create: `app/src/lib/chat.ts`, `app/src/lib/chat.test.ts`

**Interfaces:**
- Consumes: `Term`, `parseDiceExpression` de `@/lib/dice`.
- Produces, exportado de `@/lib/chat`:

```ts
export const MAX_MESSAGE_LENGTH = 2000;

export type ChatMember = { user_id: string; display_name: string; role: 'dm' | 'player' };

export type ChatCommand =
  | { kind: 'message'; body: string }
  | { kind: 'roll'; terms: Term[]; label: string; visibility: 'public' | 'gm' }
  | { kind: 'whisper'; recipientUserId: string; body: string }
  | { kind: 'error'; error: string };

export function parseChatInput(input: string, members: ChatMember[], selfUserId: string): ChatCommand;

// Junta listas sem repetir id, em ordem crescente de created_at (desempate por id).
export function mergeMessages<T extends { id: string; created_at: string }>(existing: T[], incoming: T[]): T[];
```

Regras:
- `/r` e `/roll` rolam em público. `/gr` rola com `visibility: 'gm'`. Erros do parser de dados passam adiante sem alteração.
- `/w <nome> <texto>`: comparar sem diferenciar maiúsculas. Vence o `display_name` mais longo que seja prefixo do resto seguido de espaço. Se nenhum nome completo casar, aceitar a primeira palavra quando ela for o primeiro nome de exatamente um membro. Se o membro encontrado for o próprio usuário, devolver o erro de sussurro para si mesmo.
- Comandos não diferenciam maiúsculas (`/R 1d20`).
- Texto que não começa com `/` é mensagem, com espaços das pontas removidos.

| Condição | `error` |
|---|---|
| Vazio ou só espaços | `Type a message or a roll.` |
| Mensagem ou sussurro acima de 2000 caracteres | `Message is too long (max 2000 characters).` |
| Começa com `/` e não é comando conhecido | `Unknown command. Try /r, /gr or /w.` |
| `/w` sem membro correspondente | `No member matches that name.` |
| `/w` cujo membro encontrado é o próprio usuário | `You cannot whisper to yourself.` |
| `/w <nome>` sem texto | `Whisper needs a message.` |

- [ ] **Step 1: Escrever os testes que falham em `src/lib/chat.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { mergeMessages, parseChatInput, type ChatMember } from '@/lib/chat';

const members: ChatMember[] = [
  { user_id: 'dm', display_name: 'Fernando', role: 'dm' },
  { user_id: 'ana', display_name: 'Ana', role: 'player' },
  { user_id: 'anaclara', display_name: 'Ana Clara', role: 'player' },
  { user_id: 'bruno', display_name: 'Bruno Lima', role: 'player' },
];
const parse = (input: string, self = 'bruno') => parseChatInput(input, members, self);
const d20 = { type: 'dice', sign: 1, count: 1, sides: 20, keep: null };

describe('parseChatInput', () => {
  it('treats plain text as a message', () => {
    expect(parse('  hello there  ')).toEqual({ kind: 'message', body: 'hello there' });
  });

  it.each(['/r 1d20', '/roll 1d20', '/R 1d20', '/ROLL 1d20'])('rolls publicly with %s', (input) => {
    expect(parse(input)).toEqual({ kind: 'roll', terms: [d20], label: '', visibility: 'public' });
  });

  it('rolls secretly with /gr and keeps the label', () => {
    expect(parse('/gr 1d20 # Perception')).toEqual({
      kind: 'roll', terms: [d20], label: 'Perception', visibility: 'gm',
    });
  });

  it('passes dice errors through', () => {
    expect(parse('/r 2d20kh3')).toEqual({ kind: 'error', error: 'Cannot keep more dice than are rolled.' });
    expect(parse('/r')).toEqual({ kind: 'error', error: 'Type a roll, like 1d20+5.' });
  });

  it('whispers to the longest matching name', () => {
    expect(parse('/w Ana Clara oi')).toEqual({ kind: 'whisper', recipientUserId: 'anaclara', body: 'oi' });
    expect(parse('/w ana oi')).toEqual({ kind: 'whisper', recipientUserId: 'ana', body: 'oi' });
    expect(parse('/w ana clara, tudo bem?')).toEqual({ kind: 'whisper', recipientUserId: 'ana', body: 'clara, tudo bem?' });
  });

  it('whispers by unique first name', () => {
    expect(parse('/w fernando psst', 'ana')).toEqual({ kind: 'whisper', recipientUserId: 'dm', body: 'psst' });
    expect(parse('/w bruno psst', 'ana')).toEqual({ kind: 'whisper', recipientUserId: 'bruno', body: 'psst' });
  });

  it.each([
    ['', 'Type a message or a roll.'],
    ['   ', 'Type a message or a roll.'],
    ['x'.repeat(2001), 'Message is too long (max 2000 characters).'],
    ['/w ana ' + 'x'.repeat(2001), 'Message is too long (max 2000 characters).'],
    ['/foo bar', 'Unknown command. Try /r, /gr or /w.'],
    ['/', 'Unknown command. Try /r, /gr or /w.'],
    ['/w zed hi', 'No member matches that name.'],
    ['/w', 'No member matches that name.'],
    ['/w bruno hi', 'You cannot whisper to yourself.'],
    ['/w Ana Clara', 'Whisper needs a message.'],
  ])('rejects %j', (input, error) => {
    expect(parse(input)).toEqual({ kind: 'error', error });
  });

  it('accepts a message of exactly 2000 characters', () => {
    expect(parse('x'.repeat(2000))).toEqual({ kind: 'message', body: 'x'.repeat(2000) });
  });
});

describe('mergeMessages', () => {
  const m = (id: string, created_at: string) => ({ id, created_at });

  it('drops duplicates by id and sorts by time', () => {
    const merged = mergeMessages(
      [m('b', '2026-01-01T00:00:02Z'), m('a', '2026-01-01T00:00:01Z')],
      [m('b', '2026-01-01T00:00:02Z'), m('c', '2026-01-01T00:00:03Z')],
    );
    expect(merged.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('breaks timestamp ties by id', () => {
    const t = '2026-01-01T00:00:00Z';
    expect(mergeMessages([m('z', t)], [m('y', t)]).map((x) => x.id)).toEqual(['y', 'z']);
  });
});
```

Nota sobre o terceiro caso de sussurro: "Ana Clara" exige espaço depois do nome, e ali vem vírgula, então cai em "Ana".

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npm test -- chat`
Expected: FAIL, não encontra `@/lib/chat`.

- [ ] **Step 3: Implementar `src/lib/chat.ts`** conforme o bloco de Interfaces e as regras acima.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/src/lib/chat.ts app/src/lib/chat.test.ts
git commit -m "Add chat input parser and message merge helper"
```

---

### Task 3: Tabela `chat_messages`, RLS e função `roll_dice`

**Files:**
- Create: `app/supabase/config.toml` (via `npx supabase init`), `app/supabase/migrations/20261112120000_chat_messages.sql`, `app/supabase/tests/chat_messages.test.sql`
- Modify: `app/src/lib/database.types.ts` (regenerado), `app/src/lib/types.ts`

**Interfaces:**
- Consumes: `public.is_campaign_member(uuid)` e `public.is_campaign_dm(uuid)`, já existentes. `RollPayload` de `@/lib/dice`.
- Produces:

```sql
create table public.chat_messages (
  id                uuid primary key default gen_random_uuid(),
  campaign_id       uuid not null references public.campaigns(id) on delete cascade,
  author_user_id    uuid not null references public.profiles(id),
  kind              text not null check (kind in ('message', 'roll')),
  body              text not null default '' check (char_length(body) <= 2000),
  roll              jsonb,
  visibility        text not null default 'public' check (visibility in ('public', 'gm', 'whisper')),
  recipient_user_id uuid references public.profiles(id),
  created_at        timestamptz not null default now(),
  check ((kind = 'roll') = (roll is not null)),
  check ((visibility = 'whisper') = (recipient_user_id is not null)),
  check (kind = 'message' or visibility <> 'whisper')
);
create index chat_messages_campaign_created_idx on public.chat_messages (campaign_id, created_at desc);

-- p_terms no formato Term[] de @/lib/dice. Devolve a linha inserida.
create function public.roll_dice(
  p_campaign_id uuid,
  p_terms       jsonb,
  p_label       text default '',
  p_visibility  text default 'public'
) returns public.chat_messages
```

Em `src/lib/types.ts`:

```ts
export type ChatMessage = Refine<
  Tables['chat_messages']['Row'],
  { kind: 'message' | 'roll'; visibility: 'public' | 'gm' | 'whisper'; roll: RollPayload | null }
>;
```

Políticas (todas `to authenticated`):

| Operação | Regra |
|---|---|
| `select` | `is_campaign_member(campaign_id)` e uma de: `visibility = 'public'`; `visibility = 'gm'` e (`author_user_id = auth.uid()` ou `is_campaign_dm(campaign_id)`); `visibility = 'whisper'` e `auth.uid()` é autor ou destinatário |
| `insert` | `kind = 'message'`, `author_user_id = auth.uid()`, `is_campaign_member(campaign_id)`, `visibility in ('public', 'whisper')`, `char_length(btrim(body)) > 0`, e se houver destinatário ele é membro da mesma campanha e diferente do autor |
| `delete` | `is_campaign_dm(campaign_id)` |
| `update` | nenhuma política (ninguém edita) |

`roll_dice`: `language plpgsql`, `security definer`, `set search_path = public, extensions`. Depois de criar: `revoke all ... from public, anon` e `grant execute ... to authenticated`, seguindo o padrão de `20260916144153_harden_security_definer_functions.sql`. Comportamento:

1. Se `not is_campaign_member(p_campaign_id)`: `raise exception 'not a campaign member'`.
2. Validar `p_visibility in ('public', 'gm')`, `p_terms` como array de 1 a 20 itens, e cada termo contra os limites das Global Constraints (inclusive `sign` em 1 ou -1 e `keep.n` entre 1 e `count`). Qualquer violação: `raise exception 'invalid roll'`.
3. Sortear cada dado com `gen_random_bytes(4)` convertido para inteiro sem sinal, `mod sides`, mais 1.
4. Em termo com `keep`, marcar os `n` maiores (`h`) ou menores (`l`) como `kept`. Em empate, mantém o de menor índice.
5. `subtotal = sign * soma dos mantidos`. `total = soma dos subtotais`.
6. Montar `expression` no mesmo formato de `formatTerms` (ex: `2d20kh1+5`).
7. Inserir com `author_user_id = auth.uid()`, `kind = 'roll'`, `body = left(btrim(coalesce(p_label, '')), 2000)`, e devolver a linha.

Fim da migração: `alter publication supabase_realtime add table public.chat_messages;`

- [ ] **Step 1: Subir a stack local**

Run: `npx supabase init` (aceitar os padrões; não sobrescrever `migrations/`), depois `npx supabase start`.
Expected: stack no ar com as 13 migrações existentes aplicadas. Se alguma migração antiga falhar localmente, parar e relatar ao dono do projeto em vez de editar migração já aplicada em produção.

- [ ] **Step 2: Escrever os testes pgTAP que falham em `supabase/tests/chat_messages.test.sql`**

Estrutura: `begin; select plan(N); ... select * from finish(); rollback;`. Preparação: inserir três usuários em `auth.users` (o gatilho cria os `profiles`), uma campanha com `dm` como mestre, e `p1` e `p2` como jogadores; um quarto usuário `outsider` fora da campanha. Trocar de usuário com `set local role authenticated;` e `select set_config('request.jwt.claims', json_build_object('sub', <uuid>, 'role', 'authenticated')::text, true);`.

Casos, um `ok`/`is`/`throws_ok`/`is_empty` por linha:

| # | Como | Ação | Esperado |
|---|---|---|---|
| 1 | p1 | `roll_dice(camp, '[{"type":"dice","sign":1,"count":3,"sides":6,"keep":null},{"type":"const","sign":1,"value":2}]')` | `kind = 'roll'`, `author_user_id = p1`, `visibility = 'public'` |
| 2 | p1 | mesma linha | `roll->>'expression' = '3d6+2'` |
| 3 | p1 | mesma linha | 3 valores em `rolls`, todos entre 1 e 6 |
| 4 | p1 | mesma linha | `total` igual à soma dos `rolls` mais 2 |
| 5 | p1 | `4d6kh3` | exatamente 3 `kept` verdadeiros, e o descartado é menor ou igual a todos os mantidos |
| 6 | p1 | `2d20kl1` com `sign` -1 | `total` negativo e igual ao menor dado com sinal trocado |
| 7 | p1 | `1d2` rolado 200 vezes | saem os valores 1 e 2, e nenhum outro |
| 8 | p1 | rótulo `'  Stealth  '` | `body = 'Stealth'` |
| 9 | outsider | `roll_dice` | `throws_ok`, mensagem `not a campaign member` |
| 10 | p1 | `count` 100000 | `throws_ok`, `invalid roll` |
| 11 | p1 | `sides` 1 | `throws_ok`, `invalid roll` |
| 12 | p1 | `keep.n` 3 com `count` 2 | `throws_ok`, `invalid roll` |
| 13 | p1 | array vazio, e array com 21 termos | `throws_ok`, `invalid roll` (dois testes) |
| 14 | p1 | `p_visibility = 'whisper'` | `throws_ok`, `invalid roll` |
| 15 | p1 | `insert` direto com `kind = 'roll'` e um `roll` forjado | `throws_ok` com SQLSTATE `42501` |
| 16 | p1 | `insert` de mensagem com `author_user_id = p2` | `throws_ok`, `42501` |
| 17 | p1 | `insert` de mensagem com corpo só de espaços | `throws_ok`, `42501` |
| 18 | outsider | `insert` de mensagem na campanha | `throws_ok`, `42501` |
| 19 | outsider | `select` na campanha | `is_empty` |
| 20 | p1 | rola com `'gm'`; depois p2 faz `select` dessa linha | `is_empty` para p2 |
| 21 | dm e p1 | `select` da mesma linha | cada um vê 1 linha (dois testes) |
| 22 | p1 | sussurra para p2; `select` como p2, como p1 e como dm | p2 e p1 veem, dm `is_empty` (três testes) |
| 23 | p1 | sussurro para `outsider`, e para si mesmo | `throws_ok`, `42501` (dois testes) |
| 24 | p1 | `update` do `body` de uma mensagem própria | zero linhas afetadas, corpo inalterado |
| 25 | p1 | `delete` na campanha | zero linhas apagadas |
| 26 | dm | `delete` na campanha | nenhuma linha resta |

- [ ] **Step 3: Rodar e confirmar a falha**

Run: `npx supabase test db`
Expected: FAIL, relação `chat_messages` não existe.

- [ ] **Step 4: Escrever a migração `20261112120000_chat_messages.sql`** conforme Interfaces, políticas e comportamento acima.

- [ ] **Step 5: Aplicar localmente e rodar os testes**

Run: `npx supabase db reset && npx supabase test db`
Expected: todos os testes PASS.

- [ ] **Step 6: Regenerar os tipos e acrescentar `ChatMessage`**

Run: `npx supabase gen types typescript --local > src/lib/database.types.ts`
Depois acrescentar o tipo `ChatMessage` em `src/lib/types.ts`. Conferir no diff que as tabelas antigas não mudaram.

Run: `npm run typecheck && npm test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add app/supabase/config.toml app/supabase/migrations/20261112120000_chat_messages.sql app/supabase/tests/chat_messages.test.sql app/src/lib/database.types.ts app/src/lib/types.ts
git commit -m "Add chat_messages table, RLS and server-side roll_dice"
```

---

### Task 4: Hook `useCampaignChat`

**Files:**
- Create: `app/src/lib/useCampaignChat.ts`

**Interfaces:**
- Consumes: `createClient` de `@/lib/supabase/client`; `ChatMessage` de `@/lib/types`; `ChatCommand`, `mergeMessages` de `@/lib/chat`; RPC `roll_dice`.
- Produces:

```ts
export const CHAT_PAGE_SIZE = 50;

export type ChatStatus = 'connecting' | 'live' | 'reconnecting';

export function useCampaignChat(campaignId: string, userId: string): {
  messages: ChatMessage[];          // ordem crescente de tempo
  status: ChatStatus;
  hasMore: boolean;                 // existe página mais antiga
  loadOlder: () => Promise<void>;
  send: (command: Exclude<ChatCommand, { kind: 'error' }>) => Promise<{ error: string | null }>;
  clear: () => Promise<{ error: string | null }>;  // só funciona para o DM (RLS)
};
```

Comportamento:
- Ao montar: buscar as 50 mais recentes (`order created_at desc`, `limit 50`) e guardar via `mergeMessages`. `hasMore` é verdadeiro quando vieram exatamente 50.
- `loadOlder`: buscar 50 com `created_at` menor que o da mensagem mais antiga em memória.
- Canal `campaign:${campaignId}` com `postgres_changes` em `chat_messages`: `INSERT` filtrado por `campaign_id=eq.${campaignId}` entra via `mergeMessages`; `DELETE` sem filtro remove de memória a mensagem com `payload.old.id`, se existir. O evento de DELETE traz só a chave primária, por isso não dá para filtrar por campanha.
- `status`: `connecting` até o primeiro `SUBSCRIBED`, `live` depois, `reconnecting` em qualquer outro estado após ter estado `live`. Ao voltar para `SUBSCRIBED`, refazer a busca das 50 mais recentes e mesclar.
- `send`: `message` e `whisper` fazem `insert` (com `.select().single()`); `roll` chama `rpc('roll_dice', { p_campaign_id, p_terms, p_label, p_visibility })`. Em sucesso, a linha devolvida entra via `mergeMessages`. Em falha, devolve `{ error: 'Could not send. Try again.' }`.
- `clear`: `delete` com `eq('campaign_id', campaignId)`. Em sucesso, esvazia a lista local.
- Ao desmontar: `supabase.removeChannel(channel)`, como em `Board.tsx:98`.

- [ ] **Step 1: Implementar o hook** conforme acima. Sem teste unitário: a lógica testável (`mergeMessages`) já está coberta na Task 2, e o resto é verificado na Task 5.

- [ ] **Step 2: Verificar tipos**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add app/src/lib/useCampaignChat.ts
git commit -m "Add useCampaignChat hook with realtime sync"
```

---

### Task 5: Interface do chat e verificação com dois navegadores

**Files:**
- Create: `app/src/components/chat/RollResult.tsx`, `app/src/components/chat/ChatPanel.tsx`
- Modify: `app/src/app/campaigns/[id]/page.tsx`, `app/src/app/campaigns/[id]/maps/[mapId]/page.tsx`

**Interfaces:**
- Consumes: `useCampaignChat`, `CHAT_PAGE_SIZE`; `parseChatInput`, `ChatMember`; `ChatMessage`; `RollPayload`.
- Produces:

```tsx
export function RollResult({ roll }: { roll: RollPayload }): JSX.Element;

export function ChatPanel(props: {
  campaignId: string;
  userId: string;
  isDm: boolean;
  members: ChatMember[];   // todos os membros, inclusive o DM
}): JSX.Element;
```

`RollResult`:
- Total em destaque, expressão ao lado em texto menor.
- Por termo de dado, os valores entre colchetes: `[17, 4]`. Valor com `kept` falso aparece riscado e esmaecido.
- Em dado de 20 lados mantido: 20 em verde, 1 em vermelho.

`ChatPanel`:
- Gaveta fixa à direita (`fixed right-0 top-0 h-screen w-80`), com botão para abrir e fechar. O estado aberto/fechado fica em `localStorage` na chave `chat-open`, com `try/catch`, começando aberto.
- Cabeçalho: título `Table log`, indicador `● Live`, `Connecting...` ou `Reconnecting...` conforme `status`, no mesmo estilo do indicador de `Board.tsx`. Para o DM, botão `Clear log` que pede `window.confirm('Clear the whole log for everyone?')` antes de chamar `clear`.
- Lista rolável. Rola até o fim quando chega mensagem nova e o usuário já estava no fim. No topo, botão `Load older` quando `hasMore`.
- Cada item mostra o nome do autor (de `members`, ou `Former member` se não estiver na lista), a hora, e o corpo ou o `RollResult`. O rótulo da rolagem (`body`) aparece acima do resultado.
- Marcas de visibilidade: `gm` leva a etiqueta `Secret roll`; `whisper` leva `Whisper to <nome>` para o autor e `Whisper from <nome>` para o destinatário.
- Linha de botões `d4 d6 d8 d10 d12 d20 d100`. Cada um envia na hora uma rolagem pública de 1 dado.
- Campo de texto com placeholder `Message, /r 1d20+5, /gr 1d20, /w name text`. Enter envia. Passa o texto por `parseChatInput`. Se vier `error`, mostra abaixo do campo e mantém o texto. Se `send` devolver erro, idem. Em sucesso, limpa o campo e o erro.

Páginas: nas duas, buscar todos os membros com `select('user_id, role, profiles(display_name)')` em `campaign_members` filtrando por `campaign_id`, mapear para `ChatMember[]` com o mesmo tratamento de `profiles` em array já usado para `playerOptions`, e renderizar `<ChatPanel>` no fim do `<main>`. Dar ao `<main>` margem direita suficiente (`lg:mr-80`) para a gaveta não cobrir o tabuleiro em telas largas.

- [ ] **Step 1: Ler o guia de Client Components** em `node_modules/next/dist/docs/` antes de criar os componentes com `'use client'`.

- [ ] **Step 2: Implementar `RollResult.tsx` e `ChatPanel.tsx`** conforme acima.

- [ ] **Step 3: Montar o painel nas duas páginas.**

- [ ] **Step 4: Verificar tipos, testes e build**

Run: `npm run typecheck && npm test && npm run build`
Expected: tudo passa. O build precisa das variáveis de `.env.local`; usar as da stack local impressas por `npx supabase status`.

- [ ] **Step 5: Verificação manual com dois navegadores na stack local**

O login Google não funciona na stack local. Criar dois usuários de teste pelo Studio local (`http://127.0.0.1:54323`, Authentication) e entrar com eles por um caminho de desenvolvimento que não vá para o commit, ou pedir ao dono do projeto para verificar em produção depois da migração aplicada. Roteiro, com DM em um navegador e jogador em outro:

| # | Ação | Esperado |
|---|---|---|
| 1 | Jogador envia `hello` | Aparece nos dois em menos de 1 segundo |
| 2 | Jogador envia `/r 2d20kh1+5 # Attack` | Os dois veem rótulo, total, dois dados e o menor riscado |
| 3 | Jogador envia `/gr 1d20` | Jogador e DM veem com `Secret roll` |
| 4 | Terceiro usuário membro, ou conferir pela API como outro jogador | Não vê a rolagem do passo 3 |
| 5 | Jogador clica `d20` | Rolagem pública nos dois |
| 6 | Jogador envia `/r 2d20kh3` | Erro abaixo do campo, texto mantido, nada no log |
| 7 | Jogador envia `/foo` | Erro `Unknown command. Try /r, /gr or /w.` |
| 8 | DM clica `Clear log` e confirma | Log vazio nos dois |
| 9 | Enviar mais de 50 mensagens e recarregar | Carrega 50, `Load older` traz as demais |
| 10 | Desligar a rede do jogador por 10 segundos e religar | `Reconnecting...`, depois `● Live`, e as mensagens perdidas aparecem |
| 11 | Abrir a página do mapa | O painel aparece e não cobre o tabuleiro em tela larga |

Registrar no PR quais passos foram executados e quais ficaram pendentes.

- [ ] **Step 6: Commit**

```bash
git add app/src/components/chat "app/src/app/campaigns/[id]/page.tsx" "app/src/app/campaigns/[id]/maps/[mapId]/page.tsx"
git commit -m "Add table log panel with dice rolls, secret rolls and whispers"
```

---

### Task 6: Documentação e aplicação em produção

**Files:**
- Modify: `ARCHITECTURE.md`, `app/README.md`, `README.md`

**Interfaces:**
- Consumes: tudo das tarefas anteriores.
- Produces: nada para outras tarefas.

- [ ] **Step 1: Reescrever `ARCHITECTURE.md`** para o desenho real. Seções: visão geral (Next.js + Supabase, sem backend próprio), os quatro primeiros princípios da seção 4 da spec, modelo de dados atual com a lista de tabelas, tempo real (canais `board:{mapId}` e `campaign:{campaignId}`), fluxo de uma rolagem (seção 6.5 da spec, com o desvio 2), ingestão (parser, scraper e importação JSON, deixando claro que `db/schema.sql` é referência histórica não aplicada), e link para a spec do roteiro. Remover o diagrama com API Node e Roll Engine separado.

- [ ] **Step 2: Atualizar `app/README.md`**: acrescentar `chat_messages` à lista de tabelas, uma seção "Table log" com os comandos `/r`, `/gr`, `/w` e a gramática da seção 6.2 da spec, e as instruções de teste (`npm test`, `npx supabase start`, `npx supabase test db`). Tirar das limitações conhecidas o que deixou de valer. No `README.md` da raiz, ajustar a frase sobre `db/schema.sql`.

- [ ] **Step 3: Conferir que não há em-dash em texto novo**

Run (na raiz do repositório): `git diff main --unified=0 | grep '^+' | grep -n '—'`
Expected: nenhuma linha.

- [ ] **Step 4: Commit e PR**

```bash
git add ARCHITECTURE.md README.md app/README.md
git commit -m "Document the real architecture and the table log"
```

Abrir o PR e esperar o CI ficar verde.

- [ ] **Step 5: Aplicar a migração em produção**

Só com autorização explícita do dono do projeto nesta etapa. Aplicar `20261112120000_chat_messages.sql` ao projeto `xmmuneqqylatynfogids`, rodar o linter de segurança do Supabase e confirmar que não surgiram avisos novos além dos dois já aceitos e descritos no `app/README.md`. Depois repetir os passos 1, 2, 3 e 8 do roteiro da Task 5 em produção.
