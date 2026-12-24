# Roteiro consolidado

Data: 2026-12-03, revisado em 2026-12-04 com o Opus contra o código real e os PRs 65 a 91. Refeito depois do pedido "comece pelo básico e melhore quando todos os sistemas estiverem online".
Substitui a versão anterior deste arquivo, a ordem de `specs/2026-12-01-ideias-paridade-roll20-dndbeyond.md` e a seção 5 de `specs/2026-11-12-vtt-roadmap-design.md`. Os planos antigos continuam valendo para o que já foi feito.

## 1. Como o plano funciona agora

Duas fases, nesta ordem.

- Fase 1, o básico: cada sistema ganha o mínimo que funciona de ponta a ponta, sem enfeite. O objetivo é todos os sistemas estarem online e usáveis numa mesa real.
- Fase 2, melhorias: só começa quando a porta de saída da fase 1 estiver cumprida. Aí cada sistema é melhorado com os itens de paridade com Roll20 e D&D Beyond.

Porta de saída da fase 1, todos estes sistemas online em produção e testados por uma sessão de jogo de verdade:
1. Acesso: login Google, convite do admin, campanha, jogadores.
2. Compêndio: busca, filtros, livros importados.
3. Personagem: criar, ficha, descanso, magias, ataques, subir de nível.
4. Mesa: tabuleiro, tokens, névoa, régua, ping, presença, mapas em imagem e vídeo.
5. Combate: iniciativa, ataque contra alvo, condições, concentração.
6. Visão: modo manual e modo dinâmico.
7. Mestre: encontros, orçamento, diário, tabelas.

## 2. Regras de trabalho

- Um PR por ferramenta, com teste. Lógica pura em `app/src/lib/`, o banco é a autoridade.
- Nunca fazer merge sem o usuário pedir. Salvar e documentar tudo para os outros bots.
- Repositório privado por causa do conteúdo com direitos autorais. Sem segredos no código.
- Realtime: um canal por escopo. `postgres_changes` para estado salvo, `broadcast` e `presence` para o efêmero.
- Convite: continua só pelo admin do site, decidido pelo dono. Sem link público.
- Sem copiar texto ou arte da Roll20 ou do D&D Beyond, só a ideia do recurso.
- Norma de aventuras (decidida pelo dono em 2026-12-04): toda vez que uma aventura nova for instalada ou atualizada, (1) os tokens de monstro embutidos que ainda não existem no bestiário entram em `app/public/monster-tokens/<slug>.webp` e em `monsterTokenSlugs.json` (arte de 256x256 webp, nome pelo slug sem prefixo do pacote), e (2) o pacote `.dndmod` ou `.zip` é enviado à biblioteca em `/admin/adventures`, para outros mestres poderem instalar. Por enquanto é feito à mão, a cada aventura. A versão automática no instalador (copiar arte e publicar na biblioteca) é item futuro: precisa de migração, regras de armazenamento e autorização do dono.

## 3. Onde estamos

Em produção e mergeado:
- Dados e chat, ficha inteligente, combate, visão dinâmica, movimento com aprovação.
- Compêndio único com SRD, 5e e 5.5e, 4501 registros de livros, tokens de monstro vinculados. Os 18 tokens sem monstro continuam em `app/supabase/seed-data/books/CORRECOES.md`. Os 22 tokens novos de Phandelver (PR 86) não resolvem esses 18.
- Acesso por convite com login Google e admin do site. Criador de personagem em `/characters/new`. Hospedagem na Vercel.
- Mesa: régua, gabaritos, ping, presença, vídeo, Circle, rotação, seleção múltipla, copiar e colar, desfazer.
- Paredes, portas e janelas: desenho (79), bloqueio de movimento do jogador (84, `lib/moveWalls.ts`) e colocação livre fora da grade com ímã (88, `lib/wallPlacement.ts`). O banco também recusa o movimento do jogador contra parede (97), e a luz é bloqueada por parede e porta fechada (95).
- Combate: magia com alvo e condições com rodadas (80), ações de monstro no formato compacto do livro e prévia do ataque (91).
- Ficha: filtros e tabela de ações, topo com defesas e condições, espaços de magia por classe, macros Roll20 coladas por personagem (73).
- Mestre: diário com handouts e tabelas, mais handout ao vivo e confirmações em linha (85).
- Encontros preparados, tudo mergeado e com migração em produção: orçamento pelas fichas (94), iniciativa própria e por seleção (96 e 98), `start_adventure_encounter` (99), rascunhos próprios (100) e iniciar rascunho (101).
- Paredes: bloqueio de movimento também no banco (97) e luz bloqueada por parede e porta fechada (95).
- Fase 2 já entregue: visão avançada, com cone de luz, tom noturno e nitidez (102), e automação de magia com áreas, alvos e concentração de monstro (103).
- Documentos de desenho: encontros preparados (89), norma de aventuras (87), magia com alvo, mods e macros, paridade.

