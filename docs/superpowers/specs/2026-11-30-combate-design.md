# Combate (subprojeto 5.3) - design

Data: 2026-11-30
Estado: aguardando revisão
Antecedentes: o roteiro `docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md` (seções 4, 5.3 e 5.8), a ficha inteligente 2A e 2B (`docs/superpowers/specs/2026-11-13-smart-sheet-design.md`, `docs/superpowers/specs/2026-11-13-smart-sheet-2b-design.md`) e os modelos do compêndio em `docs/compendium-templates/` (`README.md`, `monster.json`).

## 1. Por quê e para quem

O grupo joga em uma mesa só. A meta do projeto é jogar uma sessão inteira sem abrir Roll20 nem D&D Beyond. Hoje o tabuleiro tem mapa, névoa por célula, tokens com tamanho de D&D, dados no servidor e a ficha calculada. O combate ainda acontece fora do app: o mestre anota iniciativa e PV dos monstros em papel, lê o statblock em outra aba e digita `/r 1d20+4` à mão.

O subprojeto 5.3 leva o combate para dentro do tabuleiro: o mestre monta o encontro com monstros do compêndio, rola a iniciativa de todos com um clique, avança os turnos, aplica dano e condições, e rola ataques do monstro clicando no statblock. Os jogadores veem a ordem de iniciativa, de quem é a vez, a saúde dos monstros por faixa e o próprio personagem por completo.

Sucesso: uma luta de quatro personagens contra seis monstros do SRD é jogada do começo ao fim sem papel e sem digitar uma expressão de dado, e nenhum jogador consegue ler o PV exato de um monstro, nem pela interface nem pela API.

## 2. Objetivos, não objetivos e antiobjetivos

Objetivos
- Encontro por mapa, com no máximo um ativo por mapa, e combatentes ligados aos tokens.
- Tokens ganham `monster_slug` (referência ao compêndio) e `character_id` (personagem do jogador, preparando a visão por token do 5.7).
- Tracker de iniciativa: rolar para todos pelo `roll_dice`, ordenar com desempate, ajustar à mão, avançar e voltar turno, contador de rodada, destaque do token da vez.
- PV, PV temporário, CA e condições do SRD 5.2 (com Exaustão de 1 a 6) por combatente.
- Mestre vê tudo. Jogadores veem monstros por faixa de saúde (ileso, ferido, muito ferido, caído) e o próprio personagem por completo. O PV exato do monstro não chega ao jogador por nenhum caminho: tabela, API REST ou tempo real.
- Dano e cura rápidos, com resistência, imunidade e vulnerabilidade do statblock e ajuste manual.
- Montador de encontro: escolher monstros do compêndio, quantidade, PV pela média ou rolado, e soltar no mapa já com token do tamanho certo.
- Statblock do monstro com ações clicáveis que rolam ataque e dano pelo motor de dados existente.
- Tempo real no mesmo canal do tabuleiro.

Não objetivos (ficam para depois)
- Efeitos automáticos de condições em rolagens (vantagem, desvantagem, falha automática). As condições são marcadores com a regra no `title`.
- Concentração, duração de efeitos, contagem de turnos de condições, recarga (`Recharge 5-6`) e usos por dia das ações.
- Testes de morte automáticos e morte instantânea por dano massivo. O PV do personagem para em 0, como a ficha já faz.
- Crítico automático (dobrar dados). O mestre rola o dano duas vezes.
- Ações lendárias e de covil com contador.
- Escolher alvo e aplicar o resultado de um ataque direto no alvo. O mestre lê o total e aplica o dano.
- Modelos de encontro salvos (`encounter-template.json` continua proposta).
- Jogadores rolarem a própria iniciativa pelo tracker (decisão D2).
- XP e dificuldade do encontro.
- Statblock para jogadores (o compêndio é legível por todos, mas a interface não o mostra a eles no combate).
- Monstros homebrew sem `slug` no compêndio. Token de monstro sem `monster_slug` entra no combate com PV digitado.

Antiobjetivos (seria um fracasso mesmo que funcionasse)
- PV de monstro escondido só pela interface. Se um `select` pela API ou um evento de tempo real entregar o número, o objetivo falhou.
- Dano aplicado por dois cliques simultâneos (mestre e jogador no PV do personagem) em que um se perde.
- Um parser de ações que role um número errado em silêncio. O botão sempre mostra a expressão que será rolada.
- Duplicar no combatente o statblock do monstro. Só o que muda em jogo (PV, CA atual, condições, iniciativa) é copiado, como diz o princípio 4 do roteiro.

## 3. Estado atual conferido no código

