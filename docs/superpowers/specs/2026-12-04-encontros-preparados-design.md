# Encontros preparados: desenho

Data: 2026-12-04. Estado: **só desenho, nenhum código e nenhuma migração**. Itens do roteiro consolidado: 2.5 (Encontros prontos) e 1.6 (Mestre). Objetivo do dono: uma sessão completa com os encontros preparados pelo mestre antes da sessão, e um clique para iniciar o encontro de Phandelver.

Idioma: documento em português, interface em inglês (os textos de tela abaixo estão em inglês e devem ser copiados como estão).

## 1. Situação atual e lacunas

O que existe hoje (lido no código):

- **Montar na hora.** `app/src/components/vtt/combat/EncounterBuilder.tsx` tem três etapas (`pick`, `placing`, `preview`). O mestre busca monstros do bestiário (`compendium_monsters`), escolhe quantidades (máx. 20 por monstro, 50 no total), escolhe HP médio ou rolado, e as posições saem de `placeTokens` (`lib/combat.ts`). Ao confirmar, chama a RPC `add_encounter_monsters(p_map_id, p_monsters)`, que cria token, combatente e `encounter_combatant_stats` por monstro, tudo numa transação. Não existe "salvar para depois": fechar o painel perde o trabalho.
- **Orçamento.** `lib/encounterBudget.ts` (tabela de XP por personagem do DMG 2024, `partyBudget`, `totalXp`, `difficultyOf`) e `EncounterBudgetPanel.tsx`. O painel pede nível e quantidade de personagens à mão (padrão nível 3), em vez de ler a mesa. O roteiro 1.6 ainda pede conferir a tabela contra o SRD 5.2.
- **Combate.** Migração `20261201120000_combat_encounters.sql`: `encounters` (um ativo por mapa), `encounter_combatants` (legível por quem vê o token), `encounter_combatant_stats` (HP e CA do monstro, só mestre). `open_encounter(map)` cria o encontro e **inscreve todos os tokens do mapa** (player, monster, npc). `20261201130000_combat_add_monsters.sql` adiciona `add_encounter_monsters`. A iniciativa é rolada no cliente (`encounterActions.rollInitiative`, via RPC `roll_dice`, monstro com visibilidade `gm`, PC `public`) e gravada por `combat_set_initiatives`.
- **Aventuras instaladas.** `install_adventure` (migração `20261221120000_adventures_install.sql`) cria, para cada cena, mapa e tokens reais (`tokens`, com `monster_slug`, posição e `visible_to_players` do pacote, padrão `false`), e para cada encontro do pacote uma linha em `adventure_encounters` (`map_id`, `key`, `name`, `difficulty`, `notes_md` até 5000, `token_keys[]`, `reinforcements` jsonb, `book_section`). `adventure_objects` mapeia chave do pacote para o id criado (`object_type = 'token'`, `source_key = '<cena>/<token>#<n>'`, `target_id`). RLS: política única "dm manages adventure encounters" (`is_campaign_dm`), `anon` revogado.

Lacunas:

1. **Nada é salvo antes da sessão.** Não há rascunho de encontro por campanha.
2. **`adventure_encounters` não tem consumidor.** Nenhum arquivo em `app/src` lê a tabela. O Phandelver instala encontros que a interface nunca mostra nem inicia.
3. **`open_encounter` inscreve todos os tokens do mapa.** Num mapa de aventura com vários encontros instalados, iniciar combate puxaria os monstros dos outros encontros também. Não há como iniciar só um subconjunto.
4. **Orçamento desligado da mesa.** Nível e número de personagens são digitados.
5. **Sem notas por encontro** (táticas, tesouro, gatilhos) fora do que vem do pacote de aventura.
6. **Reforços** (`reinforcements`) são gravados pelo instalador, mas nada os usa.

## 2. Desenho mínimo para uma sessão completa

Três ideias, pensadas para mexer o mínimo no que já funciona:

