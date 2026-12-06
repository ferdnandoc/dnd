# Fase 2: ondas paralelas de implementação

Data: 2026-12-05. Continua o roteiro consolidado (`2026-12-03-roteiro-consolidado.md`). Aqui só entra o que dá para fazer em paralelo, sem esperar resposta do dono.

## Regras de sempre

- Um agente por fluxo, em worktree própria, uma PR por fluxo. Agente nunca faz merge e nunca aplica migração.
- Eu aplico a migração em produção só depois do pgTAP verde no CI e antes de mergear o código que depende dela. O merge só acontece quando o dono pedir.
- Cada migração tem prefixo próprio, reservado abaixo, para os fluxos não colidirem. `database.types.ts` é editado à mão, então fica para o fim do conflito: quem mergear depois resolve juntando as duas edições.
- Cada fluxo termina com `npx tsc --noEmit` e `npx vitest run` limpos, teste pgTAP novo quando houver SQL, e um relatório com o que ficou de fora e o que não foi visto na tela.

## Onda 1: sem dependência entre si

| Fluxo | O que entrega | Migração | Arquivos principais | Conflito possível |
|---|---|---|---|---|
| B. Dano de área uma vez só | `combat_declare_cast` no banco: uma rolagem de dano por conjuração, aplicada a todos os alvos, cada um com a própria salvaguarda e metade do dano | `20261231230000` | `SpellCards.tsx`, `lib/castPlan.ts`, `lib/spellArea.ts` | Baixo, mexe só na magia |
| C. Área com cobertura e monstro conjurador | Linha de visão e paredes cortando a área, cobertura somando à salvaguarda, mestre conjura área por monstro | nenhuma | `lib/spellArea.ts`, `lib/walls.ts`, `CombatantPanel.tsx` | Compartilha `spellArea.ts` com B: B entra primeiro, C parte dele |
| A. Reforços e "Duplicate as prepared" | Botão para duplicar encontro de aventura como rascunho. Reforço: o mestre adiciona monstros a um combate em andamento, com iniciativa própria | `20261231240000` se o reforço precisar de função | `PreparedEncountersPanel.tsx`, `PreparedDraftsPanel.tsx`, `lib/preparedDrafts.ts` | Baixo |
| G. Endurecimento do que já existe | `approve_token_move` rechecando paredes, bônus de iniciativa validado no banco, filtro do DELETE do diário, tokens do Phandelver fora de `public/` | `20261231250000` | `lib/moveWalls.ts`, `JournalClient.tsx`, SQL | Baixo. É segurança, vai primeiro na fila de merge |
| I. Luz em luzes de mapa | Cone e nitidez também para `map_lights`, seletor de cor livre | `20261231260000` | `vision.ts`, `VisionLayer.tsx`, `TokenVisionPanel.tsx` | Baixo |

## Onda 2: depois da Onda 1

| Fluxo | O que entrega | Depende de |
|---|---|---|
| E. Ficha e criador | Copiar personagem entre campanhas, criar sem conta e salvar depois, padrões do QuickBuilder por classe | nenhuma, mas toca `database.types.ts`, então sai depois de B, A, G, I |
| F. Mapas e efeitos | Pastas de mapas, faixa de mapa ativo, primeiro plano, efeitos | nenhuma, mas mexe em `MapTable.tsx`, o ponto mais disputado |
| H. Macros editáveis | Editar e salvar macros por campanha, não só por personagem | decisão do dono sobre o item 6 da Fase 1 |

## Frente nova: organização da tela

Pedido do dono em 2026-12-06 depois de ver a tela do mestre: o espaço está apertado. Desenho em `specs/2026-12-06-organizacao-da-tela-design.md`, em quatro passos. O passo 1 (barras juntas, ajuda recolhida, seções que recolhem) é seguro e pode ir já. Os passos 2 a 4 mexem em `MapTable.tsx` e dependem de respostas do dono. O fluxo F da Onda 2 também toca `MapTable.tsx`, então F espera o passo 2.

## Bloqueado, precisa do dono

- Mods da Roll20 (TokenMod, GroupInitiative, HealthColors, GroupCheck, TokenNameNumber): falta o dono dizer quais usa. Não implemento no escuro.
- Texto da wiki de macros da Roll20, que bloqueou o leitor.
- Mapas novos também escuros, e tipo próprio para ataque da ficha.
- Domínio de produção, URLs de redirecionamento do Supabase e variáveis na Vercel.
- Os 18 tokens sem monstro e a tabela de XP contra a fonte primária.
- Sessão de teste real com dois navegadores e um celular. Nenhuma tela das PRs 94 a 103 foi vista, então a próxima sessão do dono vale mais que mais código.
- Luz pela janela e diferença de altura ficam por último, por decisão do dono.

## Ordem de merge sugerida

G, B, C, A, I, depois E e F. Cada merge depois de migração aplicada e CI verde.

## Riscos desta onda

- Cinco migrações em dias futuros (até 20261231) mantêm o risco antigo de `supabase db push` recusar. Mais um motivo para o dono decidir renomear tudo para a data real num PR só.
- `MapTable.tsx` e `database.types.ts` continuam sendo os pontos de conflito. Por isso F e E ficam na segunda onda.