| O quê | Onde | Observação para o combate |
|---|---|---|
| `tokens` | `20260916144119_vtt_maps_tokens.sql` e seguintes | Colunas `kind`, `label`, `grid_col`, `grid_row`, `size_cells` (numérico, Tiny 0,5), `creature_size` com gatilho de tamanho, `locked`, `owner_user_id`, `visible_to_players`. Sem `monster_slug` nem `character_id`. |
| Leitura de tokens | `20260916164500_tokens_gm_only_layer.sql` | Mestre, dono do token, ou membro se `visible_to_players`. A névoa não entra na regra: um token visível sob a névoa chega ao jogador com a posição (vazamento citado no roteiro 5.8). |
| Escrita de tokens | `dm manages tokens` (tudo), `owner can move their unlocked token` (update) e `owner can delete their unlocked token` | A política de update do dono não restringe colunas: hoje o dono de um token destravado pode mudar `label`, `kind`, `visible_to_players`, `creature_size` pela API. Com `character_id` e `monster_slug` isso passa a importar (seção 4.6). |
| `maps` | idem | `fog_enabled`, `fog_revealed_cells` (`[[col,row],...]`), grade calibrada. |
| `characters` | várias migrações | `hit_points_current`, `hit_points_max`, `hit_points_temp`, `initiative_bonus`, atributos. Só dono e mestre leem. |
| `roll_dice` | `20261112120000_chat_messages.sql` | SECURITY DEFINER, sorteia no servidor, visibilidade `public` ou `gm`, até 20 termos, devolve a linha com `roll.total`. |
| `compendium_monsters` | `20260916190000_compendium_monsters_spells_items.sql` | `size`, `armor_class`, `hit_points`, `hit_dice` (`"19d12 + 133"`), atributos, listas de resistência e imunidade (no seed com inicial maiúscula, `"Fire"`), `actions` etc. como `[{name, desc}]`. Leitura por qualquer autenticado. |
| `Board.tsx` | 678 linhas | Dono do estado de mapa e tokens, chama `useBoardSync`, filtra tokens sob névoa só no cliente. |
| `TokenView.tsx` | 136 linhas | Círculo, borda por trava e camada do mestre, botões de controle. |
| `useBoardSync.ts` | 74 linhas | Canal `board:${mapId}` (tópico sem sufixo aleatório, diferente da regra dos outros hooks), tokens por `map_id`, `DELETE` sem filtro, `maps` por `id`. Não recarrega ao reconectar. |
| `dice.ts`, `sheetRolls.ts`, `useSheetRoller.ts` | `app/src/lib/` | Parser de expressão, `d20Terms`, `damageTerms`, `rollLabel`, `modeFromClick`; o hook rola com rótulo `<nome>: <o quê>` e tem a opção secreta. |
| `sheet.ts` | `app/src/lib/` | `computeSheet(...).initiative`, `applyDamage` (temporário primeiro) e `applyHealing`, reaproveitáveis. |
| `compendiumLookup.ts` | `app/src/lib/` | Buscas de magia e item; não tem monstro. |
| `TokenCreateForm.tsx` | `app/src/components/` | Já tem um seletor de monstro (preenche nome e tamanho) mas não grava o `slug`. |
| Seed de monstros | `app/supabase/seed-data/monsters.json` | 331 monstros. Ações no formato do SRD 5.2: 423 com `Melee Attack Roll: +4`, 13 com `+N to hit` (todas linhas de Spellcasting), 184 com `Dexterity Saving Throw: DC 21`, 532 com `5 (1d6 + 2) Slashing damage`. Nenhuma ação tem os campos estruturados do `monster.json`. |

## 4. Dados

### 4.1. Alternativas para esconder o PV do monstro

O jogador precisa ler a linha do combatente (ordem, de quem é a vez, condições, faixa de saúde). RLS do Postgres filtra linhas, não colunas: se a linha é visível, todas as colunas dela são legíveis por `select hp from encounter_combatants` na API REST, e o tempo real entrega a linha inteira no evento. Então RLS por linha não basta.

1. **Tabela separada só do mestre para os números** (escolhida). `encounter_combatants` guarda o que todos podem ver e uma coluna `health_band` mantida pelo banco; `encounter_combatant_stats` guarda PV, PV máximo, PV temporário e CA, com RLS só do mestre. O tempo real funciona nas duas tabelas e cada evento chega só a quem pode ler a linha. Custo: duas tabelas e um gatilho que mantém a faixa.
2. Privilégio por coluna (`grant select (col, ...)`). Mestre e jogador usam o mesmo papel `authenticated`, então o privilégio não distingue os dois. Descartada.
3. View ou função SECURITY DEFINER que devolve a faixa. Funciona para leitura pela API, mas o tempo real não assina views nem funções, e a tabela por baixo ainda precisaria esconder a coluna, o que volta ao problema. O linter do Supabase também acusa view com privilégios do dono. Descartada.

O PV do personagem do jogador não é copiado: a fonte continua sendo `characters` (`hit_points_current`, `hit_points_max`, `hit_points_temp`), que só dono e mestre leem. A faixa do personagem para os outros jogadores vem da mesma coluna `health_band`, mantida por gatilho em `characters`.

### 4.2. Tabelas novas

Migração A (`20261201120000_combat_encounters.sql`).

`encounters`

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid | chave primária |
| `campaign_id` | uuid | FK `campaigns`, apaga em cascata; preenchida pelo gatilho a partir do mapa, imutável |
| `map_id` | uuid | FK `maps`, apaga em cascata, imutável |
| `status` | text | `active` ou `ended` |
| `round` | int | 0 a 9999; 0 = preparação (iniciativa ainda não começou) |
| `current_combatant_id` | uuid | FK `encounter_combatants`, `on delete set null`, nulo na preparação |
| `created_by` | uuid | FK `profiles` |
| `created_at`, `ended_at` | timestamptz | `ended_at` nulo enquanto ativo |

Índice único parcial `(map_id) where status = 'active'`: um encontro ativo por mapa. Encontros encerrados ficam como histórico.

`encounter_combatants` (visível aos membros, conforme 4.4)

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid | chave primária |
| `encounter_id` | uuid | FK `encounters`, cascata, imutável |
| `campaign_id`, `map_id` | uuid | copiadas do encontro pelo gatilho, imutáveis (RLS e filtro do tempo real) |
| `token_id` | uuid | FK `tokens`, cascata (apagar o token tira o combatente); `unique (encounter_id, token_id)` |
| `monster_slug` | text | copiado do token se nulo; nulo para personagens |
| `character_id` | uuid | FK `characters`, `on delete set null`; copiado do token se nulo; nulo para monstros |
| `initiative` | int | -50 a 100, nulo antes de rolar |
| `initiative_bonus` | int | -20 a 30, usado no desempate |
| `turn_order` | int | 0 a 999, posição no turno (menor age primeiro) |
| `conditions` | text[] | subconjunto das 14 chaves da seção 5.4 |
| `exhaustion` | int | 0 a 6 |
| `health_band` | text | `unhurt`, `wounded`, `badly_wounded`, `down` ou nulo (sem PV conhecido); escrita só pelos gatilhos |
| `created_at` | timestamptz | |

