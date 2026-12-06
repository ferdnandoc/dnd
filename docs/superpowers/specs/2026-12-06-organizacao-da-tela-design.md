# Organização da tela da mesa

Data: 2026-12-06. Pedido do dono, com uma captura da tela do mestre: "o espaço da tela está ficando difícil". Este é um desenho para discutir, sem código ainda.

## 1. O que a captura mostra

Tela de 1440 por 1040 pixels úteis, mestre, mapa com combate preparado.

- Acima do mapa há seis faixas empilhadas: visibilidade do mapa, movimento dos jogadores, "Live", grade e névoa, visão, medição. Elas somam cerca de 330 pixels de altura, um terço da tela. O mapa fica com uns 490 pixels.
- À direita há duas colunas: o painel lateral e o log da mesa já encaixado. As duas juntas tomam mais da metade da largura. O mapa fica com cerca de 45 por cento.
- O painel lateral empilha tudo numa coluna só com rolagem: abas, "Add token", Walls, Scene notes, Set up combat, tracker. Quem quer o tracker precisa rolar para além de ferramentas que não está usando.
- Textos de ajuda ficam sempre abertos, como o parágrafo do Walls e a frase "Fog is on". Eles ensinam na primeira vez e atrapalham da décima.
- Tudo aparece junto, seja preparação ou jogo, seja mestre ou jogador.

## 2. Princípios

1. O mapa é o produto. Quanto mais pixels ele tiver, melhor, e o resto se encolhe para servir a ele.
2. Cada coisa aparece quando é útil. Ferramenta de parede só em modo de paredes, painel de token só com token selecionado, preparação de combate só antes do combate.
3. Uma única casa para cada função, sempre no mesmo lugar, para o mestre criar memória muscular.
4. Preparar e jogar são momentos diferentes. A tela do jogo é mais limpa que a da preparação.
5. O jogador vê muito menos que o mestre. A tela dele é desenhada à parte, não é a do mestre com coisas escondidas.

## 3. Proposta

### 3.1 Barra fina no topo, com o estado do mapa

Uma linha só, com nome da cena, ponto "Live", e dois botões compactos que abrem um pequeno painel "Map settings": mapa visível para os jogadores, movimento livre ou com aprovação, grade, calibrar. Hoje isso ocupa três faixas. Passa a ocupar uma, de uns 40 pixels.

### 3.2 Trilho de ferramentas encostado no mapa

Uma coluna vertical estreita à esquerda do mapa, como em Foundry e Roll20. Cada ícone abre um submenu ao lado, que fecha ao clicar fora.

- Selecionar e mover.
- Medir: régua, ping, cone, esfera, linha, cubo.
- Névoa: revelar, esconder, pincel, círculo, tudo, desfazer.
- Visão: ver como, prévia, mostrar luz, luzes.
- Paredes: parede, porta, janela, ímã de grade, e o texto de ajuda só aqui dentro.
- Tokens: adicionar.

As configurações longas vivem no submenu e ficam fora da vista quando não se usa. A tecla de cada ferramenta aparece no ícone. Isso devolve 250 pixels de altura ao mapa.

### 3.3 Um único dock à direita, com abas e largura ajustável

Troca as duas colunas por uma só, que pode ser arrastada para mudar a largura e recolhida num trilho de ícones. Abas:

- Combate: tracker de iniciativa, turno atual, painéis de ataque e magia. É a aba aberta durante a luta.
- Tokens: lista, adicionar, rascunhos e encontros preparados.
- Cena: notas da cena, handouts e livros.
- Compêndio.
- Ficha, para o jogador e o mestre.
- Chat: o log da mesa vira uma aba, ou fica numa gaveta recolhível no pé do mapa. Rolagem nova pisca na aba, e o último resultado aparece como aviso curto sobre o mapa por poucos segundos.

Preparação de combate ("Set up combat") encolhe para uma linha quando o combate começa. O que estiver fora da aba aberta não pesa na tela.

### 3.4 Dois modos

- Preparar: tudo acima visível, mapa com ferramentas de edição, painel de encontros preparados.
- Jogar: some o que só serve para montar. Ficam o trilho enxuto, a faixa de iniciativa e o chat. Uma tecla alterna entre os dois.

