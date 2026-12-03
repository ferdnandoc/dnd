# Movimento com aprovação do mestre - design

Data: 2026-12-03
Estado: aguardando revisão (a migração muda uma regra de permissão; o revisor de SQL precisa ler a seção 6 antes de aplicar)
Antecedentes: `ARCHITECTURE.md` (tabuleiro, RLS de tokens, Realtime, névoa e visão dinâmica F1b), `docs/superpowers/specs/2026-12-01-visao-design.md` (decisão D1: a visão dinâmica é só visual, a névoa manual é a única fonte da RLS).

## 1. Pedido

Do dono: "Quando o jogador quiser andar ele precisa mover o token e o mestre aprova." E antes: andar só vale para quadrados visíveis e precisa de autorização do mestre.

Resultado esperado: o jogador arrasta o próprio token, o token NÃO muda de posição para a mesa, nasce um pedido de movimento (token, célula de origem, célula de destino). O jogador vê o destino pendente (fantasma tracejado e uma seta), o mestre vê o pedido na barra do mapa e aprova ou recusa. Aprovar move o token para todos. Recusar mostra "Move declined" ao jogador. Um pedido pendente por token.

## 2. Estado atual conferido no código

| O quê | Onde | Observação |
|---|---|---|
| Regra de movimento do jogador | política `owner can move their unlocked token` (`20260916144119_vtt_maps_tokens.sql`, recriada em `20261215120000_invite_only_access.sql` com `has_site_invite()`) | `UPDATE` direto na linha de `tokens`: dono, `locked = false`, convidado. Sem limite de célula nem de ocupação no banco. |
| Colunas que o dono pode mudar | gatilho `tokens_a_guard_owner_columns` (`20261201120000_combat_encounters.sql`) | Quem não é mestre só muda `grid_col`, `grid_row` e `updated_at`. |
| Leitura de tokens | política `members can see revealed campaign tokens` + `token_cell_revealed` (`20261201140000`, atualizada em `20261221120000`) | Mestre, dono ou membro com token visível e célula revelada (canto superior esquerdo). |
| Mover no cliente | `Board.tsx`, `handleBoardPointerUp` | `update({grid_col, grid_row})` sem `select()`: uma linha bloqueada pela RLS volta como sucesso silencioso. Limite de grade só no cliente (`clampToGrid`, com a grade derivada do tamanho real da imagem). Sem checagem de ocupação (tokens podem se sobrepor). |
| Tempo real | `useBoardSync` | `tokens` e `maps` por `postgres_changes`; `DELETE` não é filtrado pela RLS e só leva a chave primária. |
| Combate | `encounters`, `encounter_combatants` | O movimento do jogador em combate é o mesmo `UPDATE` de `tokens`. Não existe controle de turno no movimento. |

## 3. Opções

### 3.1. Como impedir o `UPDATE` direto de posição

- **A. Trocar a política de `UPDATE` de `tokens`** (descartada na revisão após o merge das luzes: bloquearia a edição de luz e voo pelo dono; ficou um gatilho só na posição) para exigir que o mapa não peça aprovação (`maps.require_move_approval = false`). Declarativo, falha fechado, o rollback é recriar a política antiga. Um `UPDATE` bloqueado devolve 0 linhas, sem erro (o cliente passa a usar `select()` para notar).
- B. Fazer o gatilho `tokens_guard_owner_columns` recusar mudança de posição. Erro explícito, mas o gatilho só dispara em linhas que a política já deixou passar, e esconde a regra dentro de uma função compartilhada com outras travas.
- C. Mover o jogador para uma função `SECURITY DEFINER` e tirar o `UPDATE` do dono. Cria superfície nova de privilégio sem necessidade.

**Escolha: A.** Nenhuma função `SECURITY DEFINER` nova. O gatilho existente continua travando as outras colunas.

### 3.2. Onde guardar a configuração

- Por campanha: um interruptor para tudo. Simples, mas uma cidade segura e uma masmorra têm necessidades diferentes na mesma campanha.
- **Por mapa: `maps.require_move_approval boolean not null default true`.** O mestre muda por cena (exploração com aprovação, taverna ou combate sem). A leitura já passa pela RLS de `maps` (membros leem mapas visíveis) e chega ao jogador em tempo real pelo `UPDATE` de `maps` que o `useBoardSync` já ouve. A política de `tokens` consulta a linha do mapa do próprio token, sem função nova.

**Escolha: por mapa, padrão ligado** (pedido do dono). Mapas existentes também ficam ligados: ver risco R7.