Restrição: `monster_slug` e `character_id` não podem estar os dois preenchidos.

`encounter_combatant_stats` (só o mestre)

| Coluna | Tipo | Observação |
|---|---|---|
| `combatant_id` | uuid | chave primária, FK `encounter_combatants`, cascata |
| `campaign_id`, `map_id` | uuid | copiadas do combatente pelo gatilho |
| `hp` | int | 0 a `hp_max` |
| `hp_max` | int | 1 a 10000 |
| `hp_temp` | int | 0 a 10000 |
| `ac` | int | 0 a 50, nulo se desconhecida |

Só existe para quem não é personagem do jogador. Personagem usa a ficha.

Em `tokens`:
- `monster_slug text` nulo, de 1 a 120 caracteres. Sem FK, como `spell_slug` (o compêndio é reimportado por `slug`).
- `character_id uuid` nulo, FK `characters` com `on delete set null`. O gatilho da seção 4.6 exige que a ficha seja da mesma campanha.

### 4.3. Faixa de saúde

Função pura no banco `public.combat_health_band(p_hp int, p_hp_max int) returns text`, IMMUTABLE, espelhada em `combat.ts` com os mesmos casos de teste:
- `hp_max` nulo ou menor que 1: nulo.
- `hp` menor ou igual a 0: `down`.
- `hp` maior ou igual a `hp_max`: `unhurt`.
- `hp * 2` maior que `hp_max`: `wounded`.
- senão: `badly_wounded`.

PV temporário não conta na faixa. Textos na interface: `Unhurt`, `Wounded`, `Badly wounded`, `Down`. A quarta faixa (`down`) não estava no roteiro; ver D1.

Quem mantém `health_band`:
- Gatilho `after insert or update of hp, hp_max` em `encounter_combatant_stats` (SECURITY INVOKER: quem escreve stats é o mestre, que pode atualizar o combatente).
- Gatilho `before insert` em `encounter_combatants` com `character_id`: calcula pela ficha. SECURITY DEFINER, porque lê `characters`.
- Gatilho `after update of hit_points_current, hit_points_max` em `characters`: atualiza `health_band` dos combatentes desse personagem em encontros ativos. SECURITY DEFINER, porque quem muda o PV pode ser o jogador, que não tem permissão de escrever no combatente.
- Ninguém mais escreve a coluna: um gatilho `before update` em `encounter_combatants` restaura `health_band` ao valor antigo quando a mudança não vem de um dos gatilhos acima (eles rodam com `pg_trigger_depth() > 1` no momento do `update`), e o gatilho `before insert` zera `health_band` de quem não é personagem (a linha de stats, inserida depois, preenche). Como só o mestre escreve na tabela, isso é defesa contra erro de código, não contra o jogador.

### 4.4. Acesso

`encounters`: membros leem (`is_campaign_member(campaign_id)`); o mestre faz tudo (`is_campaign_dm(campaign_id)`).

`encounter_combatants`: o mestre faz tudo. O membro lê a linha se puder ler o token: `is_campaign_member(campaign_id) and exists (select 1 from public.tokens t where t.id = token_id)`. A subconsulta roda com a RLS de `tokens` de quem consulta, então combatente de token escondido do jogador também some do tracker dele, e se a correção da névoa (seção 9) entrar, combatente sob a névoa some junto, sem regra nova.

`encounter_combatant_stats`: só o mestre, para tudo. Jogador não lê nem pelo tempo real.

Privilégios: `revoke all ... from anon, authenticated` e `grant select, insert, update, delete ... to authenticated` nas três (a RLS decide). As três entram em `supabase_realtime`.

`encounters.current_combatant_id` pode apontar para um combatente que o jogador não vê (monstro escondido). A interface mostra `Hidden combatant's turn`. Isso revela que algo age, não o quê; ver D6.

### 4.5. Funções

Todas plpgsql, `set search_path = public`, `revoke all ... from public, anon; grant execute ... to authenticated`. SECURITY INVOKER, salvo onde dito, para que a RLS das tabelas continue valendo. Revisão do Opus em todas.

- `open_encounter(p_map_id uuid) returns uuid`: devolve o encontro ativo do mapa ou cria um com `round = 0`, já com um combatente para cada token do mapa com `kind` em (`player`, `monster`, `npc`) ou com `monster_slug` ou `character_id` preenchido. Combatente com `monster_slug` conhecido ganha linha de stats com `hp = hp_max = hit_points` e `ac = armor_class` do compêndio; com `monster_slug` desconhecido ou sem `slug`, fica sem stats (PV desconhecido). Levanta `not the campaign dm` para quem não é mestre. Corrida entre duas chamadas: a segunda pega o encontro criado pela primeira (trata `unique_violation`).
- `combat_set_initiatives(p_encounter_id uuid, p_entries jsonb) returns void`: grava em lote `[{id, initiative, initiative_bonus, turn_order}]` (até 200 entradas, cada `id` do mesmo encontro), numa transação, para o tempo real entregar o tracker já ordenado.
- `combat_apply_damage(p_combatant_id uuid, p_amount int) returns jsonb`: `p_amount` de 0 a 100000, já ajustado por resistência no cliente. Gasta o PV temporário primeiro e para o PV em 0, em uma só instrução `update` (sem ler e regravar), para que dano simultâneo não se perca. Monstro: atualiza `encounter_combatant_stats`. Personagem: atualiza `characters`. Devolve `{hp, hp_max, hp_temp}`. Sem linha atualizada (RLS ou combatente sem PV): `not allowed or no hit points`.
- `combat_apply_healing(p_combatant_id uuid, p_amount int) returns jsonb`: soma até `hp_max`, não mexe no temporário. Mesmas regras.
- `combat_set_temp_hp(p_combatant_id uuid, p_value int) returns jsonb`: grava o valor exato (0 a 10000). As regras do 5.5e não somam PV temporário; o mestre decide qual valor fica.

