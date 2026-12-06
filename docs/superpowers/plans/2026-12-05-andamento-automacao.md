# Andamento: fluxos R0 a R8 (automação de ataques e magias)

Arquivo de retomada. Quem assumir a sessão (outro bot ou o Claude depois de um limite) lê este arquivo, o plano `2026-12-05-revisao-automacao-ataques-magias.md` e `docs/superpowers/CONFERIR.md`, e continua daqui. Atualizado a cada marco.

## Regras fixas

- Um agente por fluxo, worktree própria, uma PR, branch `claude/auto-rN`. Agente não faz merge e não aplica migração.
- Eu (sessão principal) aplico a migração em produção (projeto Supabase `xmmuneqqylatynfogids`) só depois do pgTAP verde e antes de mergear o código que a usa. Merge só quando o dono pedir.
- Prefixos de migração reservados: R2 `20261231270000`, R4 `20261231280000`, R5 `20261231290000`, R7 `20261231300000`. A Onda 1 do plano de ondas usa `...230000` a `...260000`.
- Falha de CI por limite de requisições ou porta do Docker é infraestrutura: uma nova execução com `rerun-failed-jobs`, nunca commit vazio.
- PR por `gh api repos/ferdnandoc/dnd/pulls -f title=... -f head=... -f base=main -f body=...` (`gh pr create` falha). Depois `subscribe_pr_activity`.

## Estado dos fluxos

