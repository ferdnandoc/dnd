# Para conferir quando você voltar

Lista mantida pelo Claude. Cada linha é uma PR ou decisão que ficou para você olhar, porque deixei de parar para perguntar. Quando conferir, apague a linha ou marque como feita. Nada aqui foi mergeado sem você pedir, exceto o que está em "Já mergeado".

## Roteiro de teste

Tudo o que está abaixo como "nada visto na tela" foi reunido em `roteiro-de-teste.md`, em seis sessões com checklist. Comece por lá. Em 2026-12-08 conferi no Supabase: todas as migrações do repositório, até `20270102120000_combat_health_bands_six`, estão aplicadas em produção.

## Formato completo de aventuras (2026-12-24)

O pacote de aventura agora leva paredes, portas, janelas, luzes, luz de token, luz ambiente e tema de som. O guia para criar uma aventura com qualquer modelo está em `docs/adventure-templates/GUIA-PARA-MODELOS.md`, com um exemplo completo em `docs/adventure-templates/exemplo-completo/`. Visto no navegador com mestre e jogador, em Supabase local.

- [x] A migração `20270103160000_adventure_walls_lights.sql` está em produção desde 2026-12-24.
- [ ] Instalar o exemplo "A Mina do Eco" numa campanha sua e ver se as anotações e os pinos servem na mesa.

## Teste no navegador de 2026-12-23 (PR 152, mergeado)

O Claude fez as sessões A (mesa e tempo real), D (ataques e magias) e E (ficha e criador) do roteiro no Chromium, com mestre e jogador lado a lado e um Supabase local. Produção não foi tocada. O item a item está marcado em `roteiro-de-teste.md`; as seções abaixo que diziam "nada visto na tela" e foram cobertas agora dizem "visto em 2026-12-23".

Defeitos corrigidos:

- Aviso "The table is on X. Go there" nunca chegava ao vivo: a faixa escutava `map_folders`, que não estava publicada, e o Realtime recusava o canal inteiro.
- O botão "Delete" do aviso sobre o mapa não apagava os tokens: o mapa capturava o clique.
- Nenhuma magia do catálogo tinha área: bola de fogo saía num alvo só, e o mestre não achava magias em "Cast an area spell". A área agora é lida do texto da magia.
- Magias de personagem importado do criador chegavam sem ataque, dano nem salvaguarda.
- "Add selected token" às vezes punha o monstro no combate sem PV e sem CA.
- No Table log, o dano aparecia às vezes antes do ataque.
- "Roll all" pedia confirmação para trocar valores que ainda não existiam.
- A lista de ações mostra o dado do truque no nível do personagem.
- Ajustes de tela: seta por cima do texto em seletores, espaço no aviso de rascunho, ponto de perícia desalinhado.
- Dados: Shortsword causa dano perfurante, e dois "Holy Symbol" perderam um parêntese sobrando.

Depende de você:

- [x] As migrações `20270103120000_map_folders_realtime.sql` e `20270103130000_table_log_order.sql` estão em produção desde 2026-12-23.
- [x] Shortsword e Holy Symbol corrigidos em produção em 2026-12-23. As descrições completas dos itens foram limpas em `app/supabase/seed-data/items.json` e levadas para produção pelo Claude.
- [ ] Sessões B (visão, luz e paredes), C (encontros e iniciativa) e F (celular, rede e produção): ficam para a versão final do app, por decisão sua.
- [ ] As partes que não vi estão nas notas de A9, A10, D10 e D13.

## Kit de segurança (2026-12-24, aguardando você)

Visto no navegador com mestre no computador e jogador no computador e no celular.

- [x] Migração `20270103180000_campaign_safety.sql` aplicada em produção em 2026-12-24.
- [ ] Usar o botão "Pause game" numa sessão real.

## Trilha sonora (2026-12-24, aguardando você)

O botão Music fica no topo do mapa e, nas outras páginas da campanha, no canto de baixo. Visto no navegador com mestre e jogador.

- [x] As migrações `20270103170000_soundtrack.sql` e `20270103190000_soundtrack_catalog.sql` estão em produção desde 2026-12-24. A primeira cria o bucket privado `soundtrack` e recria `start_adventure_encounter`.
- [ ] Aplicar em produção a migração `20270103210000_soundtrack_never_stops.sql` antes do merge: nova duração de 12 músicas que perderam o silêncio do fim, e repetição sempre ligada na troca automática.
- [ ] Ouvir as 38 músicas do catálogo e dizer quais não combinam com o tema: ninguém as ouviu ainda.
- [ ] Ouvir os 33 efeitos de ataques e magias e dizer quais trocar: escolhidos pelo nome, ninguém os ouviu ainda.
- [ ] Ouvir numa sessão real, com jogadores em casas diferentes, e no iPhone (o volume pelo app não funciona no iOS, só o botão de silenciar).

## Magias em cubo com ponto no mapa, visto no navegador em 2026-12-23 (aguardando você)

Decisão sua: em Web, Slow, Hypnotic Pattern, Faerie Fire e outros cubos lançados à distância, quem conjura escolhe o ponto no mapa. Sem migração.