Como são SECURITY INVOKER, o jogador que chama as três últimas sobre o próprio personagem consegue (é o mesmo que a ficha já permite), e sobre um monstro não consegue nada.

Migração B (`20261201130000_combat_add_monsters.sql`):
- `add_encounter_monsters(p_map_id uuid, p_monsters jsonb) returns setof uuid`: chama `open_encounter`, e para cada elemento `{monster_slug, label, grid_col, grid_row, hp_max, visible_to_players, color}` (1 a 50 elementos) insere o token (com `creature_size` do compêndio, de onde o gatilho de tamanho tira `size_cells`), o combatente e a linha de stats (`hp = hp_max`, `ac` do compêndio). Tudo numa transação. Devolve os ids dos combatentes. Levanta `unknown monster <slug>` se o `slug` não existir.

### 4.6. Proteção dos tokens

Gatilho `before update` em `tokens`, SECURITY INVOKER: quando `current_user = 'authenticated'` e quem chama não é mestre da campanha, a linha nova só pode diferir da antiga em `grid_col` e `grid_row` (comparação de `to_jsonb(new)` e `to_jsonb(old)` sem essas chaves e sem `updated_at`). Senão, `only the dm can change this token field`. Fecha o furo de hoje (dono muda `visible_to_players`, `label`, tamanho) e impede o jogador de apontar o próprio token para outro `character_id` ou `monster_slug`. A condição `current_user = 'authenticated'` deixa migrações e testes como `postgres` passarem.

Gatilho `before insert or update of character_id` em `tokens`, SECURITY DEFINER (lê `characters`, que o mestre já pode ler, mas o gatilho precisa funcionar também para o dono do token em casos futuros): exige que a ficha seja da mesma `campaign_id` do token, senão `character must belong to the token campaign`.

Ambos com revisão do Opus.

## 5. Regras

Todas em funções puras com teste unitário: `app/src/lib/combat.ts` (combate) e `app/src/lib/monsterActions.ts` (parser de ações, fase C).

### 5.1. Iniciativa

Bônus:
- Personagem: `computeSheet(ficha).initiative.total` (Destreza mais `initiative_bonus`). O mestre lê a ficha; a RLS já permite.
- Monstro: modificador de Destreza do statblock (`abilityModifier(dex_score)`). Se `data.initiative_bonus` existir e for inteiro, ele vence (para homebrew e para monstros do SRD 5.2 cuja iniciativa inclui proficiência; o seed atual não traz o campo).
- Sem ficha nem statblock: 0.

Rolar:
- `Roll initiative` rola para todos os combatentes sem iniciativa; `Reroll all` rola para todos. Cada rolagem é uma chamada a `roll_dice` com `d20Terms(bonus, 'normal')`, uma de cada vez, rótulo `<rótulo do token>: Initiative`, visibilidade `gm` para monstro e NPC e `public` para personagem (D3). O total da linha devolvida é a iniciativa.
- Depois de todas as rolagens, `sortInitiative` calcula `turn_order` e uma chamada a `combat_set_initiatives` grava tudo.
- Falha em uma rolagem não para as outras; o combatente fica sem iniciativa e aparece `Could not roll initiative for <rótulo>.`

Ordenar (`sortInitiative`), do primeiro ao último:
1. Iniciativa maior; sem iniciativa vai para o fim.
2. Bônus maior.
3. Personagem antes de não personagem.
4. Rótulo em ordem alfabética, depois `id`, para ser determinístico.

O 5.5e manda o mestre decidir empates entre monstros e os jogadores entre si. Por isso o mestre pode mudar a ordem à mão (`Move up`, `Move down`), o que só regrava `turn_order`. Editar a iniciativa à mão também é possível e reordena.

### 5.2. Turnos

`nextTurn(order, currentId, round, skip)` e `previousTurn(...)`, com `order` como a lista de ids em `turn_order`:
- `round` 0 (preparação) e `Begin combat`: rodada 1, vez do primeiro não pulado.
- Avançar: próximo não pulado depois do atual; ao passar do último, rodada + 1 e volta ao começo.
- Voltar: anterior não pulado; ao passar do primeiro, rodada - 1 e vai ao último; nunca abaixo da rodada 1 (na rodada 1 e no primeiro, não muda).
- `currentId` ausente da lista (combatente removido): avançar vai ao primeiro não pulado sem mudar a rodada.
- `skip`: combatentes que não são personagem com `health_band = 'down'` (D4). Personagem caído nunca é pulado (testes de morte).
- Todos pulados: não muda nada.

O mestre grava o resultado com um `update` em `encounters` (`round`, `current_combatant_id`).

### 5.3. Dano, cura e defesas