## 4. Fase 1: o que falta para a porta de saída

Tudo que era "o mínimo de cada sistema" já foi entregue, menos o item 1 abaixo, que é correção, e os encontros preparados. O resto é conferência em uso real.

Em ordem de prioridade:
1. Correção feita nesta revisão: os canais de diário (`journal-live`) e de ping e presença (`board-live`) tinham UUID aleatório no nome, então cada navegador ficava num canal próprio e o broadcast nunca chegava aos outros. Agora usam nome fixo, como o tabuleiro. Conferir com dois navegadores: esconder um handout e dar um ping.
2. FEITO. Encontros preparados entram na Fase 1, porque o dono quer uma sessão completa e o Phandelver em um clique. Desenho em `specs/2026-12-04-encontros-preparados-design.md`. Ordem sugerida: PR 1 (lógica pura do orçamento), PR 6 (lista "From adventures"), PR 7 (`start_adventure_encounter`), depois PRs 2 a 5 (rascunhos próprios). Reforços e "Duplicate as prepared" ficam na Fase 2. As oito perguntas Q1 a Q8 foram respondidas em 2026-12-04 e estão no fim do spec. Duas mudaram o desenho: o rascunho já põe os tokens escondidos no mapa, e os jogadores rolam a própria iniciativa com seleção por monstro para o mestre. As PRs 2 e 7 ainda pedem autorização do dono por tocarem em migração e função nova.
3. Confirmar o domínio de produção, as URLs de redirecionamento do Supabase e as variáveis na Vercel.
4. Conferir a instalação do Phandelver: o `monster_slug` do pacote precisa bater com o bestiário e com as artes novas.
5. Resolver os 18 tokens sem monstro.
6. Decidir se as macros coladas por personagem (PR 73) bastam para a tela de macros, ou se falta editar e salvar na campanha.
7. Tabela de XP: foi conferida só contra fontes secundárias. Falta a fonte primária, o SRD 5.2.
8. Sessão de teste real com dois navegadores e um celular, seguindo `docs/superpowers/CONFERIR.md`. Inclui conferir o raio de visão num mapa real com névoa e se as rolagens da ficha aparecem no log.

## 5. Riscos novos apontados na revisão

- O ouvinte de DELETE em `campaign_journal` não tem filtro, porque o Realtime não filtra DELETE. Todo cliente recebe os DELETE de todas as campanhas, só com o id, e recarrega a lista. É carga extra, sem vazar conteúdo.
- O bloqueio por paredes vale no cliente e no banco (97), mas `approve_token_move` não reconfere paredes. O teste é uma reta entre centros: um arrasto longo que contorna um canto é recusado, e um token grande passa por fresta menor que ele.
- Com paredes livres a visão é testada no centro da célula, então uma parede que corta a célula dá resultado grosseiro. Sem o ímã de pontas, frestas deixam a visão vazar. Muitos segmentos curtos pesam no cálculo.
- Só o mestre abre portas. Um jogador atrás de porta fechada depende dele.
- Os 22 tokens novos estão em `public/` e qualquer pessoa os baixa pela Vercel, apesar do repositório privado. Conferir a origem e os direitos da arte.
- Antigos, ainda abertos: migrações com data futura, visão dinâmica não imposta pelo banco, celular e vídeo grande no iOS, domínio de produção.

## 6. Fase 2: melhorias, depois da porta de saída

Ordem revisada. Detalhes em `specs/2026-12-03-paridade-roll20-vtt.md`.