### 3.3. Pedidos: uma tabela só de pendentes ou com histórico curto

- Só pendentes, apagando ao resolver: o jogador receberia um `DELETE` (só a chave primária) e não saberia se foi aprovado ou recusado.
- **Com estado (`pending`, `approved`, `declined`, `stale`) e linhas resolvidas mantidas até o próximo pedido do token.** O `UPDATE` de estado chega ao dono pelo Realtime, filtrado pela RLS, e o cliente mostra "Move declined". Cada token tem no máximo uma linha viva: o novo pedido apaga as linhas anteriores do mesmo token. Sem histórico longo e sem rotina de limpeza.

### 3.4. Escrita: funções ou política

As funções são `SECURITY INVOKER` (`request_token_move`, `approve_token_move`, `decline_token_move`) e só dão atomicidade e erro claro. **A segurança está nas políticas e nas colunas concedidas da tabela**, então um `INSERT` ou `UPDATE` direto pela API REST não passa por brecha nenhuma que a função não tenha.

## 4. Modelo

`maps.require_move_approval boolean not null default true`.

`token_move_requests`: `id`, `campaign_id`, `map_id`, `token_id` (cascade), `requested_by` (default `auth.uid()`), `from_col/from_row`, `to_col/to_row`, `status`, `created_at`, `expires_at` (padrão: 30 minutos), `resolved_at`, `resolved_by`. Índice único parcial `(token_id) where status = 'pending'`: um pedido pendente por token, garantido pelo banco. Coordenadas de 0 a 999 e origem diferente do destino (`check`).

Expiração: o pedido vence em 30 minutos. O banco recusa aprovar um pedido vencido; o cliente esconde os vencidos. Um pedido também é substituído quando o jogador faz outro para o mesmo token, é apagado quando o mestre desliga a aprovação no mapa (gatilho em `maps`) e some com o token (cascade).

## 5. Fluxo

1. Cliente do jogador: arrasto termina numa célula. Se o mapa exige aprovação e o token é do jogador (e não é o mestre), o token volta para a origem localmente, o cliente valida o destino (seção 7) e chama `request_token_move(token, col, row)`.
2. O banco valida (seção 6) e grava o pedido. O Realtime entrega o `INSERT` só ao mestre e ao próprio jogador.
3. O mestre aprova (`approve_token_move`) ou recusa (`decline_token_move`). Aprovar numa única transação: trava a linha do pedido, confirma que o chamador é o mestre da campanha e que o pedido está pendente e não venceu, move o token com `UPDATE ... WHERE posição = origem do pedido and dono = quem pediu` (compare-and-swap) e marca `approved`. Se o token já não está na origem (o mestre moveu, o dono mudou), o pedido vira `stale` e nada se move.
4. O mestre sempre move direto (política `dm manages tokens`), e o dono do token move direto quando o mapa não exige aprovação.

Combate: em combate o movimento do jogador é o mesmo `UPDATE` de `tokens`, então passa pela aprovação com o interruptor ligado e é direto com ele desligado. Não há regra especial por turno nesta entrega.

## 6. Permissões (para o revisor)

### 6.1. O que muda

Nenhuma política de `tokens` muda. A política `owner can move their unlocked token` continua como está, porque desde `20261225120000` (luzes) o dono também edita `light_bright_ft`, `light_dim_ft` e `flying` por ela, e isso tem de seguir valendo em mapa que exige aprovação. Só a **posição** é barrada: o gatilho `tokens_z_require_move_approval` (INVOKER, `BEFORE UPDATE` sem lista de colunas, com `WHEN` só quando a célula muda; o nome começa com `tokens_z_` para rodar por último, na ordem alfabética dos gatilhos `BEFORE`, e julgar a posição final, mesmo que outro gatilho a altere; pega também um `INSERT ... ON CONFLICT DO UPDATE`) recusa com `move_requires_approval` (42501) quem não é mestre, a menos que o mapa tenha `require_move_approval = false`. O mapa é lido sob a RLS do chamador, então um mapa que o jogador não lê (cena oculta) também bloqueia: falha fechada. O gatilho convive com `tokens_guard_owner_columns` (que continua como a migração das luzes deixou; ele já impede o jogador de mudar `map_id`, `locked`, dono e o resto). Mudança de comportamento registrada: um mapa oculto bloqueia o dono mesmo com a aprovação desligada (antes a política deixava mover). Ser mestre de **outra** campanha não libera: a checagem é `is_campaign_dm(old.campaign_id)`. O mestre da campanha e o papel `postgres` nunca são bloqueados. O rollback no cabeçalho remove o gatilho e a função.