`adjustDamage(amount, damageType, defenses, override)`:
- `defenses` = listas de resistência, imunidade e vulnerabilidade do statblock. Comparação sem diferenciar maiúsculas; uma entrada casa se for igual ao tipo ou se tiver o tipo como palavra (`"Bludgeoning, Piercing, and Slashing from Nonmagical Attacks"` casa com `slashing`; o qualificador "não mágico" não é avaliado, o mestre usa o ajuste manual).
- Imunidade: 0. Resistência: metade arredondada para baixo. Vulnerabilidade: dobro. Resistência e vulnerabilidade juntas: resistência primeiro, depois vulnerabilidade (ordem do 5.5e).
- `override` (`normal`, `resist`, `vulnerable`, `immune`) troca o cálculo automático; sem tipo, só o `override` vale.
- Devolve o valor e o que foi aplicado, para a interface mostrar `7 fire -> 3 (resisted)`.

Personagem não tem listas de defesa na ficha: o mestre usa o `override`.

Aplicar: o valor ajustado vai para `combat_apply_damage`. `applyDamage` e `applyHealing` de `sheet.ts` são usados para a prévia e nos testes que espelham a função do banco.

### 5.4. Condições do SRD 5.2

Quinze condições: Blinded, Charmed, Deafened, Exhaustion, Frightened, Grappled, Incapacitated, Invisible, Paralyzed, Petrified, Poisoned, Prone, Restrained, Stunned, Unconscious. As 14 sem nível ficam em `conditions` pelas chaves em minúsculas (`blinded` ... `unconscious`). Exaustão fica em `exhaustion`, de 0 a 6: no 5.5e cada nível dá -2 em testes de d20 e -5 pés de deslocamento, e o nível 6 mata. A constante `CONDITIONS` em `combat.ts` tem chave, nome e um resumo de uma linha em inglês (para o `title`), com o resumo escrito com palavras próprias, não copiado.

Sem efeito automático. Paralyzed, Petrified, Stunned e Unconscious incluem Incapacitated pela regra; a interface mostra `(includes Incapacitated)` sem marcar a outra.

Condições ficam no combatente, então valem durante o encontro. Quem vê: todos que veem o combatente (D5).

### 5.5. PV do monstro ao entrar

- Média: `hit_points` do compêndio.
- Rolado: `rollHitPoints(hit_dice, rng)` lê `hit_dice` com `parseDiceExpression` (aceita `"19d12 + 133"`), rola no cliente com `crypto.getRandomValues` e devolve no mínimo 1. Sem `hit_dice` válido, usa a média. Não passa por `roll_dice` nem posta no log: PV de monstro não é rolagem disputada e o mestre já é a autoridade (D7).

### 5.6. Posicionamento no montador

`placeTokens({ origin, count, sizeCells, gridCols, gridRows, occupied })` devolve `count` células para o canto superior esquerdo de cada token, em anéis ao redor da célula clicada (a própria célula primeiro, depois o anel de distância 1 em ordem de linha e coluna, e assim por diante), pulando células em que o quadrado `ceil(sizeCells)` sairia do mapa ou cobriria uma célula ocupada por outro token (inclusive os já colocados nesta chamada). Sem espaço suficiente dentro de 10 anéis, devolve o que achou e a interface mostra `Not enough free space near that cell.` sem criar nada.

`nextMonsterLabels(baseName, count, existingLabels)`: `Goblin Warrior 1`, `Goblin Warrior 2`..., continuando do maior número já usado no mapa para o mesmo nome.

### 5.7. Ações do monstro (fase C)

`parseMonsterAction(action)` devolve:

```ts
type DamagePart = { dice: string; type: string; conditional: boolean };
type ParsedAction =
  | { kind: 'attack'; toHit: number; damage: DamagePart[]; source: 'fields' | 'text' }
  | { kind: 'save'; ability: AbilityKey; dc: number; damage: DamagePart[]; halfOnSuccess: boolean; source: 'fields' | 'text' }
  | { kind: 'other' };
```

Ordem de leitura:
1. Campos estruturados do modelo `monster.json` (`kind`, `attack_bonus`, `damage[{dice,type}]`, `save_ability`, `save_dc`, `on_success`), quando presentes e válidos.
2. Texto `desc`, nesta ordem de padrões (sem diferenciar maiúsculas):
   - Ataque do SRD 5.2: `(Melee|Ranged|Melee or Ranged) Attack Roll: <+N>`.
   - Ataque no formato antigo: `<+N> to hit`, exceto quando seguido de `with spell attacks` (linhas de Spellcasting, que viram `other`).
   - Resistência do SRD 5.2: `<Atributo> Saving Throw: DC <N>`; formato antigo: `DC <N> <Atributo> saving throw`.
   - Dano: cada `<média> (<NdM [+/- K]>) <Tipo> damage`, em ordem; sem a média entre parênteses, `<NdM [+/- K]> <Tipo> damage`; dano fixo sem dados (`1 Slashing damage`) não vira parte rolável; o statblock mostra só o texto.
   - Uma parte de dano é `conditional` quando o trecho depois dela, até o próximo ponto, contém ` if ` (exemplo: `plus 2 (1d4) Slashing damage if the attack roll had Advantage`).
   - `halfOnSuccess` quando o texto tem `Success: Half damage` ou `half as much damage`.
3. Nada casou: `other` (só texto).

O dado é normalizado sem espaços (`1d10+8`) e validado com `damageTerms`; parte inválida é descartada. O tipo vai em minúsculas.

Botões no statblock: `Attack +4` rola `d20Terms(toHit, modo)` (vantagem e desvantagem por Shift e Alt, como na ficha), rótulo `<rótulo do token>: <ação> attack`. Uma parte de dano vira `Damage 1d6+2 slashing`, rótulo `<rótulo>: <ação> damage (slashing)`; parte condicional aparece com o prefixo `+` e o texto `(conditional)`. Resistência mostra `DC 12 Dex save` e os botões de dano. Rolagens do monstro saem com visibilidade `gm` por padrão (D3), com a opção `Roll in the open` do `RollToolbar`.