- Jogador: na magia, "Choose the point on the map" mostra o cubo sob o ponteiro; o clique fixa e marca quem está dentro. "Move the cube" troca o ponto, Esc cancela. Só quem conjura vê o cubo.
- Mestre: o mesmo em "Cast an area spell", no painel do monstro.
- Cubo de lado par (20 ft são 4 casas): a casa clicada é a do meio, em cima à esquerda.
- Fora do alcance a tela avisa, mas não impede. Paredes cortam o efeito a partir do centro do cubo.
- Slow marca todos no cubo; o limite de seis criaturas fica com a mesa.
- Web deixou de rolar 2d4 de fogo ao ser lançada: esse dano é só da teia em chamas. Quem já tem Web na ficha com a rolagem salva mantém a antiga até editar.
- Thunderwave dos livros importados, com alcance impresso "15 feet", voltou a sair do conjurador em área.
- As dicas de "clique numa casa" (tokens, luzes, efeitos) voltaram a aparecer para o mestre sem abrir a ajuda.
- [ ] Falta ver no celular, com toque.

## Já mergeado, vale olhar em uso

- PR 79: paredes, portas e janelas que bloqueiam a visão. Desenhar no modo dinâmico. O movimento do jogador é bloqueado no cliente desde o PR 84 e no banco desde o PR 97. Parede e porta fechada bloqueiam a luz desde o PR 95, e a janela ainda bloqueia a luz por decisão do dono.
- PR 80: magia com alvo (ataque e salvaguarda contra monstro, mestre confirma dano, condição com rodadas). Testar de ponta a ponta com dois navegadores. Sem área, sem vários alvos, sem concentração de monstro.
- PR 65: mapas novos nascem no modo dinâmico. A luz ambiente continua "bright", então o raio só aparece com mapa escuro ou com luz e visão no escuro configuradas.
- PR 66 e 75: sorteio, nomes sugeridos e cartões no criador. Visto em 2026-12-23.
- PR 67 e 77: filtros e tabela única de ações. Visto em 2026-12-23.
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
- Fluxo I (luz em luzes de mapa): cone, direção e nitidez por luz no painel Lights (selects Cone, Direction e Edge ao colocar, e dentro de cada luz da lista), e seletor de cor livre para o tom da visão noturna do token. Não vi o visual. Conferir: o cone da luz de mapa com parede no caminho, o desempenho em mapa grande com várias luzes em cone, e a nitidez, que é uma média das luzes aplicada a toda a camada de luz (um só filtro de desfoque), não por luz. A luz em si não tem cor, só a visão noturna.
- PR 103: área de magia lista os alvos com caixas marcadas, uma conjuração por alvo, e teste de Constituição de concentração depois do dano. Pendências: o dano é rolado por alvo, e a regra pede uma rolagem por conjuração, o que exige uma função nova no banco. Monstro conjurando área não está coberto. Sem cobertura nem linha de visão na área. O teste do monstro usa `Math.random` no cliente do mestre.

- Fase 2, fluxo B (dano de área rolado uma vez): migração `20261231230000_combat_declare_cast.sql` (aplicada em produção, rollback no cabeçalho). Magia de área ou com vários alvos que salva ou acerta sozinha usa `combat_declare_cast`: um rolar de dano, uma carta por alvo, cada uma com a própria salvaguarda. Alvo único, ataque com rolagem e projéteis seguem pelo caminho antigo. Conferir com dois navegadores: bola de fogo em 3 monstros mostra o mesmo dano nas 3 cartas; um monstro escondido faz a carta dele ir só para o mestre e o dado também; o teste de concentração continua aparecendo depois do dano. Não visto na tela.
## Fluxo G, endurecimento (mergeado, migração 250000 aplicada em produção), nada visto na tela

- Aprovar pedido de movimento que cruza parede agora deixa o pedido "stale" e o token parado. Conferir se é isso que você quer, pois antes o mestre podia aprovar.
- Iniciativa própria: o banco recusa bônus diferente da ficha e total fora de d20 mais bônus. A face do d20 ainda vem do cliente.
- Tokens de monstro: 253 arquivos em `public/` baixáveis por qualquer pessoa. Decidir origem, direitos e opção em `specs/2026-12-06-fluxo-g-endurecimento.md`.

## Automação de ataques e magias (PRs 106 a 114), visto em 2026-12-23

Migrações já aplicadas em produção: 270000 carta que acerta sozinha, 280000 cura e PV temporário, 290000 dano recorrente.

