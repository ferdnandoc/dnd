# Para conferir quando você voltar

Lista mantida pelo Claude. Cada linha é uma PR ou decisão que ficou para você olhar, porque deixei de parar para perguntar. Quando conferir, apague a linha ou marque como feita. Nada aqui foi mergeado sem você pedir, exceto o que está em "Já mergeado".

## PRs abertas, aguardando você

Nenhuma. Tudo o que foi aberto até agora está mergeado.

## Já mergeado, vale olhar em uso

- PR 79: paredes, portas e janelas que bloqueiam a visão. Desenhar no modo dinâmico. O movimento do jogador é bloqueado no cliente desde o PR 84 e no banco desde o PR 97. Parede e porta fechada bloqueiam a luz desde o PR 95, e a janela ainda bloqueia a luz por decisão do dono.
- PR 80: magia com alvo (ataque e salvaguarda contra monstro, mestre confirma dano, condição com rodadas). Testar de ponta a ponta com dois navegadores. Sem área, sem vários alvos, sem concentração de monstro.
- PR 65: mapas novos nascem no modo dinâmico. A luz ambiente continua "bright", então o raio só aparece com mapa escuro ou com luz e visão no escuro configuradas.
- PR 66 e 75: sorteio, nomes sugeridos e cartões no criador. Não vi na tela.
- PR 67 e 77: filtros e tabela única de ações. Não vi na tela.
- PR 76: topo da ficha e espaços de magia por classe. Testar o botão "Use class table" e o botão após subir de nível. Cavaleiro Místico e Trapaceiro Arcano só pelo nome exato da classe.
- PR 78: seleção múltipla, copiar, colar, desfazer e apagar tokens. Tempo real pode sobrescrever tokens do grupo durante o arrasto.
- PR 71: rotação do token e cone de visão. Testar E com a roda e campo de visão 120 em mapa escuro.
- PR 72: tabela de XP conferida contra fontes secundárias, não contra o livro impresso. Nenhum número mudou.
- PR 73: macros da Roll20 na ficha. Colar uma macro real. Só por personagem, sem editar.
- PR 74: páginas de erro e job pgTAP no CI. O pgTAP já pegou erros em dois testes.

## Mergeado nesta rodada, nada visto na tela

Migrações já aplicadas em produção: 160000 paredes bloqueiam movimento, 170000 iniciativa própria, 180000 iniciar encontro de aventura, 190000 e 200000 encontros preparados, 210000 concentração de monstro, 220000 opções de visão.

- PR 94 a 99: orçamento de encontro pelas fichas, lista "From adventures" com botão Start (esconde os tokens, o mestre revela), iniciativa em que o jogador rola a própria e o mestre escolhe quem rola, luz bloqueada por parede e porta fechada, paredes que impedem o movimento no banco. Testar com dois navegadores.
- PR 100 e 101: rascunhos de encontro no painel da aba Table. Os tokens ficam escondidos na camada do mestre até ele revelar. Iniciar o rascunho põe só esses tokens e os jogadores no combate. Testar: criar rascunho, ver os tokens escondidos no mapa, iniciar, rolar iniciativa. Conferir também que "Build encounter" comum não puxa tokens de rascunho.
- PR 102: cone de luz, tom da visão noturna e nitidez da borda, três seletores no painel de visão do token. O cone segue a rotação do token. Não vi o visual: conferir o `mix-blend-mode` do tom e o desempenho em mapa grande.
- PR 103: área de magia lista os alvos com caixas marcadas, uma conjuração por alvo, e teste de Constituição de concentração depois do dano. Pendências: o dano é rolado por alvo, e a regra pede uma rolagem por conjuração, o que exige uma função nova no banco. Monstro conjurando área não está coberto. Sem cobertura nem linha de visão na área. O teste do monstro usa `Math.random` no cliente do mestre.

## Para conferir no navegador (PR 85 e correção dos canais)

- Handout ao vivo: com mestre e jogador em dois navegadores, mostrar, esconder, criar e apagar um handout e ver a lista do jogador mudar sem recarregar. Esconder é o caso difícil, pois o banco não entrega ao jogador a linha que deixou de ser visível; por isso o mestre também avisa por broadcast.
- Ping e presença: com dois navegadores no mesmo mapa, dar um ping e ver o outro receber, e ver os dois na lista de presentes. Antes da correção cada navegador ficava num canal próprio.
- Confirmações em linha: apagar handout, apagar tabela, "Clear log" do chat e apagar tokens (tecla Delete) mostram o aviso em linha, com foco em Cancel e Esc cancelando, no lugar da janela do navegador.

## Riscos apontados pelo Opus, ainda abertos

- Migrações com data futura, até 20261231. `supabase migration new` gera versões anteriores e `db push` pode recusar.
- A visão dinâmica não é imposta pelo banco: o jogador pode consultar tokens no escuro.
- Falta testar no celular, em vídeo grande no iOS e após queda de rede.
- Domínio de produção e URLs de redirecionamento do Supabase ainda não confirmados.

## Decisões em aberto

1. Ataques da ficha entram na tabela de ações como "Attack" sem campo próprio. Basta, ou querem tipo por ataque?
2. Mapas novos nascerem escuros, além de dinâmicos?
3. Quais mods da Roll20 vocês usam, para virarem recursos nativos.
4. Magia com alvo adotou as recomendações do desenho. Confirmar ou mudar.
5. Texto da wiki de macros da Roll20, que bloqueou o leitor automático.