## 6. Interface

Textos da interface em inglês, como o resto do app.

Página do mapa, mestre, com combate ativo:

```
[Board .....................................]   Combat - Round 2            [End combat]
                                                > 18  Aria (PC)      HP 31/38 +5   AC 16
                                                  15  Goblin W. 1    HP 4/10       AC 15  [Prone]
                                                  12  Goblin W. 2    HP 10/10      AC 15
                                                   9  Owlbear        HP 59/59      AC 13
                                                [Previous] [Next turn]   [Roll initiative] [Add selected token]
                                                Selected: Goblin W. 1
                                                  Damage [ 7 ] type [fire v] [Normal|Resist|Vuln|Immune] [Apply]
                                                  Heal [ ] [Apply]   Temp HP [ ] [Set]
                                                  Conditions: [Blinded] [Charmed] ... Exhaustion [-] 0 [+]
                                                  [Statblock]  [Remove from combat]
```

Jogador:

```
Combat - Round 2
> Aria (you)      HP 31/38 +5
  Goblin W. 1     Badly wounded   [Prone]
  Goblin W. 2     Unhurt
  Hidden combatant's turn (quando for o caso)
```

- Sem encontro: o mestre vê `Start combat` (chama `open_encounter`) e `Build encounter`. Jogador não vê nada.
- Preparação (`round` 0): o mestre vê a lista, `Roll initiative`, edição de iniciativa e `Begin combat`. O jogador vê `Combat is being prepared.` (só interface; os dados já são os que ele pode ler).
- Linha clicável: seleciona o combatente e o token no tabuleiro; clicar no token também seleciona a linha.
- Token da vez: anel âmbar no `TokenView`. Faixa de saúde: ponto colorido no canto do token (verde, amarelo, vermelho, cinza) para todos; o mestre vê também uma barra fina de PV. Condições: até três iniciais sobre o token, o resto em `+N`, nome completo no `title`.
- `Build encounter` abre o montador: busca de monstro (nome, filtro de CR), lista de escolhidos com quantidade (1 a 20), `HP: Average | Rolled`, `Visible to players` (padrão desligado, D8), botão `Place on map` que entra no modo de posicionamento (próximo clique no tabuleiro define a origem) e mostra os rótulos e PV que serão criados antes de confirmar.
- `Statblock` abre o painel do monstro do combatente (fase C), só para o mestre.
- Erros junto do controle: `Could not save. Try again.`, `Could not start combat.`, `Could not roll initiative for <rótulo>.`, `Not enough free space near that cell.`, `Unknown monster (<slug>)`.
- Em telas estreitas o tracker vai abaixo do tabuleiro.

## 7. Componentes

| Unidade | Onde | Responsabilidade |
|---|---|---|
| `CONDITIONS`, `combatHealthBand`, `initiativeBonusForMonster`, `sortInitiative`, `nextTurn`, `previousTurn`, `turnSkipSet`, `adjustDamage`, `previewDamage`, `previewHealing`, `toggleCondition`, `clampExhaustion` | `app/src/lib/combat.ts` | Regras das seções 5.1 a 5.4. Puras |
| `averageHitPoints`, `rollHitPoints`, `placeTokens`, `nextMonsterLabels` | `app/src/lib/combat.ts` (fase B) | Seções 5.5 e 5.6. Puras |
| `parseMonsterAction`, `parseMonsterActions` | `app/src/lib/monsterActions.ts` (fase C) | Seção 5.7. Puras |
| `useBoardSync` | `app/src/lib/useBoardSync.ts` | Passa a ter tópico único, ouvir `encounters`, `encounter_combatants` e `encounter_combatant_stats` por `map_id`, e avisar a reconexão |
| `useEncounter` | `app/src/lib/useEncounter.ts` | Estado do encontro ativo do mapa, carga inicial, recarga ao reconectar, ações (abrir, rolar iniciativa, ordenar, turnos, dano, cura, temporário, condições, remover, encerrar) |
| `MapTable` | `app/src/components/vtt/MapTable.tsx` | Novo componente cliente da página do mapa: dono do estado de mapa, tokens e encontro; compõe `Board`, `InitiativeTracker`, `CombatantPanel`, `EncounterBuilder`, `MonsterStatblock` |
| `Board`, `TokenView` | `app/src/components/vtt/` | `Board` passa a receber o estado por props e ganha o modo de posicionamento; `TokenView` ganha destaque da vez, faixa e condições |
| `InitiativeTracker`, `CombatantPanel` | `app/src/components/vtt/combat/` | Lista de iniciativa e painel do combatente selecionado |
| `EncounterBuilder` | `app/src/components/vtt/combat/` (fase B) | Montador |
| `MonsterStatblock` | `app/src/components/vtt/combat/` (fase C) | Statblock com ações roláveis |
| `searchMonsters`, `fetchMonstersBySlugs` | `app/src/lib/compendiumLookup.ts` | Busca e carga em lote de monstros |
| `TokenCreateForm` | `app/src/components/TokenCreateForm.tsx` | Grava `monster_slug` e, para token de jogador, `character_id` |

`Board.tsx` perde o estado de mapa e tokens para o `MapTable` (princípio 5 do roteiro: dividir quando o subprojeto que mexe nele começar). O resto da divisão do `Board` (ferramentas em componentes) fica para o 5.4.

## 8. Tempo real