1. **Rascunho = linha numa tabela nova, sem criar tokens.** O rascunho guarda a lista de monstros e as posições em JSON. Tokens só nascem no "Start". Assim não existem tokens fantasma que a RLS de `tokens` ou a névoa possam vazar, e apagar um rascunho não deixa lixo.
2. **"Start" reaproveita `add_encounter_monsters` e `rollInitiative`.** Nenhuma função nova para encontros personalizados: o cliente monta o payload a partir do rascunho, chama a RPC que já existe, rola a iniciativa com a função que já existe e marca o rascunho como usado.
3. **Encontros de aventura não são copiados.** A lista "Prepared" mostra duas fontes: rascunhos próprios (`prepared_encounters`) e encontros de aventura (`adventure_encounters`, já instalados e já no mapa). Os tokens deles já existem, então "Start" só precisa inscrever o subconjunto certo (função nova pequena, seção 3.3).

### 2.1 Rascunho de encontro (custom)

Campos: nome, mapa, monstros do bestiário com quantidade, posição de cada token na grade, visibilidade inicial (visível ou escondido), notas do mestre (texto simples, até 5000), orçamento de XP e dificuldade calculados na tela (não gravados).

- Salvo por campanha, legível e gravável só pelo mestre.
- Reabrir, editar, duplicar, apagar. Ordem manual (campo `sort_order`) para a ordem da sessão.
- Pode ficar sem mapa enquanto se prepara; "Start" só habilita com mapa escolhido.
- Posições: o mestre clica no mapa (modo `placing` já existente) ou usa o posicionamento automático de `placeTokens`. No banco as posições são só limitadas a 0..999; manter a grade correta é trabalho do cliente (como já é hoje).
- HP: o rascunho guarda só o modo (`average` ou `rolled`). O HP é calculado no Start, para refletir o bestiário atual.

### 2.2 Orçamento e dificuldade

- Reusa `encounterBudget.ts` sem mudar a tabela. Muda só a entrada: `partyBudget` passa a receber os níveis dos personagens da campanha (fichas ligadas à campanha), com um campo "Party" editável que cai de volta para nível e quantidade manuais, como hoje.
- Mostrar: XP total, Low / Moderate / High da mesa, faixa atual (`DIFFICULTY_LABEL`).
- Para encontros de aventura, mostrar também o `difficulty` livre do pacote ao lado do cálculo.

### 2.3 "Start" de um rascunho

Passos do cliente, em ordem. Cada passo é uma chamada existente:

1. Validar: mapa escolhido, sem encontro ativo nesse mapa (se houver, mostrar "This map already has an active encounter. End it first." e parar).
2. Calcular HP de cada monstro (média ou rolado) e montar o payload de `add_encounter_monsters`.
3. Chamar `add_encounter_monsters(map, payload)`. Isso cria os tokens nas posições, abre o encontro (inscrevendo também PCs e NPCs já presentes no mapa, que é o desejado) e cria stats.
4. Rolar iniciativa de todos (`rollInitiative('all')`). Fica no cliente, mesma regra de hoje; nenhuma aleatoriedade nova no banco.
5. Gravar `last_started_at` e `started_encounter_id` no rascunho. Se falhar, o combate já está de pé: mostrar aviso e permitir "Mark as used" depois.
6. Abrir o rastreador de iniciativa.

Falha parcial no passo 3 não acontece (transação única). Falha entre 3 e 5 deixa combate sem iniciativa: o rastreador já oferece "Roll missing".

### 2.4 Encontros de aventura (Phandelver em um clique)

A lista "From adventures" lê `adventure_encounters` agrupada por `adventure_installs`. Cada linha: nome, dificuldade do pacote, mapa, quantidade de tokens, notas, e botão "Start".

"Start" de um encontro de aventura:

1. Resolve os tokens do encontro. `token_keys` guarda chaves de token do pacote; o id real vem de `adventure_objects` (`source_key` no formato `<cena>/<token>#<n>`, filtrado pela chave do token e por `tokens.map_id = adventure_encounters.map_id`). Tokens que o mestre apagou são ignorados e listados no aviso.
2. Função nova `start_adventure_encounter(p_adventure_encounter_id)` (SECURITY INVOKER, seção 3.3) cria o encontro no mapa e inscreve **só** esses tokens mais os tokens de personagem do mapa, com stats de HP e CA do bestiário, como `open_encounter` faz.
3. O cliente rola iniciativa.
4. Opcional: revelar tokens (`visible_to_players = true`). Ver pergunta Q3.