- PR 106 (R0): auditoria de cobertura. Rodar `cd app && npx tsx scripts/audit-automation.ts` e ler `docs/superpowers/auditoria-automacao.md`. O banco de produção com 650 magias não foi auditado.
- PR 107 (R6): botões "(two hands)" e "(thrown)" nos ataques de arma da ficha. Decisões abertas: crítico no 19, dano extra por característica como Sneak Attack, ataques manuais da ficha sempre corpo a corpo.
- PR 108 (R3): truques crescem por nível do personagem (5, 11 e 17). A lista de ações passou a mostrar o dado do nível em 2026-12-23.
- PR 109 (R1): botão de Multiattack no statblock do monstro. Hidra, kraken e planetar não geram sequência.
- PR 110 (R8): seletor "Attack source" no painel de resolução, só para o mestre. Resistência a "nonmagical" com origem desconhecida deixou de ser aplicada em silêncio. Decisão aberta: resistência mais vulnerabilidade hoje divide e depois dobra arredondando para baixo (7 vira 6), e a regra literal é cancelar.
- PR 111 (R2): Mísseis Mágicos, Raios Ardentes e Rajada Mística com uma carta por projétil. Testar com dois navegadores.
- PR 112 (R7): ajustes nos leitores de texto de magia e de ação de monstro, com correções por magia. Ficaram de fora 16 ataques de dano fixo e a escolha do tipo de dano.
- PR 113 (R4): magia de cura e PV temporário, e ações de monstro que curam. Um jogador só aplica cura em si mesmo, para curar outro o mestre aplica pelo painel. Testar o fluxo de rolar e aplicar.
- PR 114 (R5): dano recorrente. Testar o painel "Recurring damage due" no tracker, o formulário de efeito, a carta `recurring` e a lista do jogador. Fim do efeito por salvaguarda e entrada em área são manuais.
- Decisão aberta: tabela `automation_overrides` no banco, no lugar das correções em código.

## Para conferir no navegador (PR 85 e correção dos canais)

- Handout ao vivo: com mestre e jogador em dois navegadores, mostrar, esconder, criar e apagar um handout e ver a lista do jogador mudar sem recarregar. Esconder é o caso difícil, pois o banco não entrega ao jogador a linha que deixou de ser visível; por isso o mestre também avisa por broadcast.
- Ping e presença: com dois navegadores no mesmo mapa, dar um ping e ver o outro receber, e ver os dois na lista de presentes. Antes da correção cada navegador ficava num canal próprio.
- Confirmações em linha: apagar handout, apagar tabela, "Clear log" do chat e apagar tokens (tecla Delete) mostram o aviso em linha, com foco em Cancel e Esc cancelando, no lugar da janela do navegador.

## Riscos apontados pelo Opus, ainda abertos

- Migrações com data futura (até 20270102). Tratado em 2026-12-08: `npm run migration:new` gera sempre uma versão depois da última, um teste barra versões repetidas e `app/supabase/MIGRATIONS.md` explica como aplicar em produção sem o histórico divergir. Falta rodar `app/supabase/maintenance/2026-12-08-align-migration-history.sql` em produção, com a sua autorização.
- A visão dinâmica não é imposta pelo banco: o jogador pode consultar tokens no escuro. Aceito pela decisão D1 (a névoa manual é a única fonte da RLS); impor a visão no banco exigiria calcular linha de visão no servidor.
- Falta testar no celular, em vídeo grande no iOS e após queda de rede.
- Domínio de produção e URLs de redirecionamento do Supabase ainda não confirmados.

## Decisões em aberto

1. Ataques da ficha entram na tabela de ações como "Attack" sem campo próprio. Basta, ou querem tipo por ataque?
2. Mapas novos nascerem escuros, além de dinâmicos?
3. Quais mods da Roll20 vocês usam, para virarem recursos nativos.
4. Magia com alvo adotou as recomendações do desenho. Confirmar ou mudar.
5. Texto da wiki de macros da Roll20, que bloqueou o leitor automático.

## Fase 2, fluxo F: pastas de mapas, mapa ativo, primeiro plano e efeitos (mergeado, migração 310000 aplicada em produção), visto em 2026-12-23

Migração `20261231310000_map_folders_overlays.sql` (aplicada em produção, rollback no cabeçalho) e teste `map_folders_overlays.test.sql`, que só roda no CI.

- Pastas: na página da campanha, o mestre cria, renomeia e apaga pastas e move cada mapa por um seletor. Apagar a pasta não apaga mapas, eles voltam para "No folder". O jogador vê só mapas exibidos e só as pastas que tenham ao menos um deles. Conferir com dois navegadores que o nome de uma pasta só com mapas escondidos não aparece para o jogador.
- Mapa ativo: faixa de abas acima do mapa (`MapStrip`). O mestre usa "Make active" na lista da campanha ou "Make this the active map" na faixa, e isso também exibe o mapa aos jogadores. O jogador vê um aviso "The table is on X. Go there", a tela dele nunca troca sozinha. Conferir a troca ao vivo e o ponto verde na aba ativa. Com um único mapa o jogador não vê faixa nenhuma.
- Primeiro plano e efeitos: painel "Overlays" na aba Table, só do mestre, fechado por padrão. Camada "Foreground" fica acima dos tokens, "Effect" abaixo. Formas: círculo, caixa ou imagem PNG/JPG. Novos nascem escondidos dos jogadores (contorno laranja tracejado para o mestre). Conferir: mostrar e esconder ao vivo para o jogador, "Place on map" (clique no centro desejado), opacidade, cor, rotação e fim automático do efeito em 1 minuto. Efeito e primeiro plano ficam acima da névoa e do tom de visão, então o mestre decide o que mostrar. O primeiro plano não captura cliques, os tokens continuam arrastáveis.
- Limites conhecidos: imagem de primeiro plano vai para o bucket público `maps` (caminho com UUID, mesma exposição de um mapa escondido). Apagar um mapa não apaga os arquivos de primeiro plano dele. Sem arrastar nem redimensionar com o mouse, só números. Sem confirmação em linha ao remover um overlay. Pasta e faixa não reorganizam a ordem dos mapas, a ordem é a das pastas e depois a criação.
## Fluxo E, ficha e criador (migração 300000 aplicada em produção), visto em 2026-12-23