Um canal por tabuleiro, `board:${mapId}:${crypto.randomUUID()}` (corrige o tópico sem sufixo, alinhando à regra dos outros hooks):
- `tokens` e `maps` como hoje.
- `encounters`: `*` filtrado por `map_id`.
- `encounter_combatants`: `INSERT` e `UPDATE` filtrados por `map_id`; `DELETE` sem filtro, conferido contra os ids em memória.
- `encounter_combatant_stats`: idem. Só o mestre recebe eventos (RLS).
- `characters`: não entra no canal do tabuleiro. O PV dos personagens que o mestre vê no tracker vem de uma assinatura `UPDATE` por `id=in.(...)` dos personagens do encontro, dentro do `useEncounter`, refeita quando a lista muda. O jogador lê o próprio personagem do mesmo jeito.

Ao reconectar (segundo `SUBSCRIBED` em diante), `useEncounter` recarrega o encontro, os combatentes e os stats. Tokens e mapa continuam sem recarga, como hoje.

## 9. Vazamento de tokens sob a névoa (tarefa opcional, fase D)

Hoje a névoa esconde tokens só no cliente: `select * from tokens` devolve a posição de todo token com `visible_to_players`, mesmo sob a névoa. O roteiro pediu corrigir isso quando o combate chegasse.

Proposta:
- Função `public.token_cell_revealed(p_map_id uuid, p_col int, p_row int) returns boolean`, SECURITY DEFINER, STABLE: verdadeiro se o mapa não usa névoa ou se uma entrada `[col,row]` exata em `fog_revealed_cells` (`jsonb_path_exists` com `strict $[*] ? (@.size() == 2 && @[0] == $c && @[1] == $r)`; a contenção `@>` ignora ordem e repetição e vazaria células, então não serve); devolve falso a quem não é membro da campanha do mapa. Usa a célula do canto superior esquerdo, como o cliente faz hoje.
- A política de leitura de membros vira `is_campaign_dm(campaign_id) or owner_user_id = auth.uid() or (visible_to_players and is_campaign_member(campaign_id) and token_cell_revealed(map_id, grid_col, grid_row))`.
- Consequências no tempo real, que precisam de código: revelar névoa não gera evento de token, então o jogador recarrega os tokens do mapa quando chega um `UPDATE` de `maps` (com espera de 300 ms). Token que entra na névoa deixa de ser visível e o `UPDATE` não chega ao jogador, que ficaria com o token parado na última célula revelada; para isso, quem move um token envia um `broadcast` `tokens-changed` no canal do tabuleiro depois de gravar, e o jogador recarrega os tokens (mesma espera).
- O combatente desse token some do tracker do jogador pela regra da seção 4.4, sem mudança.

Cabe nesta entrega como fase D, separada e opcional, depois da A (não depende de B nem de C). Tamanho M: uma migração pequena com revisão do Opus, teste de RLS e cerca de 40 linhas no `useBoardSync`. Recomendo fazer, porque o montador (fase B) passa a pôr monstros escondidos no mapa e o vazamento fica mais útil a quem quiser trapacear. Ver D9.

## 10. Fases entregáveis

Cada fase é um PR que pode ir para produção sozinho.

| Fase | Entrega | Migração | Depende de |
|---|---|---|---|
| A. Tracker e PV | Colunas novas em `tokens`, encontros, combatentes, stats, faixa, funções de dano; `MapTable`, tracker, painel do combatente, destaque no token; `TokenCreateForm` grava `monster_slug` e `character_id`. O mestre começa o combate a partir dos tokens que já estão no mapa | A | nada |
| B. Montador | `add_encounter_monsters`, PV médio ou rolado, posicionamento em anéis, rótulos numerados | B | A |
| C. Statblock rolável | Parser de ações, `MonsterStatblock`, rolagens pelo `useSheetRoller` | nenhuma | A (usa o combatente para achar o monstro) |
| D. Névoa no banco (opcional) | Seção 9 | D | nada (fica melhor depois de A) |

## 11. Erros e testes

Erros, todos junto do controle e sem perder o que o mestre fez:
- Falha ao gravar: o valor volta e aparece `Could not save. Try again.`
- `open_encounter` falha: `Could not start combat.`
- Rolagem de iniciativa falha: `Could not roll initiative for <rótulo>.`, as outras seguem.
- Monstro sem `slug` no compêndio: `Unknown monster (<slug>)` na linha, combate continua com o PV dos stats.

Testes
- Unitários (Vitest) em `combat.test.ts`: faixa (todos os limites, `hp_max` 0 e nulo), bônus de iniciativa (Destreza, `data.initiative_bonus`, valores estranhos), ordenação (empates em cada nível), turnos (preparação, avanço, virada de rodada, voltar na rodada 1, removido, pulados, todos pulados), dano (imune, resistente, vulnerável, os dois, maiúsculas, frase longa, `override`, sem tipo), condições (lista de 15, alternar, exaustão de 0 a 6). Fase B: média e rolado com `rng` fixo, `hit_dice` inválido, mínimo 1, posicionamento (origem livre, ocupada, borda do mapa, Large e Tiny, sem espaço), rótulos. Fase C: `monsterActions.test.ts` com ações reais do seed (Goblin Warrior, Adult Red Dragon, Awakened Shrub e outras), campos estruturados do `monster.json`, e uma propriedade sobre os 331 monstros: nunca lança, toda ação com `Attack Roll: +N` vira `attack` com o mesmo `toHit`, toda `Saving Throw: DC N` vira `save`, e todo dado sugerido passa em `damageTerms`.
- Banco (pgTAP), descritos em detalhe no plano: o jogador não lê `encounter_combatant_stats` por `select` nem por nenhuma função, lê `health_band` mas não PV, não vê combatente de token escondido, não escreve em nenhuma das três tabelas, não muda colunas do próprio token além da posição; o mestre faz tudo; `open_encounter` é idempotente; um só encontro ativo por mapa; dano gasta temporário primeiro, para em 0 e dois danos seguidos somam; gatilhos mantêm a faixa ao mudar stats e ao mudar o PV na ficha; `combat_health_band` com os mesmos casos do teste Vitest; publicação do tempo real.
- Navegador na stack local, mestre e jogador em dois contextos: iniciar combate, rolar iniciativa e ver o log, avançar turnos e ver o destaque, aplicar dano com resistência, conferir no jogador a faixa e no `Network` do navegador que nenhuma resposta traz `hp` de monstro, condições, montador, statblock.