Reforços: botão "Add reinforcements" no rastreador, só quando o encontro veio de aventura. Lê `reinforcements` (`monster_slug`, `label`, `positions[]`, `visible_to_players`) e chama `add_encounter_monsters`, formato que o instalador já valida. Sem migração.

Opcional, depois: "Duplicate as prepared" copia um encontro de aventura para um rascunho próprio, para o mestre editar sem tocar nos dados instalados. Nada é gravado em `adventure_encounters`.

## 3. Modelo de dados e RLS

Preferência: o mais simples. Uma tabela nova, uma função nova, nenhuma coluna nova em tabelas existentes.

### 3.1 Tabela `prepared_encounters`

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid pk | `gen_random_uuid()` |
| `campaign_id` | uuid not null | FK `campaigns`, `on delete cascade` |
| `map_id` | uuid null | FK `maps`, `on delete set null` (mapa apagado deixa o rascunho sem mapa) |
| `name` | text not null | `char_length(btrim(name)) between 1 and 80` |
| `notes_md` | text not null default '' | máx. 5000, igual a `adventure_encounters.notes_md` |
| `entries` | jsonb not null default '[]' | array de até 50 itens, ver abaixo |
| `hp_mode` | text not null default 'average' | `average` ou `rolled` |
| `sort_order` | int not null default 0 | |
| `last_started_at` | timestamptz null | |
| `started_encounter_id` | uuid null | sem FK (o encontro pode ser apagado), só referência |
| `created_by`, `created_at`, `updated_at` | | `created_by = auth.uid()`, gatilho de `updated_at` como em `campaign_journal` |

`entries[i]` = `{ monster_slug, label, grid_col, grid_row, visible_to_players }`, um item **por token** (não por quantidade), no mesmo formato que `add_encounter_monsters` já valida (menos `hp_max` e `color`, preenchidos no Start). A quantidade da tela é só agrupamento por `monster_slug` no cliente. Validação por gatilho `BEFORE INSERT OR UPDATE` (SECURITY INVOKER): array, no máx. 50, tipos e limites 0..999, slug existe em `compendium_monsters`, `map_id` pertence à mesma campanha.

Por que JSON e não tabela filha: o rascunho é sempre lido e gravado inteiro, não é consultado por monstro, e a RPC de Start já recebe JSON.

Índice: `(campaign_id, sort_order)`.

### 3.2 RLS (tudo só mestre)

- `enable row level security`.
- Uma política `for all to authenticated using (public.is_campaign_dm(campaign_id)) with check (public.is_campaign_dm(campaign_id))`, igual a `dm manages adventure encounters`. Sem política de leitura para membros.
- `revoke all on public.prepared_encounters from anon, authenticated`, depois `grant select, insert, update, delete ... to authenticated` (mesmo padrão de `encounters`). Nada para `anon`.
- **Fora da publicação `supabase_realtime`.** Rascunho é só do mestre e lido ao abrir a tela; entrar no Realtime só criaria superfície de vazamento (o `DELETE` do Realtime não passa pela RLS e carregaria o `id`).
- Jogadores nunca veem rascunhos nem notas: sem política para eles, a tabela some. As notas **não** são copiadas para `encounters`, `tokens` ou `encounter_combatants` no Start (tabelas que jogadores leem). O Start copia só `label`, posição e visibilidade.
- Aviso de interface: `label` vira o nome do token que os jogadores veem se o token for visível. Mostrar "Token names are visible to players when the token is shown. Do not put spoilers in names." no editor.
- Sem `SECURITY DEFINER` novo. O gatilho de validação e a função de Start (3.3) são `SECURITY INVOKER`, como `add_encounter_monsters`; quem decide é a política acima.

### 3.3 Função `start_adventure_encounter(p_adventure_encounter_id uuid) returns uuid`

SECURITY INVOKER, `set search_path = public`, `execute` só para `authenticated`, `revoke ... from public, anon`. Passos: ler a linha de `adventure_encounters` (RLS: só o mestre a vê), conferir `is_campaign_dm`, recusar se já houver encontro ativo no `map_id`, inserir em `encounters`, inserir combatentes só para os tokens resolvidos por `adventure_objects` mais os tokens do mapa com `character_id` ou `kind = 'player'`, inserir `encounter_combatant_stats` com HP e CA do bestiário (mesma consulta de `open_encounter`). Devolve o id do encontro.