- Copiar personagem entre campanhas: na ficha da campanha, o dono vê "Copy to another campaign" (só aparece se ele é membro de outra campanha). Conferir: a cópia aparece na campanha de destino com os itens, magias, espaços e macros; começa com PV cheios, sem condição, sem concentração e sem espaços gastos; a original não muda; o mestre não vê o botão em ficha de jogador. Decisão aberta: a cópia começa "descansada". Se preferir manter o PV atual, é uma linha na função.
- Padrões por classe no criador: botão "Quick build: fill the next steps" na etapa Class (depois de escolher antecedente e classe) e "Use suggested ..." nas etapas Abilities, Skills, Spells e Equipment. Conferir se as escolhas fazem sentido para cada classe (vetor padrão, bônus do antecedente, perícias, equipamento com itens e magias iniciais) e se tudo continua editável. Classe digitada ("Other...") usa só os dados dela. Tabelas em `lib/creator/classDefaults.ts`.
- Rascunho local do criador: criar metade de um personagem, recarregar a página e ver o aviso "Resume draft". Testar também "Discard draft", salvar (o rascunho some) e outro usuário no mesmo navegador (não vê o rascunho). Criar sem conta de verdade não foi feito: leia `specs/2026-12-06-fluxo-e-criar-sem-conta.md` e decida a opção.
## Área com paredes, cobertura e monstro conjurador (fluxo C), visto em parte em 2026-12-23 (falta a cobertura do mestre)

- Parede, porta fechada e janela cortam a área de magia: quem está atrás não vem marcado na lista ("behind a wall"). Jogador não consegue marcar de volta, o mestre consegue.
- Cobertura parcial (1 ou 2 cantos escondidos: meia, +2; 3 ou 4: três quartos, +5) só aparece para o mestre, na lista do monstro e no painel da salvaguarda de Destreza. É sugestão: nada é somado sozinho. A etiqueta viaja em `reasons` da carta e é escondida da mesa.
- O mestre conjura área com monstro: ações de salvaguarda com área no statblock (sopro, cone, linha) e "Cast an area spell" no painel do combatente (busca magia com área e salvaguarda, CD do texto de Spellcasting ou 13). Testar com dois navegadores e uma parede no meio.
- Limites: criaturas e móveis não são obstáculo, só paredes. Sem migração: o servidor ainda rola o dano por alvo (o fluxo B corrige) e não soma cobertura ao teste do monstro, por isso é só texto para o mestre.


## Decisões do dono implementadas (fluxo D, nada visto na tela)

- Crítico a partir de N: na edição da ficha, seção Attacks, o campo "Critical hit from" (15 a 20, padrão 20). Com 19, atacar até acertar um 19 natural e ver "Critical hit" no cartão, com a linha "Critical hit on 19-20" e o dano com dados dobrados. Um 19 que erra a CA não é crítico. Depende da migração `20261231320000_crit_min.sql`, que deve ser aplicada antes do código; sem ela, fichas com 20 seguem normais e fichas com 19 recebem erro ao atacar.
- Dano extra por característica: na edição, marcar "Extra damage of a feature" numa entrada de Attacks (ex.: Sneak Attack, 3d6, piercing). Na ficha de jogo ela some da lista de ataques. No combate, no painel "Attack with ...", aparece "Add to the next attack:" com um botão por característica. Ligado, o dano extra entra no próximo ataque que acertar (dados dobrados em crítico) e o cartão mostra "Plus Sneak Attack". O botão se desliga depois do ataque. Atenção: o jogador escolhe antes de rolar, não depois de ver o acerto, porque o servidor só rola dano no acerto.
- Resistência mais vulnerabilidade: alvo com os dois ao mesmo tipo, dano 7 vira 6 (metade para baixo, depois dobro); 1 vira 0.
- Ataque de monstro com dano fixo (ex.: "Hit: 1 piercing damage", Awakened Shrub): o ataque com alvo mostra o 1 como dano, sem dado, e a resistência aplica normalmente (1 de fogo contra resistência vira 0). O botão sem alvo rola o valor fixo no chat.
- Imagens de monstros fora de `public/`: abrir um mapa com token de monstro (ex.: Beholder) logado e ver a arte; abrir `/monster-token/beholder` deslogado deve mandar ao login; o endereço antigo `/monster-tokens/beholder.webp` deve dar 404. Conferir também em produção (Vercel) que as imagens saem, pois dependem de `outputFileTracingIncludes`.