1. Luz respeitando paredes. FEITO (PR da branch `claude/light-walls`): parede e porta fechada bloqueiam a luz, porta aberta deixa passar, sem mudança de banco. Por decisão do dono, a janela AINDA bloqueia a luz (como bloqueia cobertura); deixar a luz passar pela janela continua no item 8, e é mudar só `wallBlocksLight` em `lib/walls.ts`.
2. Automação de magia e combate. FEITO em parte (PR 103): áreas pelos gabaritos, salvaguarda por alvo e concentração de monstro. Falta rolar o dano uma vez por conjuração (função `combat_declare_cast` no banco), monstro conjurando área, cobertura e linha de visão na área.
3. Encontros, o restante (os rascunhos já existem): reforços, "Duplicate as prepared" e encontros no estilo dos drops semanais.
4. Mods e macros da Roll20, quando o dono disser quais usa. Um mod por vez como recurso nativo, sem rodar código de terceiros: TokenMod, GroupInitiative, HealthColors, GroupCheck, TokenNameNumber. Macros com execução guiada, `?{}` como formulário e `@{target|...}` como escolha de alvo. Desenho em `specs/2026-12-03-mods-e-macros-roll20-design.md`.
5. Criador e ficha melhores: QuickBuilder com padrões por classe, criação sem conta para salvar depois, copiar personagem entre campanhas, ilustrações.
6. Mapas e efeitos: pastas, faixa de mapa ativo, primeiro plano, efeitos, névoa em polígono (FEITO: ferramenta Polygon no menu Fog, a célula entra quando o centro dela está dentro da forma), desenho livre (FEITO: menu Draw para todos da mesa, tabela `map_drawings`; o jogador apaga só os próprios traços, o mestre apaga todos e pode desenhar só para si), trilha sonora (FEITO o player, os temas e a troca automática no combate, desenho em `specs/2026-12-24-trilha-sonora-design.md`; com 38 músicas CC0 no catálogo; efeitos curtos de ataques e magias em `app/public/sounds`), kit de segurança (FEITO: página Safety com linhas e véus, e botão de pausa anônimo para todos, desenho em `specs/2026-12-24-kit-de-seguranca-design.md`). Vídeo grande: avaliar bucket próprio ou R2.
7. Visão avançada. FEITO (PR 102): luz direcional, tom noturno e nitidez. Resta a luz direcional em luzes de mapa (`map_lights`), nitidez por luz e seletor de cor livre.
8. Por último, por decisão do dono em 2026-12-04, depois que tudo estiver funcionando:
   - Luz através de janela: a janela já bloqueia movimento e Blindsight, mas ainda não deixa a luz passar.
   - Diferença de altura: quem está em cima enxerga quem está embaixo, mas não o contrário. Desenho a decidir: altura por token e por região do mapa, regra assimétrica no cálculo do cliente (`vision.ts`), névoa manual como única fonte da RLS (decisão D1). Perguntas abertas: altura em níveis inteiros ou em pés, se o token voador conta como em cima, se quem está embaixo ainda enxerga a borda da região.
   - Efeitos para as magias (pedido do dono em 2026-12-06, para o fim, depois que tudo estiver rodando): efeito visual sobre o mapa ao conjurar, como área de bola de fogo, nuvem, cone e linha, ligado à magia e à área já calculada por `lib/spellArea.ts`, com duração em rodadas e fim junto da concentração. Base pronta: o Fluxo F (PR 125) criou a camada `map_overlays` com círculo, caixa, imagem, opacidade e `expires_at`. Falta o gancho da conjuração criar o overlay, escolher estilo por escola ou tipo de dano, fim por rodada de combate e gabaritos prontos. Desenho a fazer em `specs/` antes de implementar.

## 7. Perguntas abertas para o dono

1. Quais mods da Roll20 vocês usam de fato.
2. Texto da wiki de macros da Roll20, que bloqueou o leitor automático com 403.
3. Mapas novos também escuros, além de dinâmicos?
4. Ataques da ficha precisam de tipo próprio, ou "Attack" implícito basta?
5. Confirmar as recomendações adotadas na magia com alvo.

## 8. Ordem de execução

1. Fase 1, itens 2 a 7 da seção 4, um PR por ferramenta.
2. Sessão de jogo de teste com todos os sistemas, item 8, para cumprir a porta de saída.
3. Fase 2 na ordem da seção 6. Luz com paredes e automação de magia já têm a base pronta.