Alternativa sem migração (fallback): o cliente chama `open_encounter` e depois apaga os combatentes que não pertencem ao encontro. Funciona pela RLS do mestre, mas não é atômica e deixa estado estranho se cair no meio. Ver Q4.

### 3.4 O que não muda

`encounters`, `encounter_combatants`, `encounter_combatant_stats`, `add_encounter_monsters`, `open_encounter`, `adventure_encounters`, o instalador e `roll_dice` ficam como estão.

## 4. Interface e fluxo

Tudo na aba de combate do mestre, ao lado do `EncounterBuilder`. Textos em inglês.

**Entrada.** Na aba Combat, o botão atual "Build encounter" ganha um irmão: **"Prepared encounters"**. Só o mestre vê.

**Lista "Prepared encounters"** (painel, no estilo do `EncounterBuilder`):

- Seção "My encounters": cartões com nome, mapa, número de monstros, XP total e etiqueta de dificuldade (Low, Moderate, High, "Over High: deadly"). Ações: **Start**, Edit, Duplicate, Delete. Setas para reordenar.
- Seção "From adventures": agrupada por aventura ("Lost Mine of Phandelver"), cartões com nome, dificuldade do pacote, mapa e número de tokens. Ações: **Start**, "Duplicate as prepared", "Open Book section" (se houver `book_section`).
- Vazio: "No prepared encounters yet. Build one before the session and start it with one click."
- Botão **"New prepared encounter"**.

**Editor** (reaproveita as etapas `pick` e `placing` do `EncounterBuilder`):

1. Campo "Name" e seletor "Map".
2. Busca e filtro de CR (já existem), lista de monstros com quantidade (+/-), "HP: Average / Rolled".
3. "Place on map": clique no mapa para cada token, ou "Auto-place".
4. Painel "Budget": "Party: 4 characters, average level 3" (editável), XP total, faixas Low / Moderate / High e a etiqueta de dificuldade.
5. "GM notes" (texto, 5000 caracteres). Rótulo: "Only you can see these notes."
6. Botões **"Save"** (grava e volta à lista) e **"Save and start"**. Sem "Create now": o fluxo antigo continua em "Build encounter".
7. Salvar sem mapa é permitido; "Start" fica desabilitado com a dica "Choose a map to start."

**Start (rascunho ou aventura):**

1. Clique em **Start**. Caixa de confirmação: "Start this encounter? 6 monsters will be placed on Goblin Ambush and initiative will be rolled." Botões "Start" e "Cancel".
2. Se já houver combate ativo no mapa: "This map already has an active encounter. End it first." (nada é iniciado).
3. Progresso "Placing tokens...", "Rolling initiative (3 of 8)...", como o rastreador já mostra.
4. Abre o rastreador com a ordem pronta e a primeira rodada ainda não iniciada (o mestre aperta o botão de começar como hoje).
5. O cartão ganha "Last started: 2026-12-04 21:10" e a etiqueta "Used". Continua utilizável para repetir.

Erros usam o padrão atual de `builderSaveError` (mensagem curta, sem texto de banco). Acessível: foco no diálogo, teclado, rótulos.

## 5. Lista de PRs pequenos (em ordem)

Legenda de tamanho: P = até cerca de 150 linhas, M = 150 a 400, G = acima disso. "Permissão" = cria ou muda RLS, política, grant ou função: **exige autorização do dono e revisão do Opus antes de aplicar**. Migração em produção é aplicada à mão, depois da revisão.