## Organização da tela, passo 1 (ganhos rápidos, sem migração), visto em parte em 2026-12-23 (barra única, "?", Setup tools e seções)

Só CSS e estado de interface. Conferir como mestre, num mapa com combate:

- Barra única acima do mapa: "Map visible to players" com Hide/Show e, na mesma linha, "Players move freely" com "Require approval". Acima do mapa sobra uma faixa de controles em vez de duas. Com pedidos de movimento pendentes, Approve, Decline e a lista "All N" continuam funcionando (A, D e Shift+A também), e a lista abre logo abaixo da barra inteira.
- Botão "?" (fecha por padrão, abre com Enter ou Espaço, anuncia aria-expanded): no painel Walls, em Overlays, em Combat (texto "No combat yet..."), no aviso "Nothing revealed yet" (antes "Players see nothing until you reveal an area.") e na linha de dica da barra de ferramentas (antes "Fog is on: players only see the cells you reveal."). Dicas ativas, como "Click the second point" ou a prévia de visão, continuam aparecendo sozinhas.
- Combate já começado: os botões de preparação (Add selected, Build encounter e a rolagem parcial de iniciativa) somem atrás de uma linha "Setup tools", e os painéis "My encounters" e "Prepared encounters" começam fechados. Antes do combate (rodada 0) tudo aparece como antes. Decidir se faltou algo recolhido que você usa durante a luta.
- Seções do painel lateral com cabeçalho que recolhe: Walls, Overlays, Combat (ou Round N), Scene notes, My encounters e Prepared encounters. Recarregar a página lembra cada uma (localStorage, chave por seção). Combate e Walls abrem por padrão. Se o estado salvo atrapalhar, apagar as chaves "dnd.side.*" do navegador.
- Limites: as seções Vision, Lights, Token e Map settings ainda não recolhem desse jeito. A coluna de ferramentas à esquerda e o chat recolhível vêm nos passos 2 e 3.

## Organização da tela, passo 2 (trilho de ferramentas), nada visto na tela

As faixas de ferramentas acima do mapa viraram um trilho vertical à esquerda do mapa. Só layout, sem migração e sem mudar o comportamento de nenhuma ferramenta. Não foi possível abrir a mesa em navegador (sem login nem Supabase aqui), então conferir tudo como mestre num mapa Dynamic com combate, e depois como jogador:

- Acima do mapa sobra uma linha fina: ponto "Live", quem está online, a dica do modo ativo (ex.: "Click the second point"), o "?" de ajuda e o botão Stop. A altura da linha é fixa, o mapa não deve pular ao ligar um modo.
- Trilho do mestre, de cima para baixo: Select, Fog, Combat, Measure, Vision, Grid, Walls, Overlays, e Zoom (+, -, Fit) embaixo. Jogador vê só Select, Measure e Zoom.
- Select desliga qualquer modo (igual a Esc e ao Stop). Fica marcado quando nada está ativo.
- Fog abre um submenu ao lado: chave Fog On/Off, Reveal area, Hide area, Brush, Circle, Reveal all, Hide all, Undo. Reveal all e Hide all continuam perguntando na linha de cima (Reveal/Hide e Cancel); Esc cancela e o foco volta ao botão Fog. O botão Fog fica laranja (ember) enquanto Reveal ou Hide area está ativo.
- Measure abre Ruler, Ping, Cone, Sphere, Line, Cube e o campo Size. Escolher um molde mantém o submenu aberto para ajustar o tamanho; Ruler e Ping devolvem o mapa.
- Vision abre View as, Preview vision, Show lighting, Lights e a contagem de tokens com visão. Em mapa Manual mostra o Lights desabilitado e o texto de como ligar o Dynamic.
- Grid é um botão direto (Calibrate grid), marcado enquanto calibra.
- Combat, Walls e Overlays não têm submenu: abrem a seção correspondente do painel lateral (mesmo estado lembrado em "dnd.side.combat", "dnd.side.walls" e "dnd.side.overlays"), rolam até ela e põem o foco no cabeçalho. Se a seção não existe na tela (ex.: Walls num mapa Manual, ou aba sem o tracker), aparece uma frase curta na linha de cima.
- Os submenus fecham ao clicar fora e com Esc (o foco volta ao botão do trilho). Com um submenu aberto, o primeiro Esc só fecha o submenu; o segundo para a ferramenta ativa.
- Recolher: o botão « no topo do trilho esconde os nomes e deixa só os ícones; » traz de volta. A escolha é lembrada em "dnd.rail.collapsed". Abaixo de md o trilho mostra só ícones, sempre.
- Teclado: o trilho é uma barra de ferramentas vertical (Tab entra, setas cima e baixo, Home e End movem). Nenhum atalho novo foi criado; E, Delete, A, D, Shift+A e Esc seguem como estavam. O único atalho que aparece nas dicas é Esc.
- Limites: Walls e Overlays não foram movidos para submenus (as ferramentas são grandes e carregam estado do mapa), só ganharam um botão no trilho que abre a seção existente. O tracker de combate continua no painel lateral (passo 3). Ícones são desenhos simples feitos à mão, sem biblioteca; vale dizer se algum não se entende. O celular não foi tratado: o trilho vira uma coluna de ícones e o mapa ao lado pode ficar estreito. Se o estado salvo atrapalhar, apagar "dnd.rail.collapsed" do navegador.