E um atalho de tela cheia do mapa, que esconde dock e barras e deixa só a faixa de iniciativa em cima e o aviso de rolagem.

### 3.5 Tela do jogador

Mapa, a própria ficha, faixa de iniciativa e chat. Sem trilho de edição, sem painéis do mestre. No celular, o dock vira uma gaveta que sobe de baixo para cima, e as ferramentas de medição ficam num botão flutuante.

### 3.6 Faixa de iniciativa sobre o mapa

Uma linha horizontal fina, no topo do mapa, com os retratos dos combatentes na ordem, o turno atual em destaque e "Next". Quem está no combate não precisa abrir o dock só para saber de quem é a vez. O tracker completo continua na aba Combate.

## 4. Entrega em quatro passos

Cada passo vale por si e pode parar ali.

1. Ganhos rápidos, sem mudar estrutura: juntar visibilidade e movimento numa barra só, recolher os textos de ajuda atrás de um "?", recolher "Set up combat" depois que começa, e dar às seções do painel um cabeçalho que recolhe. Só CSS e estado, baixo risco. Já devolve metade do espaço.
2. Trilho de ferramentas com submenus, trocando as faixas acima do mapa.
3. Dock único com abas, largura ajustável e o chat como aba. Aqui o log deixa de ser uma coluna à parte.
4. Modos Preparar e Jogar, faixa de iniciativa, tela cheia e a versão do jogador e do celular.

Arquivos mais tocados: `MapTable.tsx` e `MapPageShell.tsx`, o ponto mais disputado do repositório, e `BoardToolbar.tsx`. Por isso esta frente não deve andar junto com o fluxo F da Onda 2, que também mexe em `MapTable.tsx`. Sugestão: fazer o passo 1 já, e deixar F esperar o passo 2.

## 5. Riscos

- `MapTable.tsx` tem quase 800 linhas e concentra estado. Separar o dock e o trilho em componentes antes de mexer evita um PR gigante.
- Atalhos de teclado já existem (E gira o token, Delete apaga). O trilho precisa de atalhos que não colidam.
- Foco e acessibilidade: abas e submenus precisam de teclado e leitor de tela, como o painel atual já faz com `role="tablist"`.
- Celular e vídeo grande no iOS seguem sem teste. O desenho do celular só vale depois de uma sessão real.
- Memória muscular: o mestre já se acostumou com o painel atual. Os passos 2 e 3 mudam lugares. Vale conferir com ele antes de apagar o layout antigo.

## 6. Perguntas para o dono

Nenhuma bloqueia o passo 1. Vão decidir os passos 2 a 4.

1. Trilho de ferramentas à esquerda do mapa, ou barra horizontal fina no topo?
2. O chat deve ser uma aba do dock ou uma gaveta no pé do mapa?
3. Os modos Preparar e Jogar fazem sentido na sua mesa, ou o mestre prefere ver tudo sempre?
4. Em que dispositivo o mestre joga mais: monitor grande, notebook ou tablet? A largura útil muda o que cabe.
5. Quais ferramentas o mestre usa o tempo todo, para ficarem no trilho principal, e quais só na preparação?

## 7. Respostas do dono (2026-12-06)

1. Ferramentas: coluna na **lateral esquerda, recolhível**. Vale o trilho da seção 3.2, com opção de recolher.
2. Chat: **na direita e também recolhível**. Fica à direita junto do dock, e não como gaveta no pé do mapa.
3. Modos Preparar e Jogar: **sem modos por agora**. Entram numa fase posterior, depois que tudo estiver rodando.
4. Dispositivo: a maior parte das pessoas usa **PC**. O celular só entra depois que tudo estiver rodando, então a seção 3.5 sobre celular fica para o futuro.
5. Ferramentas principais: **combate e névoa de guerra**. Elas ficam no trilho principal, sempre à mão. Paredes, luzes e sobreposições vão para submenus ou para a preparação.

Efeito no plano: os passos 1 a 3 podem andar. No passo 4 ficam de fora os modos e o celular, e só a faixa de iniciativa e a tela cheia seguem como candidatas.
