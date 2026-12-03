# Combate: ataque mirando em um alvo (design)

Data: 2026-12-03
Estado: design curto para implementar na branch `claude/combat-targeted-attack`. Migration e RLS
precisam de revisao antes de ir para producao.

## Pedido

Do statblock (mestre) e do tracker (jogador), rolar um ataque escolhendo outro combatente como
alvo. O ataque rola contra a CA do alvo, mostra um cartao com acerto ou erro, critico e o dano
rolado, e o PV do alvo so muda quando o MESTRE confirma (inteiro, metade ou nada). Os dois lados
ficam ligados: o cartao referencia atacante e alvo e abre cada ficha. Jogador nunca ve PV nem CA
de monstro. Fora da v1: magias com salvaguarda, area, concentracao (ganchos abaixo).

## Requisito de privacidade (decidido pelo dono)

A confirmacao do mestre (inteiro, metade ou nada, sugestao de resistencia, imunidade ou
vulnerabilidade, PV antes e depois) NAO pode chegar a mesa, porque entregaria uma resistencia
desconhecida do monstro. Entao os dados ficam em duas tabelas com permissoes diferentes:

| Tabela | Quem le | O que tem |
|---|---|---|
| `combat_attacks` (cartao publico) | membros (linha `gm` so o mestre e o autor) | atacante, alvo, nome do ataque, modo e motivos, total e dado natural, acerto ou erro, critico, dano ROLADO por parte (antes de qualquer ajuste), e, se o mestre quiser, uma linha de resultado (`shown_kind` e `shown_amount`) |
| `combat_attack_resolutions` (so do mestre) | so o mestre (RLS na tabela; fora da publicacao Realtime, o cliente do mestre le de novo a linha quando o cartao muda) | modo aplicado (inteiro, metade, nada), quanto foi aplicado, a conta por parte (tipo, resistencia, multiplicador), PV do alvo depois |

A tabela publica nao tem coluna secreta: nada e "escondido no CSS". A CA do alvo nunca e gravada
em nenhuma das duas (o servidor a le para decidir acerto ou erro e descarta). A mesa ve acerto ou
erro, que e o que ja ve numa mesa real.

Linha publica de resultado, so por escolha do mestre ("Show result to table"): `hit` (a mesa le
"The attack lands") ou `damage` com um numero (a mesa le "<alvo> takes N damage"). Nunca diz o
multiplicador nem o PV. Padrao: personagem de jogador como alvo mostra o dano (o proprio
jogador ve o que o personagem sofre, e resistencias de PC sao conhecidas); monstro como alvo nao
mostra nada.

## Opcoes consideradas

1. Tudo no cliente do mestre (o jogador so rola no chat, o mestre compara com a CA): o jogador
   so saberia acerto ou erro quando o mestre agisse, e o mestre teria de achar a rolagem no chat.
   Sem migration, mas nao entrega "o jogador ve acerto ou erro". Descartado.
2. Mensagem de chat tipada (novo `kind = 'attack'` em `chat_messages`): o chat e publico por
   linha, e a confirmacao do mestre teria de morar numa segunda tabela de qualquer jeito.
   Descartado: mexe em constraint e em `roll_dice` sem ganho.
3. Duas tabelas novas, uma funcao que declara (rola e decide) e uma que resolve. Escolhida.

## Funcoes

- `combat_declare_attack(...)` e a UNICA SECURITY DEFINER nova. Motivo: o jogador precisa de
  acerto ou erro contra uma CA que ele nao pode ler (`encounter_combatant_stats` e so do mestre).
  Cuidados: `search_path = public, extensions` fixo, `auth.uid()` obrigatorio, tudo checado
  dentro (membro da campanha; encontro ativo; atacante e alvo no mesmo encontro). Se o chamador
  nao e o mestre: o atacante tem de ser um personagem dele, o alvo nao pode ser personagem, e o
  token do alvo tem de estar visivel e revelado (mesma regra de `tokens`, via
  `token_cell_revealed`); a rolagem e sempre publica. Rola o d20 e os dados de dano dentro, por
  `roll_dice` (cliente nao forja o resultado), dobra os DADOS (nao o total) em critico, grava o
  cartao e devolve so a linha publica. A CA de personagem de jogador nao existe no banco (e
  calculada na ficha), entao so o mestre pode informar `p_target_ac` para alvo que e personagem;
  sem CA o acerto fica `null` e o mestre decide.