Nova tabela `token_move_requests` com RLS:

- `SELECT`: mestre da campanha, ou quem pediu e ainda é membro. Jogador nunca lê pedido de outro jogador.
- `INSERT` (só colunas `campaign_id, map_id, token_id, from_*, to_*`; `status`, `expires_at` e `requested_by` vêm de padrão): `requested_by = auth.uid()`, `status = 'pending'`, o token pertence ao chamador, está destravado, está na célula de origem informada, o mapa do token é o `map_id` informado e exige aprovação, e `token_cell_revealed(map_id, to_col, to_row)` (célula de destino não está sob névoa não revelada, ou a névoa está desligada).
- `UPDATE` (só a coluna `status`): mestre da campanha. Gatilho `token_move_requests_guard` faz a máquina de estados: só sai de `pending`, só para `approved`, `declined` ou `stale`, nenhuma outra coluna muda, `approved` recusa pedido vencido, `approved` só vale se o token está de fato no mapa e na célula de destino do pedido (`move_request_not_applied`; o mestre não consegue marcar aprovado sem mover), e o próprio gatilho preenche `resolved_at` e `resolved_by`.
- `DELETE`: mestre, ou quem pediu (cancelar). Desligar a aprovação de um mapa apaga só os pedidos **pendentes** dele (`maps_clear_move_requests`); os resolvidos ficam até o token pedir de novo, para o dono ainda receber o resultado.
- Gatilho `tokens_clear_move_requests` (INVOKER, depois de `UPDATE OF owner_user_id, map_id, campaign_id` em `tokens`): apaga os pedidos do token quando o dono, o mapa ou a campanha mudam, para um pedido não valer para outro dono ou outro mapa.
- `request_token_move` levanta `move_map_unavailable` quando o mapa não é legível pelo chamador (cena oculta), em vez de `move_approval_not_required`.
- `approve_token_move` também recusa token travado depois do pedido: o pedido vira `stale` e o token não anda (quem travou não quis liberar o movimento). `decline_token_move` aceita pedido vencido: recusar só encerra o pedido.
- Realtime: o evento `DELETE` não passa pela RLS e só leva o `id` porque a identidade de réplica é a padrão. **Nunca** usar `REPLICA IDENTITY FULL` nesta tabela: o `DELETE` levaria a linha toda (posições) a todo inscrito. O teste confere `relreplident = 'd'`.
- `anon` sem nenhum privilégio. Funções: `execute` só para `authenticated`; as funções dos gatilhos não são executáveis por ninguém.

### 6.2. O que é garantido no banco e o que é só do cliente

| Regra | Onde |
|---|---|
| Jogador não move o token direto pela API quando o mapa exige aprovação | Banco (gatilho de `tokens`) |
| Só o dono, só token destravado, só na origem real, só em mapa que exige aprovação | Banco (política de `INSERT`) |
| Um pedido pendente por token | Banco (índice único parcial) |
| Destino em célula sob névoa não revelada é recusado | Banco (`token_cell_revealed`, a mesma regra de leitura de tokens) |
| Destino com coordenadas inválidas (negativas ou acima de 999) | Banco (`check`) |
| Aprovar: só o mestre, só pendente, só se não venceu, atômico, token tem de estar na origem | Banco (função e gatilho) |
| Jogador não aprova o próprio pedido, não lê pedido alheio | Banco (RLS e concessão de colunas) |
| Destino visível pela **visão dinâmica** (luz, sentidos) | **Só cliente.** Segue a decisão D1: a visão dinâmica é calculada no navegador e não entra em política. Um jogador mal-intencionado pode pedir um destino que não vê (se a célula estiver revelada pela névoa manual ou a névoa estiver desligada). O mestre vê o pedido e decide, e nada vaza: o jogador só ganha uma posição que o mestre aprovou. |
| Destino dentro da grade (`grid_cols`, `grid_rows`) | **Só cliente (decisão mantida na revisão).** A grade real vem da imagem e da calibração no navegador (`gridDimsFor`), e as colunas do banco podem estar desatualizadas, então recusar por elas no banco derrubaria pedidos legítimos. O banco só garante 0..999. O mestre vê o fantasma antes de aprovar. |
| Destino ocupado | **Nem cliente nem banco**, como hoje (tokens podem se sobrepor). Checar no banco deixaria o jogador descobrir a posição de um monstro oculto por tentativa e erro (vazamento de posição). O mestre vê o fantasma sobre outro token. |

## 7. Visibilidade do destino no cliente