## 12. Riscos

| Risco | Mitigação |
|---|---|
| Esquecer um caminho em que o PV do monstro vaza (nova função, view, coluna) | Teste pgTAP que, como jogador, tenta `select` nas stats, chama cada função nova e confere que nada devolve PV; revisão do Opus em toda migração da fase |
| Gatilho SECURITY DEFINER em `characters` escrevendo em combatentes | Corpo mínimo (só `health_band`), `search_path` fixo, sem parâmetros vindos do cliente, teste de que o jogador muda o próprio PV e a faixa muda, mas não muda nada além dela |
| Gatilho de proteção de token quebra o arraste do jogador | Teste pgTAP de que o dono move o token destravado e verificação em navegador |
| Dez chamadas a `roll_dice` para rolar iniciativa ficam lentas | Uma de cada vez com estado `Rolling 3/10...`; mesa pequena, aceito. Se incomodar, uma função `roll_initiative` em lote fica para depois |
| Textos de ação fora do padrão do SRD 5.2 (homebrew) | Ação vira `other` e mostra só o texto; o modelo `monster.json` documenta os campos estruturados, que vencem o texto |
| `Board.tsx` grande e o estado mudando de dono | Tarefa própria, sem mudança de comportamento, verificada em navegador antes de qualquer recurso novo |
| Jogador lê `monster_slug` do token e o statblock no compêndio (CA, PV médio) | Aceito como ler o livro de monstros (D10); PV atual continua escondido |
| Tempo real com RLS que chama `exists` em `tokens` | Mesas pequenas; se pesar, desnormalizar `visible_to_players` no combatente |
| Migração aplicada direto em produção | Stack local para tudo; produção só pelo coordenador, com autorização do dono, uma migração por vez |

## 13. Decisões que dependem do dono do projeto

| # | Decisão | Opções | Padrão adotado no plano |
|---|---|---|---|
| D1 | Faixas de saúde | (a) três faixas do roteiro, com 0 PV como `badly_wounded`; (b) quatro, com `down` em 0 | (b) |
| D2 | Quem rola a iniciativa do personagem | (a) o mestre rola para todos; (b) cada jogador rola a sua pelo tracker; (c) as duas | (a), com edição à mão pelo mestre |
| D3 | Visibilidade das rolagens do mestre | (a) monstros em `gm` e personagens em `public`; (b) tudo público; (c) tudo `gm` | (a), com o botão `Roll in the open` |
| D4 | Pular monstro caído ao avançar turno | (a) pula; (b) não pula; (c) opção no tracker | (a) |
| D5 | Quem vê as condições do monstro | (a) todos que veem o combatente; (b) só o mestre (iria para a tabela de stats) | (a) |
| D6 | Turno de monstro escondido | (a) jogador vê `Hidden combatant's turn`; (b) o tracker do jogador não marca vez nenhuma | (a) |
| D7 | PV rolado | (a) rolado no cliente, sem log; (b) por `roll_dice` em `gm`, com registro | (a) |
| D8 | Monstros do montador nascem | (a) escondidos (`visible_to_players` falso); (b) visíveis | (a) |
| D9 | Correção da névoa | (a) fazer como fase D nesta entrega; (b) deixar para o 5.4 (tabuleiro v2) | (a) |
| D10 | `monster_slug` visível ao jogador pelo token | (a) aceitar (o compêndio já é legível); (b) guardar só em `encounter_combatant_stats`, o que obriga a montar o statblock por outra coluna | (a) |
| D11 | Jogador marca condições do próprio personagem | (a) só o mestre; (b) o dono também, por uma função | (a) |
| D12 | Mensagem no log ao aplicar dano | (a) nenhuma; (b) `<alvo> takes N <tipo> damage` público | (a) |

## 14. Produção

- Três migrações independentes (A, B, D), cada uma como arquivo único, aplicadas pelo coordenador com o conector do Supabase e autorização do dono, sem `db push`, só depois de passar na stack local. A ordem segura de cada uma é: aplicar, mesclar o PR, esperar o deploy. A migração A é aditiva: o site antigo continua funcionando com ela.
- Depois de aplicar A, rodar o linter de segurança do Supabase e conferir que nenhuma função nova SECURITY DEFINER aparece sem `search_path`.
- Os tokens de monstro criados antes desta entrega não têm `monster_slug`. O mestre pode recriá-los ou entrar com o PV à mão; nenhuma migração de dados é feita.
- Produção tem os 331 monstros do seed? Conferir em somente leitura antes da fase B; se faltar, o dono importa `app/supabase/seed-data/monsters.json` pelo `/admin/compendium`.

## 15. Fica para quem constrói

- Nomes exatos dos arquivos de teste, divisão fina das tarefas.
- Detalhes visuais além do esboço da seção 6.
- Cores exatas das faixas e do destaque, desde que legíveis no tema escuro.
- Se o painel do combatente é lateral ou embaixo do tracker.