- `combat_resolve_attack(...)` e SECURITY INVOKER: checa `is_campaign_dm`, trava o cartao,
  recusa se ja resolvido, aplica o dano chamando `combat_apply_damage` (a funcao atomica que ja
  existe, PV temporario incluso), grava a resolucao e marca o cartao como resolvido, numa
  transacao. Os UPDATEs do cartao dependem de grant por coluna e policy so do mestre.
- `combat_attack_show_result(...)` (invoker, so mestre) define a linha publica depois de
  resolvido.

Jogador por REST: nao tem insert, update nem delete em nenhuma das tabelas; chamar
`combat_resolve_attack` falha em `is_campaign_dm`; `combat_apply_damage` em monstro falha por RLS
(como ja era).

## Vantagem e desvantagem automaticas (5.5e, SRD 5.2)

Funcao pura `src/lib/attackRules.ts`, com motivos: alvo Blinded, Paralyzed, Petrified, Restrained,
Stunned, Unconscious (vantagem contra); alvo Invisible (desvantagem contra); alvo Prone (corpo a
corpo vantagem, a distancia desvantagem); atacante Blinded, Poisoned, Restrained, Frightened
(desvantagem; Frightened vale so se ve a fonte, mostrado como motivo para o mestre conferir);
atacante Invisible (vantagem). Vantagem e desvantagem se anulam. Paralyzed e Unconscious: acerto
corpo a corpo e critico. Exaustao: -2 por nivel no d20 (aplicada no servidor). O seletor
Normal, Advantage, Disadvantage ja existente sobrescreve, e o cartao guarda o modo sugerido, o
usado e os motivos. Fora: Grappled (depende de quem agarra), visao e cobertura, atacante invisivel
nao percebido.

## Ganchos para depois

`combat_attacks.kind` ainda nao existe; salvaguarda, area e concentracao virao como novo tipo de
cartao reaproveitando `combat_attack_resolutions` (a conta do mestre) e `combat_apply_damage`.
Cura entra pelo mesmo cartao com `combat_apply_healing`.

## Riscos de vazamento (conferidos nos testes)

- Mesa le CA, PV ou resistencia: nenhuma coluna publica os guarda; teste pgTAP lista as colunas
  de `combat_attacks` e testa a leitura de `combat_attack_resolutions` por jogador (0 linhas);
  teste Playwright usa REST e Realtime com o token do jogador, inclusive depois da confirmacao.
- Busca binaria da CA por varios ataques: inerente ao jogo (a mesa ja sabe acerto ou erro).
- Jogador ataca token escondido ou sob a nevoa: bloqueado dentro da funcao.
- Dado forjado pelo jogador: so o modificador vem do cliente (igual ao `roll_dice` de hoje, que
  aceita qualquer expressao); o mestre decide o efeito.
- Duplo clique ou dois mestres: o cartao e travado e so resolve uma vez.

## Rollback

No cabecalho da migration: tirar `combat_attacks` do Realtime (so ela e publicada), `drop function` das tres funcoes, `drop
table combat_attack_resolutions, combat_attacks`. Nada existente e alterado.

## Regras da revisao (v1.1)

- Migration `20261227120000_combat_targeted_attacks.sql`. Resolucoes com FK composta
  `(attack_id, campaign_id)` para o cartao; `resolved_by` so pelo default (`auth.uid()`).
- Gatilho invoker impede `resolved_at` de voltar a null ou mudar depois de definido.
- `p_damage` e validado inteiro antes da primeira rolagem (ate 6 partes, termos 1 a 20, dados 1 a 50
  de 2 a 1000 lados, constante ate 10000), entao uma entrada malformada nao deixa mensagem no chat.
  Total do dano limitado a 100000. O ataque exige encontro ativo.
- Jogador: erro unico `invalid attack` para qualquer recusa, visibilidade checada antes de dono;
  modificador de -10 a 20 e `p_target_ac` ignorado. Mestre: modificador de -30 a 60.
- Cartao do mestre vira `gm` automaticamente se o token (atacante ou alvo) esta escondido, sob a
  nevoa, ou o mapa nao e visivel aos jogadores.
- Numero de dano na linha publica so para alvo personagem (para monstro revelaria resistencia).
- Funcao definer com `search_path = pg_catalog, public`.

## Riscos aceitos (M9)

O texto exato do item M9 da revisao nao chegou a esta sessao; estes sao os riscos aceitos conhecidos:
busca binaria da CA por varias rolagens (inerente ao jogo); `reasons` e `mode` enviados pelo cliente
sao so cosmeticos (o servidor nao os usa para decidir acerto); rolagens do mesmo ataque tem o mesmo
`created_at` e a ordem entre elas vem do id; o mestre pode forcar qualquer resolucao (e quem decide).