## Confirmação do mestre no log e rolagem pública, visto em 2026-12-23

Antes de mesclar o código: aplicar em produção a migração 20270102130000_combat_attack_publish (função `combat_attack_publish`). Sem ela, "Make roll public" dá erro. Depois de aplicar, conferir com `list_migrations` que a versão é a do arquivo (ver `app/supabase/MIGRATIONS.md`). O pgTAP `combat_attack_publish.test.sql` roda no CI.

- Mestre, com combate ativo no mapa: no Table log, o cartão de ataque ganha os mesmos controles da seção Combat (rolar o teste de resistência, cobertura, o painel de confirmação, aplicar condição, "Save succeeded: end ..."). Confirmar em um lugar atualiza o outro. Sem combate ativo, ou fora da tela do mapa (página da campanha, ficha), o cartão fica como antes, sem botões.
- Jogador não vê nada novo no log.
- Cartão secreto (tag "GM roll (only you see this)"): no painel de confirmação aparece a caixa "Make this roll public" (desmarcada) com a nota de que revela os nomes. Marcada, ao aplicar, o cartão e as rolagens de ataque e dano viram públicos: o jogador vê o cartão e as rolagens aparecerem na hora, e a tag some para o mestre.
- Cartão secreto já confirmado: o resumo "GM only: applied ..." ganha o botão "Make roll public" que faz o mesmo depois.
- A rolagem do teste de resistência de magia continua só do mestre (não é revelada).
- Em magia de área (um cartão por alvo), as rolagens de dano são compartilhadas entre os cartões: tornar um cartão público revela essas rolagens de dano, mesmo que os outros cartões do mesmo lançamento continuem secretos.
- Um jogador chamar a função direto recebe erro e nada muda (coberto no pgTAP).
## Tokens de monstro no compêndio, nada visto na tela

Miniatura redonda (32 px) antes do nome de cada monstro na lista do compêndio, e token maior (112 px na página, 80 px no painel da mesa) ao lado do nome no detalhe do monstro. Só front, sem migração. Não foi possível abrir o app em navegador aqui, então conferir como membro da campanha:

- Lista de monstros: cada linha tem um círculo de 32 px antes do nome. Monstro sem arte mostra um círculo neutro vazio (o espaço é reservado só em listas de monstros, o texto não pula). Itens, magias e outras categorias não mudaram.
- Detalhe de monstro com arte (ex.: Beholder): token redondo ao lado do título, com os botões de ação alinhados à direita. Sem arte, o cabeçalho fica como antes.
- Monstros de livros importados (slug com prefixo como bk_ ou phb24_) devem achar a arte pelo nome sem prefixo. Nenhuma requisição de imagem deve dar 404 (aba Network).
- Painel do compêndio na mesa: o token do detalhe é menor (80 px). Conferir se não aperta o título em painel estreito.
- A busca da imagem fica em uma função só por categoria (src/lib/compendium/entryImage.ts); itens e outros tipos entram ali no futuro sem mexer na tela.
## Lista de alvos por proximidade, visto em 2026-12-23

A lista "Target" do ataque (e as listas de alvos de magias, magias de área, dardos e cura) agora vem ordenada: personagens de jogadores primeiro, depois monstros e NPCs, e em cada grupo do mais perto ao mais longe de quem ataca. Empate desempata pelo nome. Cada opção mostra a distância, por exemplo "Bandit B - 10 ft". Não foi possível abrir a mesa em navegador aqui, então conferir com dois navegadores (mestre e jogador) num mapa com tokens:

- Como mestre, escolher um token e abrir Attack: a lista deve mostrar os jogadores primeiro, depois os monstros, cada grupo do mais perto ao mais longe. Mover um token alvo e reabrir: a ordem e os "ft" mudam. Adjacente (inclusive na diagonal) = 5 ft.
- Criatura grande (2x2): a distância conta a partir da borda do token, então encostada nele = 5 ft.
- Token que não está no mapa: vai para o fim do seu grupo, sem distância. Se o próprio atacante não está no mapa, não aparece distância e cada grupo fica em ordem alfabética (jogadores primeiro).
- Como jogador (outro navegador): a lista continua só com monstros e NPCs (quem pode ser alvo não mudou), na mesma ordem por distância.
- Magias de área, dardos e cura: as caixas de marcar e os seletores seguem a mesma ordem. Na cura a ordem vale mas a distância não é escrita.
- Limite: o seletor de alvo de efeitos recorrentes (RecurringDamage) não foi alterado, pois não é escolha de alvo de ataque.

## Criador em quadros com retrato, visto em 2026-12-23