- Mapa em `manual`: célula revelada em `fog_revealed_cells`, ou névoa desligada.
- Mapa em `dynamic`: a mesma máscara que o `Board` desenha ao jogador (`paintPlayer`): a célula não pode estar em `black` (névoa manual) nem em `memory` (fora da percepção). Não se recalcula visão: usa-se o `paint` já calculado em `MapTable`.
- Recusa imediata no arrasto, com mensagem curta: "You can only move to cells you can see."
- Célula do destino de um token grande é a do canto superior esquerdo, como a RLS de leitura.

## 8. Riscos e mitigação

| # | Risco | Mitigação |
|---|---|---|
| R1 | Bypass: jogador move o token direto pela API REST | Gatilho `tokens_z_require_move_approval` exige `not require_move_approval`. pgTAP prova a recusa com o interruptor ligado e 1 com ele desligado; mutação que remove a condição derruba o teste. |
| R2 | Corrida de aprovação: dois cliques, ou o mestre move o token enquanto o pedido espera | `select ... for update` na linha do pedido e `UPDATE` com compare-and-swap na origem. Segundo aprovador recebe `move_request_not_pending`; token fora da origem vira `stale` e não se move. |
| R3 | Token de outro jogador | A política de `INSERT` exige `owner_user_id = auth.uid()`; a função recusa antes com erro claro. Teste com um jogador pedindo pelo token do outro e por token de monstro. |
| R4 | Vazamento de posição | `SELECT` só mestre e solicitante; sem checagem de ocupação (seção 6.2); `DELETE` de Realtime só mostra o `id` do pedido, sem posição. |
| R5 | Jogador aprova ou recusa o próprio pedido | Sem política de `UPDATE` para ele e sem concessão de coluna além de `status`; a função confere `is_campaign_dm`. Teste. |
| R6 | Cliente com a tela atrasada e o mapa passou a exigir aprovação: `UPDATE` direto da posição é recusado (`move_requires_approval`) | O arrasto direto passa a usar `select()` e trata erro ou 0 linhas como falha (volta o token e mostra aviso). |
| R7 | Mudança de comportamento em produção: ao aplicar, todo mapa existente passa a exigir aprovação | Padrão ligado, inclusive nos mapas existentes, é decisão do dono. Ordem de deploy: aplicar a migração junto ou logo depois do deploy do app e pedir que todos recarreguem; um cliente antigo que ainda arrasta direto recebe 0 linhas e mostra "Could not move the token" até recarregar. Não aplicar antes do app. Para manter um mapa livre: `update maps set require_move_approval = false where id = ...` ou o interruptor na barra do mapa. A migração não deve ser aplicada no meio de uma sessão de jogo. |
| R8 | Pedido vencido ou de token que mudou | Vencimento de 30 minutos, `stale` na aprovação e limpeza ao desligar a aprovação. |
| R9 | `SELECT ... FOR UPDATE` sob RLS | Roda com as políticas de `SELECT` e `UPDATE`; para um jogador a linha some (`move_request_not_found`), sem revelar que existe. |
| R10 | Estado do token muda com pedido pendente (dono, mapa, trava) | Gatilho em `tokens` apaga os pedidos ao mudar dono ou mapa; trava depois do pedido vira `stale` na aprovação; o gatilho de guarda recusa `approved` com o token fora do destino. |
| R11 | Vazamento por `DELETE` do Realtime | Identidade de réplica padrão (só `id`); teste de `relreplident`. |

## 9. Testes

pgTAP (`app/supabase/tests/token_move_requests.test.sql`, 134 testes) cobre cada linha da tabela de riscos e as lacunas da revisão: troca de `map_id` pelo jogador, `approved` direto pelo mestre, troca de dono ou de mapa com pedido pendente, token travado depois do pedido, cena oculta, jogador removido ou sem convite, `DELETE` positivo, mestre de outra campanha, `anon` em aprovar e recusar e `relreplident`. Os testes antigos que moviam token como jogador (`tokens_fog`, `combat_encounters`, `compendium_token_guard`, `site_invites`) passam a usar mapa com `require_move_approval = false` onde o assunto é outro. Mutações aplicadas por script (cada uma precisa derrubar pelo menos um teste) estão no relatório. Vitest cobre a lógica pura (`moveRequests.ts`). Playwright cobre o fluxo real contra o Supabase local.

## 10. Fora do escopo

Controle de movimento por deslocamento (velocidade em pés), turnos, trajeto, ataque de oportunidade, aprovação em lote por regra, e histórico dos pedidos.