| Fluxo | Branch | PR | Estado | Migração aplicada em produção |
|---|---|---|---|---|
| R0 auditoria | claude/auto-r0 | 106 | entregue, CI a conferir. Piso gravado: SRD monstros 528, SRD magias 91, books monstros 2048, books magias 196. Relatório em `docs/superpowers/auditoria-automacao.md`. Banco de produção (650 magias) não auditado | não se aplica |
| R1 Multiattack | claude/auto-r1 | 109 | entregue, CI a conferir. `lib/multiattack.ts` e `MultiattackControl.tsx` no statblock do mestre. 173 de 178 Multiattack do SRD viram sequência. Ficam sem sequência: hydra, kraken, planetar e talvez bandit e scout (corpus não rodado de novo depois do ajuste). Sem automação para lendárias, para o lado do jogador, nem para "troque um ataque por conjuração" | não se aplica |
| R2 vários dardos e raios | claude/auto-r2 | 111 | entregue, CI a conferir. Campo `projectiles` no RollConfig, carta por projétil, tipo de carta `auto` (acerto automático). Migração `20261231270000_spell_auto_hit.sql` escrita, NÃO aplicada: recria `combat_declare_spell` (mesma assinatura) e os checks `combat_attacks_kind_check` e `combat_attacks_kind_shape`. Conferir os nomes dos checks antes de aplicar. Fora: seletor por projétil na ficha, editor manual de `projectiles`. Reconhece Magic Missile, Scorching Ray e Eldritch Blast | não, esperar pgTAP verde |
| R3 cantrip por nível | claude/auto-r3 | 108 | entregue, CI a conferir. Flag `cantrip_scale` no RollConfig, `castDamageDice(..., characterLevel?)`, `withCantripScale` para linhas antigas. Pendência de uma linha: `actionRows.ts` ainda chama `castDamageDice` sem nível, então a lista de ações mostra o dado base. Sem toggle no editor. Conflito pequeno esperado com R2 e R4 nas mesmas assinaturas | não se aplica |
| R4 cura e PV temporário | claude/auto-r4 | 113 | entregue, migração `20261231280000_combat_heal.sql` escrita e NÃO aplicada, pgTAP `combat_heal.test.sql` só roda no CI. `lib/healing.ts`, passo `heal` no `planCast`, `HealCards.tsx`. Função `combat_heal_combatant` é security invoker, então jogador só cura a si mesmo, e para curar outro o mestre aplica pelo painel. Não reconhece Heal, Heroes' Feast, Vampiric Touch nem cura fixa de monstro. Conflito esperado em `AttackPanels.tsx`, `spells.ts`, `castPlan.ts`, `SpellCards.tsx` com R2 e R3. Fluxo de rolar e aplicar não visto na tela | não |
| R5 dano recorrente | claude/auto-r5 | - | lançado | não |
| R6 ataque de arma da ficha | claude/auto-r6 | 107 | entregue, CI a conferir. Novo: botões "(two hands)" e "(thrown)" por arma, desvantagem à distância com inimigo adjacente (`hostileAdjacent`, ainda sem ligação na tela). Lacunas que pedem decisão do dono: crítico em 19 (precisa campo `crit_min` na ficha e migração em `combat_declare_attack`), dano extra por característica (Sneak Attack, Smite, Hunter's Mark, Rage) sem campo estruturado, ataque manual da ficha sempre corpo a corpo, `ModePicker` com texto errado para arma à distância contra alvo caído | não se aplica |
| R7 revisão dos parsers | claude/auto-r7 | 112 | entregue, CI a conferir. Sem migração e sem tabela (o prefixo `...300000` fica reservado caso o dono queira editar ajustes sem código). Corrigiu leitura de salvaguarda em monstro (Stone Giant, Chain Devil) e 8 magias (Chromatic Orb, Dragon's Breath, Arcane Sword, Flame Blade, Conjure Elemental e outras). `lib/automationOverrides.ts` com Delayed Blast Fireball, Glyph of Warding, Half-dragon e correção de dado por espaço em 4 magias dos livros. Deixou fora: 16 ataques de dano fixo ("1 de dano"), que exigem o rolador e a função do servidor aceitarem valor fixo, e a escolha do tipo de dano (Chromatic Orb) | não se aplica |
| R8 resistências compostas | claude/auto-r8 | 110 | entregue, CI a conferir. `lib/damageDefenses.ts`, `adjustDamage` com `source` (mágico, prata, adamantina), seletor "Attack source" só para o mestre. Mudança de comportamento: resistência a "não mágico" sem origem conhecida não é mais aplicada em silêncio, o mestre vê uma nota. Decisão do dono: resistência mais vulnerabilidade ao mesmo tipo hoje faz metade e depois dobra, arredondando para baixo (7 vira 6), como na 5.5e; se for cancelamento literal, é uma linha. Sem coluna no banco, a origem do ataque é inferida pelo nome da arma no cartão | não se aplica |

## Ordem de merge sugerida

R0, R7, R3, R6, R8, R1, R2, R4, R5. Conflitos esperados: R2, R3, R4 em `lib/spells.ts`, `lib/castPlan.ts` e `SpellCards.tsx`; R1 e R7 em `lib/monsterActions.ts`; todos em `database.types.ts`. Resolver sempre mesclando a `main` na branch, nunca com rebase.

## Já em produção nesta rodada

Migrações 160000 a 220000 (ver `CONFERIR.md`). PRs 94 a 104 mergeadas. PR 105 (plano) aberta.

## Como retomar

1. `git fetch` e listar PRs abertas: `gh api 'repos/ferdnandoc/dnd/pulls?state=open'`.
2. Para cada PR de fluxo, ler o relatório do agente na descrição, ver o CI e atualizar a tabela acima.
3. Aplicar migração só com pgTAP verde. Registrar aqui.
4. Atualizar `CONFERIR.md` com o que o dono precisa testar no navegador.

## Situação dos merges (2026-12-05, a pedido do dono: "pode ir dando merge nos PR")

Tudo mergeado: 105 (planos), 106 (R0), 107 (R6), 108 (R3), 109 (R1), 110 (R8), 111 (R2), 112 (R7), 113 (R4) e 114 (R5). A main passa em `tsc` e nos 1951 testes.

Migrações aplicadas em produção, depois do pgTAP verde: `20261231270000_spell_auto_hit` (R2), `20261231280000_combat_heal` (R4) e `20261231290000_recurring_damage` (R5). Os nomes `combat_attacks_kind_check` e `combat_attacks_kind_shape` foram conferidos em produção antes. A migração da R5 foi corrigida antes de aplicar: mantém o tipo `auto` da R2 e não exige `recurring_effect_id` no ramo `recurring`, porque apagar um efeito de uso único zera esse campo.

Nada disso foi visto em navegador. A lista do que testar está em `docs/superpowers/CONFERIR.md`.

## Onda 1 da fase 2 (PRs abertos, nada mergeado)

| Fluxo | PR | Migração | Estado |
|---|---|---|---|
| B dano em área e conjuração | 117 | 230000 (não aplicada) | CI a conferir |
| I | 118 | 260000 (não aplicada) | CI sem falhas |
| G endurecimento | 119 | 250000 (não aplicada) | plano do pgTAP de walls_move_guard corrigido (23), CI em nova execução |
| A reforços e duplicar como preparado | 120 | nenhuma | pgtap falhou, a investigar (sem migração, suspeita de infra) |
| C linha de visão, cobertura, monstro conjurador | 121 | nenhuma | CI em andamento |

Ordem de merge sugerida: G, B, C, A, I. Migrações só em produção depois do pgTAP verde e antes do merge do código que depende delas. C precisa de merge da main depois de B (conflito esperado em `SpellCards.tsx` e na chamada `declareSpell`; o `AreaCastPanel` deve trocar o laço de `declareSpell` pela chamada nova de B). Cobertura em C é só sugestão ao mestre, pois o servidor ignora `p_bonus` em alvo monstro.