O criador de personagem (`/characters/new`) trocou as listas de escolha por uma grade de quadros com retrato, ganhou um painel lateral e uma barra de etapas presa ao pé da janela. Só front, sem migração. Verificado aqui apenas com dados de teste (a rota exige login); conferir logado, com o compêndio de verdade:

- Etapas Species, Background e Class: grade de quadros no lugar da lista. A coluna de etapas à esquerda sumiu e o conteúdo usa a largura toda. As outras etapas (atributos, perícias, magias, equipamento, nome) estão iguais, só mais largas.
- Filtro de edição (SRD, 5e, 5.5e): trocar a edição muda os quadros mostrados. Um nome já escolhido continua escolhido mesmo se a edição mudar depois. A escolha fica guardada ao recarregar a página.
- Filtro por livro: marcar um ou mais livros mostra só o que vem deles; sem nenhum marcado mostra todos. Uma etapa ignora livros que não têm nada dela. A escolha também fica guardada ao recarregar.
- Quadro "Custom": sempre o primeiro da grade. Ao escolher, aparece a caixa de nome e o formulário manual (velocidade, dado de vida, etc.) como antes. Digitar um nome e continuar deve funcionar como o "Other..." de antes.
- Busca: digitar um texto sem resultado mostra o quadro Custom e a frase "Nothing matches". Se uma opção já escolhida some por causa dos filtros ou da busca, o painel lateral diz "Hidden by the filters" e a escolha é mantida.
- Botão de rolar ("Roll a random class" e equivalentes): escolhe um quadro ao acaso entre os visíveis na grade, respeitando edição, livros e busca. Se a grade está vazia, o botão fica desativado.
- Sugestões "Where to start?" no painel: cada frase mostra botões com nomes de opções. Um nome que não está na lista filtrada (outra edição, por exemplo) simplesmente não aparece. Clicar no nome escolhe a opção.
- Painel lateral: sem escolha mostra a introdução da etapa e as sugestões; com escolha mostra o detalhe (retrato, números e características). Em tela estreita (uns 390 px) o painel vai para baixo da grade, e a grade passa a 3 colunas ou menos.
- Barra de etapas, em todas as etapas: presa ao pé da janela, com Cancel, Previous e Next: nome da próxima. As etapas são pílulas: a atual mostra o nome, as outras o número, "!" onde a etapa está liberada mas falta algo, marca de feito nas completas; etapa travada fica apagada e não abre. Next sem completar a etapa mostra o que falta ("Choose a class to continue."). Na etapa Review o Next vira "Save character". A barra não cobre o conteúdo: rolar até o fim da página deve deixar tudo acessível. Em 390 px as pílulas rolam na horizontal e a página não ganha rolagem lateral. Tab alcança todas as pílulas com foco visível.
- Rascunho antigo: quem tinha um rascunho salvo no navegador antes desta mudança vê o aviso "You have an unsaved character", e "Resume draft" restaura espécie, antecedente, classe (inclusive as personalizadas, com o nome e os números) e volta para a primeira etapa. "Discard draft" apaga.
- Retratos: pasta `app/public/creator-art/<categoria>/<nome>.webp`, com categoria `class`, `species` ou `background`, nome do compêndio sem prefixo de livro e sem `-2014` (`bk_elf` vira `elf`). Tamanho sugerido 480x600, webp, uns 80 KB. Depois de colocar imagens na pasta, rodar `npm run creator-art:index` (em `app/`) para atualizar `creator-art.json` e commitar as imagens junto com a lista; um teste falha se a lista e a pasta divergirem. Os prompts sugeridos, um por classe e espécie, estão em `docs/creator-art-prompts.md`. Sem a imagem o quadro mostra uma silhueta neutra, e nenhuma requisição a `/creator-art/` deve dar 404 (aba Network).

## Tokens do compêndio e retratos do criador (pasta do Drive), nada visto na tela

3002 tokens (todas as categorias com arte: magias, itens, talentos, classes, subclasses, espécies, antecedentes, divindades e as demais) e 143 retratos do criador (13 classes, 44 espécies, 86 antecedentes).

- Compêndio, qualquer categoria com arte (ex.: Spells, Items, Feats): cada linha tem a miniatura redonda de 32 px; o detalhe mostra o token maior ao lado do título.
- Categorias sem arte (Conditions, Languages, Gifts, Cults, Decks, Item properties): a lista continua sem a coluna da miniatura.
- Entradas de livro (slug com bk_) e versões 2014 acham a arte pelo nome sem prefixo e sem -2014.
- Os tokens só abrem logado e membro de uma campanha (rota /compendium-token/<categoria>/<nome>, mesma regra dos monstros).
- Criador: os quadros de classe e espécie e as linhas de antecedente mostram o retrato no lugar da silhueta.
- Para trocar ou acrescentar imagens: tokens em app/private/compendium-tokens/<categoria>/<nome>.webp e rodar `npm run compendium-tokens:index`; retratos em app/public/creator-art/<categoria>/<nome>.webp e rodar `npm run creator-art:index` (os dois em app/).

## Subclasse planejada no criador, vista só com dados dos livros em ambiente local