| # | PR | Tam. | Migração | Permissão | Testes |
|---|---|---|---|---|---|
| 1 | Biblioteca pura `lib/preparedEncounters.ts`: tipos, validação do rascunho, `draftToPayload` (rascunho para `add_encounter_monsters`), agrupamento por monstro. Mais `partyBudget` alimentado pelos níveis das fichas e conferência da tabela de XP contra o SRD 5.2 (roteiro 1.6). | P | não | não | vitest: payload, limites, agrupamento, orçamento por fichas |
| 2 | Migração `prepared_encounters`: tabela, gatilho de validação, `updated_at`, índice, RLS só do mestre, `revoke`/`grant`, sem Realtime. Sem UI. Atualizar `database.types.ts`. | P | **sim** (tabela nova) | **sim** (RLS e grants) | pgTAP `prepared_encounters.test.sql`: mestre cria, lê, edita, apaga; jogador não lê nem escreve; anônimo nada; mestre de outra campanha nada; limites de `entries` e `notes_md`; mapa de outra campanha recusado; mapa apagado deixa `map_id` nulo; tabela fora da publicação Realtime |
| 3 | Hook `usePreparedEncounters` e lista "Prepared encounters" (criar vazio, duplicar, apagar, reordenar), com o botão na aba Combat. | M | não | não | vitest do hook com cliente simulado; teste de componente da lista e do estado vazio |
| 4 | Editor do rascunho: reaproveita o `EncounterBuilder` (extrair as etapas `pick`/`placing` em componentes), painel Budget, notas, "Save". Sem Start. | M | não | não | teste de componente: editar, salvar, orçamento muda com a quantidade, notas só no editor; sem regressão do fluxo "Build encounter" |
| 5 | **Start do rascunho**: confirmação, `add_encounter_monsters`, `rollInitiative('all')`, gravar `last_started_at`, abrir o rastreador; recusa com combate ativo. | M | não | não | vitest da orquestração (ordem das chamadas, falha no meio, mapa com combate ativo); o pgTAP existente de `add_encounter_monsters` cobre a RPC |
| 6 | Lista "From adventures" (leitura de `adventure_encounters` e `adventure_installs`), notas e "Open Book section". Sem Start. | P | não | não | vitest do agrupamento; componente com aventura vazia e com encontros |
| 7 | **Start de aventura**: migração `start_adventure_encounter` (SECURITY INVOKER) e botão "Start" nos cartões. | M | **sim** (função) | **sim** (função nova com `execute` para `authenticated`) | pgTAP: só o mestre inicia; token apagado é ignorado; entram só os tokens do encontro mais PCs; tokens de outros encontros do mesmo mapa ficam de fora; recusa com combate ativo; jogador e `anon` sem acesso; HP e CA corretos em stats. Teste do cliente: iniciativa rolada depois do Start. Se Q4 for "sem migração", este PR vira só cliente e perde a marca de permissão |
| 8 | "Add reinforcements" no rastreador (usa `add_encounter_monsters`) e "Duplicate as prepared". | P | não | não | vitest do conversor `reinforcements` para payload |
| 9 | Documentação: seção em `ARCHITECTURE.md`, roteiro 2.5 marcado, texto de ajuda na interface. | P | não | não | revisão de texto; conferir ausência de travessão longo |

Entrega mínima para "sessão completa": PRs 1 a 5 (rascunhos próprios) e depois 6 e 7 (Phandelver). O 8 é acabamento. Só os PRs 2 e 7 precisam da autorização do dono; os demais podem ser revisados antes, mas 3 a 5 só funcionam em produção depois que o 2 for aplicado.

Regressão a rodar em todos: `encounterBudget.test.ts`, a suíte de combate e `adventure_install.test.sql`.

## 6. Riscos e perguntas ao dono

### Riscos

- **Tokens revelam informação.** O nome do token (`label`) é lido por jogadores quando o token é visível. Mitigado por aviso e porque as notas nunca vão para tabelas que jogadores leem.
- **Monstro some do bestiário.** Se um pacote for desvinculado da campanha depois de salvar o rascunho, o slug passa a falhar no Start. O Start recusa com "Monster not available: <name>" e abre o editor no item.
- **`open_encounter` inscreve tudo do mapa.** No Start de rascunho isso inclui tokens soltos que o mestre deixou no mapa. Aceitável e documentado; a confirmação mostra a contagem real.
- **Combate ativo no mapa.** Há um encontro ativo por mapa. O Start recusa em vez de misturar.
- **Orçamento não é regra de jogo.** O XP é guia (DMG 2024); a etiqueta não bloqueia nada.
- **Falha entre o Start e a gravação de `last_started_at`.** Só afeta a etiqueta "Used"; o combate está correto.
- **Fichas sem nível preenchido** distorcem o orçamento: cair para o valor manual e avisar.

### Perguntas (a primeira opção de cada uma é a recomendada)

**Q1. Rascunho com ou sem tokens no mapa?**
- A) Sem tokens, tokens só nascem no Start (sem fantasmas, sem risco de vazamento, nada para limpar).
- B) Tokens escondidos já colocados no mapa. Dá para ver a posição antes, mas cria tokens que a RLS de tokens e a névoa precisam esconder, e apagar o rascunho deixa lixo.