A etapa foi percorrida num navegador com os dados de `seed-data/books`, sem login nem banco. Salvar de verdade ainda não foi visto. Sem migração.

- Em `/characters/new`, depois de Class vem a etapa Subclass. Antes de escolher a classe ela fica travada.
- Só aparecem as subclasses da classe escolhida, com retrato, edição e livro. No filtro 5e aparecem as de 2014, mesmo que a classe seja de 2024.
- É opcional: Next segue sem escolha e a pílula mostra o número, sem "!". "Clear choice" desfaz a escolha.
- O painel mostra o nível em que chega (3 em todas as classes de hoje) e os nomes das características.
- "Custom subclass" aceita um nome digitado. Trocar de classe apaga a subclasse escolhida.
- Na revisão e na ficha salva, Features & Traits traz "Planned subclass: Evoker (level 3)" abaixo do talento de origem. Sem escolha, não há essa linha.
- Rascunho: escolher uma subclasse, fechar a aba, voltar e usar "Resume draft" traz a escolha de volta.
- Retratos: 151 arquivos em `app/public/creator-art/subclass/`, da pasta `subclass/cards` do Drive. Alguns têm o nome escrito errado dentro da própria imagem, e o quadro mostra o nome certo na faixa de baixo. Para corrigir, basta trocar o arquivo de mesmo nome:
  - Artificer: alchemist ("Alchmist"), reanimator ("Reanamator").
  - Bard: college-of-swords ("Swoards"). Barbarian: path-of-the-world-tree ("Treee").
  - Cleric: arcana-domain e arcana-domain-scag ("Domaid"), knowledge-domain e war-domain ("Domaind"). Druid: circle-of-wildfire ("Wildfre").
  - Ranger: gloom-stalker e gloom-stalker-xge ("Staller"). Rogue: soulknife ("Soulkife").
  - Sorcerer: aberrant-mind e aberrant-sorcery ("Abbrant"), clockwork-sorcery ("Sorthery"), spellfire-sorcery ("Sorchery").
  - Warlock: celestial-patron e the-celestial ("Celestia"), the-fathomless ("Fathımless").
  - Wizard: abjurer ("Abjuter"), order-of-scribes ("Scripes").

## Filtro de edição nas magias do criador, visto só com dados de teste

A etapa Spells do criador (`/characters/new`) passa a respeitar o filtro Edition (All, SRD, 5e, 5.5e) que já valia para espécie, antecedente e classe. Só front, sem migração. Conferir logado, com o compêndio de verdade:

- Escolher 5.5e (2024) na etapa Class, pegar um conjurador e ir até Spells: o controle Edition aparece no topo, já em 5.5e, e as duas listas mostram só magias dessa edição. Trocar ali muda as listas e a preferência das outras etapas, e continua valendo ao recarregar.
- Cada magia mostra a edição ao lado do nome (2024, 2014 ou SRD). Em All, a mesma magia pode aparecer uma vez por edição, como já acontecia, agora com a etiqueta que as diferencia.
- Marcar magias em 5e e trocar para 5.5e: nenhuma some. Elas aparecem em "Hidden by the edition filter", acima da lista, continuam na contagem e no personagem, e dá para desmarcar ali mesmo.
- "Use suggested spells" e "Quick build" sugerem só magias da edição escolhida. Se a edição não tem nenhuma magia para a classe, o botão de magias não aparece e o Quick build deixa as magias como estavam.
- Se a edição tem menos magias do que a classe pede, a etapa continua pedindo o total: é preciso trocar a edição para completar.

## Dados 3D na mesa, vistos num navegador com banco local

Toda rolagem do Table log, da ficha e dos ataques cai em 3D antes de o resultado aparecer. O servidor continua sorteando: a animação só termina no número sorteado. Sem migração. Falta ver num celular de verdade e com o grupo todo conectado:

- No mapa, rolar `/r 1d20+5` no Table log: o dado cai sobre o mapa, o log mostra "Rolling..." e, quando o dado para, o total aparece no log e numa faixa embaixo. No celular os dados caem sobre a tela toda.
- d4, d6, d8, d10, d12, d20 e d100 (dois d10). O d2 e o d3 usam um d6 com números repetidos. Outros dados (como d7) mostram só o resultado. No máximo 24 dados caem por vez.
- Vantagem: caem dois d20 e o que não vale fica apagado.
- Ataque com alvo: o d20 e o dano caem juntos; o cartão e o som do golpe esperam os dados pararem.
- Rolagem secreta (`/gr`): só o mestre, ou quem a fez, vê os dados.
- Botão Dice (ao lado de Music): 33 estilos em seis grupos. A escolha fica guardada no aparelho e os outros veem as suas rolagens com ela. "Try them" joga um dado de cada tipo só na sua tela.
- "3D dice on this device" desliga a animação. Quem pediu menos movimento no sistema começa com ela desligada.
- A iniciativa rolada pelo mestre entra na lista na hora, antes de os dados pararem.
- Fora das páginas com Table log (Journal, por exemplo) os dados dos outros não aparecem.