**Q2. Quem rola a iniciativa no Start?**
- A) O app rola tudo de uma vez, PCs incluídos, como o botão "Roll all" de hoje (um clique).
- B) O app rola só os monstros e deixa os PCs vazios para os jogadores rolarem pelas fichas.
- C) Perguntar a cada Start, numa caixa com as duas opções.

**Q3. Tokens do encontro de aventura ficam escondidos ou aparecem no Start?**
- A) Continuam como o pacote definiu (padrão escondidos); o mestre revela pelas ferramentas atuais (não muda regra de visibilidade).
- B) O Start revela todos os do encontro (`visible_to_players = true`), uma escrita a mais em `tokens`.
- C) Caixa de seleção "Reveal tokens" na confirmação, desmarcada por padrão.

**Q4. Como iniciar só o subconjunto de um encontro de aventura?**
- A) Migração com `start_adventure_encounter` (SECURITY INVOKER), atômica e testada em pgTAP. Exige sua autorização e revisão do Opus.
- B) Sem migração: `open_encounter` e depois o cliente apaga os combatentes de fora. Mais rápido de entregar, mas não é atômico e dá estado confuso se cair no meio.

**Q5. De onde vem o nível da mesa no orçamento?**
- A) Dos personagens ligados à campanha (nível da ficha), com campo editável.
- B) Sempre digitado, como hoje, mais um botão "Use my characters".
- C) Um nível de grupo gravado na campanha (exigiria coluna nova e migração).

**Q6. Encontros de aventura podem ser editados?**
- A) Só leitura; para mudar, "Duplicate as prepared" (não mexe em dados instalados nem nas atualizações da aventura).
- B) Editáveis no lugar (as atualizações do instalador, que preservam o que o mestre alterou, ficam mais difíceis de raciocinar).

**Q7. Mapa apagado: o que acontece com o rascunho?**
- A) Fica sem mapa e o Start desabilita até escolher outro.
- B) O rascunho é apagado junto (`on delete cascade`): mais simples, mas perde as notas.

**Q8. Onde fica a lista na interface?**
- A) Painel "Prepared encounters" na aba Combat, ao lado de "Build encounter".
- B) Dentro do diário do mestre (junto de notas e tabelas roláveis), com o botão Start também na aba Combat.

## Decisões do dono (2026-12-04)

Respondidas uma por vez no chat. Valem no lugar da "primeira opção recomendada" quando diferem.

- **Q1, mudou:** os tokens do rascunho já ficam no mapa, sempre na camada do mestre, isto é, escondidos (`visible_to_players = false`). Para os jogadores verem, o mestre os move para a camada visível pelas ferramentas atuais. Não existe camada nova no banco: "camada do mestre" é o token escondido. Consequência a desenhar: o rascunho passa a criar tokens, então apagar o rascunho precisa apagar os tokens escondidos dele, e a RLS e a névoa já os escondem. O Start passa a ser "abrir o combate com esses tokens" e não mais "criar os tokens".
- **Q2, mudou:** os jogadores rolam a própria iniciativa. O mestre escolhe quais monstros rolar, em vez do "rolar tudo" de hoje, e pode rolar por um jogador que esteja faltando ou por conveniência. Exige seleção por monstro no rastreador.
- **Q3, decorrente da Q1:** tokens de encontro de aventura continuam escondidos como o pacote definiu, e o mestre os revela. Sem escrita extra no Start.
- **Q4:** função nova no banco, `start_adventure_encounter` (SECURITY INVOKER), atômica e testada em pgTAP. Migração ainda exige autorização do dono no momento de aplicar, e revisão do Opus.
- **Q5:** nível do grupo vem das fichas da campanha, com campo editável.
- **Q6:** encontros de aventura só leitura, com "Duplicate as prepared".
- **Q7:** se o mapa for apagado, o rascunho fica sem mapa e o Start é desabilitado até escolher outro. Com a Q1, os tokens escondidos do rascunho somem com o mapa, e a lista de monstros e as notas ficam no rascunho.
- **Q8:** painel "Prepared encounters" na aba Combat, ao lado de "Build encounter".
