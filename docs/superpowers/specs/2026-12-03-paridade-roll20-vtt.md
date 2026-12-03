# Paridade com o VTT da Roll20

Data: 2026-12-03
Estado: levantamento. Nada daqui foi implementado ainda além do que a coluna "Hoje" diz.

## Fonte

O dono mandou as playlists "Roll20 VTT Updates" e "Roll20 Dynamic Lighting" do canal da Roll20 e dois
vídeos delas. O YouTube não abre a partir do ambiente desta sessão, então a lista abaixo vem do texto
oficial da Roll20 que acompanha o vídeo "35 VTT upgrades you might have missed":
https://blog.roll20.net/posts/35-vtt-upgrades-you-might-have-missed/ (7 de agosto de 2025).
Os dois vídeos enviados não puderam ser abertos, então não sei se trazem algo fora dessa lista.
Se trouxerem, o dono pode colar o título ou a descrição e eu acrescento. Só a ideia de cada recurso
entra aqui. Texto, arte e interface da Roll20 não são copiados.

## Quadro

Legenda de esforço: P pequeno (um dia ou menos), M médio, G grande (precisa de tabela, RLS e testes).

| Recurso da Roll20 | Hoje no nosso VTT | Proposta | Esforço |
|---|---|---|---|
| Menu do mestre com atalhos e relato de erro | Barra de ferramentas do mapa | Agrupar ações do mestre num menu | P |
| Menu de contexto do botão direito nos tokens | Painel de token | Menu com travar, visível, remover, abrir ficha | M |
| Ações em grupo: travar e mover vários tokens | Um token por vez | Seleção múltipla com travar, esconder e mover | M |
| Numerar tokens (Goblin 1, 2, 3) | Só ao colocar monstros no encontro | Botão que numera os tokens selecionados | P |
| Transformar: sem snap, girar, espelhar, meia célula | Snap fixo, sem rotação | Rotação e espelho do token, tamanho de meia célula | M |
| Tecla V para ver todos os tokens que controlo | Existe "ver como" do mestre | Atalho de jogador para centrar nos próprios tokens | P |
| Desfazer e refazer na montagem da cena | Desfazer só da névoa (10 níveis) | Pilha de desfazer e refazer de tokens e luzes | M |
| Colar vários objetos espaçados | Sem copiar e colar | Copiar e colar tokens | P |
| Marcadores de status com busca | Condições do combate | Marcadores livres no token, com busca | M |
| Zoom seguindo o cursor, shift para fino | Zoom por roda, sem fino | Fino com shift | P |
| Pan livre, objetos fora da página só para o mestre | Pan limitado ao mapa | Permitir área de rascunho do mestre | M |
| Botão de recentrar, shift volta a 100% | Botão Fit | Acrescentar o 100% | P |
| Câmera dos jogadores centra no próprio token ao entrar na página | Não | Centrar ao abrir o mapa | P |
| Construir mapa direto no Dungeon Scrawl | Não | Fora do escopo (produto externo). Link para importar o mapa pronto | P |
| Ordem de iniciativa já inserida ordenada | Já ordenado pela função de iniciativa do combate | Conferir que entradas novas entram na posição certa | P |
| Esconder e revelar (nevoa) | Feito, com área e pincel | Nada | feito |
| Portas e janelas, copiar e abrir várias | Paredes e portas previstas em `vision.ts`, ainda não construídas | Fase de paredes da visão, depois portas | G |
| Iluminação dinâmica em tempo real, escuridão animada | Visão dinâmica e luzes existem | Escuridão animada e diagnóstico dos tokens com visão | M |
| Pré-visualizar como token, modo explorador | "Ver como" e prévia existem | Modo explorador | M |
| Ferramenta de efeitos (partículas, medição) | Não | Efeitos simples no mapa por broadcast (ping já existe) | M |
| Camada de primeiro plano (telhados, copas) | Não | Camada acima dos tokens, mestre liga e desliga | G |
| Reações (objeto some ou aparece ao token chegar) | Não | Gatilho por região, depois de paredes e portas | G |
| Levantar a mão no chat (/rh) | Não | Comando de chat | P |
| Animações no chat (gifs e similares) | Texto e rolagens | Imagem animada em mensagens, com limite de tamanho | M |
| Envio de arquivos em lote, limites maiores | Um arquivo por vez, mapa até 20 MB e vídeo até 100 MB | Envio em lote de tokens e mapas | M |
| Diário com campos maiores, duplicar com dois cliques | Diário novo (handout, notas, tabelas) | Aumentar o campo e botão duplicar | P |
| Shift e duplo clique abre a ficha do token | Painel de token abre a ficha | Atalho | P |
| Mapa ao redor da cena: pastas de páginas | Lista simples de mapas | Pastas de mapas | M |
| Mapa em vídeo | Feito (MP4 e WebM) | Nada | feito |
| Régua, modelos de área, ping, presença | Feito | Nada | feito |

## Acréscimo: guia para iniciantes (resumo colado pelo dono)

Resumo de um vídeo de primeiros passos da Roll20 (mesa de D&D 5e, do cadastro ao combate). Itens que
ainda não estavam no quadro, ou que mudam a prioridade de algum.

| Recurso mostrado | Hoje no nosso VTT | Proposta | Esforço |
|---|---|---|---|
| Camadas: mapa, tokens e camada do mestre (segredos e notas invisíveis aos jogadores) | Token escondido e mapa escondido já fazem o papel da camada do mestre para objetos | Camada do mestre também para desenhos e anotações sobre o mapa, depois da ferramenta de desenho | G |
| Barra de ferramentas com selecionar, mover, pincel, texto e rolador de dados | Seleção, pan, régua, ping e dados no chat. Sem pincel e sem texto | Texto no mapa (M) e pincel (já na onda D). Rolador rápido na barra do mapa (P) | M |
| Barra de páginas e mover o grupo entre cenas pela "fita amarela" | Cada mapa é aberto pelo seu endereço, o mestre não leva a mesa junto | Mapa ativo da campanha: o mestre marca e os jogadores abertos acompanham em tempo real (`campaigns.active_map_id`) | M |
| Biblioteca de arte para tokens e mapas | Upload de tokens e mapas, biblioteca de aventuras | Biblioteca de campanha com busca, reaproveitando os buckets existentes | M |
| Jornal com handouts, notas do mestre e fichas | Feito: handouts, notas de sessão e tabelas roláveis | Fichas dentro do diário (atalho para os personagens) | P |
| Alinhar à grade (Align to Grid) | Feito: calibrar grade | Nada | feito |
| Equilibrar encontros (ferramenta externa Fight Club) | Feito: orçamento de encontro no construtor | Conferir a tabela contra o SRD 5.2 | feito |
| Atribuir a ficha ao jogador | Feito: dono do personagem | Nada | feito |
| Névoa de guerra, ordem de turnos | Feito | Nada | feito |
| Barras de token (PV e CA) configuráveis e marcadores de status | Faixa de saúde e iniciais das condições, de propósito, para não vazar PV de monstro | Barra numérica só para personagens de jogadores, opção por token. Monstro continua com a faixa | M |
| Medição com cones, raios e círculos | Feito: régua e gabaritos | Nada | feito |
| Kit de segurança da mesa (limites, linhas e véus, X-card) | Não | Página de segurança da campanha: o mestre escreve linhas e véus, botão anônimo de pausa para jogadores | P |
| Hub do mestre com geradores de conteúdo | Tabelas roláveis | Biblioteca de tabelas prontas por categoria (nomes, tesouro, encontros) | M |
| Procurar grupo e jogo solo | Não | Fora do escopo: nosso site é por convite | n/a |
| Convite por link direto | Convite só pelo admin do site | Decisão do dono: manter como está | n/a |

Duas observações que mudam a ordem:
- "Mapa ativo da campanha" é o que mais pesa em mesa online e é pequeno: uma coluna, uma assinatura em
  tempo real e um aviso para os jogadores. Entra no primeiro lote depois do lote P de tabuleiro.
- O kit de segurança é barato, não precisa de interface complexa e tem valor real para jogar com
  desconhecidos. Entra no lote P.

## Acréscimo: configurar a iluminação dinâmica (resumo colado pelo dono)

Resumo de um vídeo curto da playlist Dynamic Lighting: ligar o recurso na página, definir visão e luz
no token e testar com a prévia do jogador.

| Recurso mostrado | Hoje no nosso VTT | Proposta | Esforço |
|---|---|---|---|
| Ligar a iluminação dinâmica por página, com a página escurecendo | Feito: o mapa tem modo manual ou dinâmico e luz ambiente | Nada. Conferir que o escurecimento fica claro ao ligar | feito |
| Visão do token (enxergar no escuro) | Feito: sentidos no token (visão no escuro, visão às cegas, sentido de tremor, visão verdadeira) | Nada | feito |
| Token que emite luz, com alcance (tocha de 20 pés) | Feito: o token tem luz brilhante e luz fraca em pés (`tokens.light_bright_ft`, `light_dim_ft`), editadas no painel de visão do token, e a luz acompanha o token | Nada | feito |
| Visão e luz juntas por token, em uma aba | Feito: sentidos e luz do token no mesmo painel (`TokenVisionPanel`) | Nada | feito |
| Prévia do que o jogador vê, com atalho Ctrl+L no token | Feito: "Ver como" e prévia do token, só pelo botão | Atalho de teclado que liga e desliga a prévia do token selecionado | P |
| Exigir plano pago | Não se aplica: todo recurso é do mesmo site | Nada | n/a |

Correção: uma versão anterior deste quadro dizia que faltava a luz presa ao token. Já existe, com raio brilhante e fraco. O que falta é a luz direcional e a rotação do token, no acréscimo mais abaixo.

## Acréscimo: paredes e barreiras da iluminação dinâmica (resumo colado pelo dono)

Resumo de um vídeo de configuração de paredes: desenhar linhas e polígonos que bloqueiam a visão e a
luz, e colocar fontes de luz como objetos.

| Recurso mostrado | Hoje no nosso VTT | Proposta | Esforço |
|---|---|---|---|
| Desenhar barreiras por forma (retângulo) e por polígono ou linha | Não: `vision.ts` já prevê paredes, portas e cortinas como bloqueio, mas não há como desenhar | Ferramenta Paredes na barra do mestre: retângulo e polilinha, salvos em tabela própria com RLS (só o mestre escreve, jogador lê o que a visão precisa) | G |
| Shift para linha reta perfeita | Não | Segurar Shift trava em múltiplos de 15 graus; sem Shift o ponto acompanha a grade (ou fica livre) | P |
| Sobrepor de leve para não vazar luz entre cômodos | Não se aplica ainda | Ao soltar uma ponta perto de outra, encaixar nela (tolerância de poucos pixels) e avisar se há fresta | M |
| Clique direito para terminar a linha | Não | Clique direito ou Enter termina, Esc cancela, como nas outras ferramentas | P |
| Estilo da parede: cor, preenchimento, espessura | A parede só bloqueia, o mestre a vê em destaque | Cor e espessura só para a vista do mestre. Jogador não vê a linha, só o efeito, como na Roll20 | P |
| Desenhar sobre a parede da arte ou um pouco para dentro | Decisão de uso | Dica no tutorial do app, sem recurso novo | n/a |
| Fonte de luz como objeto em camada própria, invisível ao jogador, só o efeito | Feito: luzes do mapa (`map_lights`) são invisíveis aos jogadores | Nada | feito |
| Objeto visível (tocha na parede) vira token para o jogador interagir | Feito: token comum com luz própria | Nada | feito |
| Copiar e colar luzes para espalhar pelo mapa | Sem copiar e colar | Copiar e colar luzes, junto do copiar e colar de tokens | P |
| Tipos de barreira: parede, porta, janela, cortina | Previstos em `vision.ts` | Primeira versão com parede e porta (abrir e fechar). Janela e cortina depois | G |

Observação de arquitetura: o cálculo de visão já separa o que bloqueia visão, luz e movimento. A
ferramenta de paredes entrega as arestas que essa função consome. A parte difícil é geométrica
(encaixe de pontas, fresta, performance com muitas arestas, `vision.bench.ts` já existe para medir),
então começa por uma biblioteca pura `lib/walls.ts` com testes, antes de qualquer tabela ou tela.

## Acréscimo: token que emite luz (resumo colado pelo dono)

Resumo do vídeo de luz do token: luz brilhante e baixa, luz direcional e rotação do token.

| Recurso mostrado | Hoje no nosso VTT | Proposta | Esforço |
|---|---|---|---|
| Luz brilhante em raio, visível a quem tem visão | Feito (`light_bright_ft`) | Nada | feito |
| Luz baixa como extensão da brilhante, ou sozinha | Feito (`light_dim_ft`, funciona sozinha) | Nada | feito |
| Luz direcional (lanterna, farol) com ângulo, por exemplo 45 graus | Não: a luz é um círculo | Colunas `light_angle` (1 a 360, padrão 360) e `light_direction` (0 a 359) no token. `vision.ts` já recebe a posição de cada luz, então o cone vira um filtro por ângulo na mesma varredura. Testes de geometria antes da tela | M |
| Direção da luz por número, sem girar o token | Não | Campo numérico de direção no painel de visão do token | P |
| Girar o token: E mais roda do mouse em passos de 45 graus | Token não gira | Rotação do token (`tokens.rotation`), tecla E com a roda, Alt para passo fino, e a luz direcional segue a rotação quando a direção não está fixa | M |
| Alça de rotação acima do token | Não | Alça no token selecionado, para o mestre e para o dono | M |

A luz direcional e a rotação do token são o mesmo trabalho em dois pedaços: primeiro a rotação do token
e a direção da luz no banco, depois o filtro de ângulo no cálculo de visão, depois a tela. Só o dono do
token e o mestre podem girar, igual ao movimento.

## Ordem sugerida (depois do que já está no PR 63)

1. Lote P de tabuleiro: atalho da prévia do jogador, kit de segurança, rolador rápido, numerar tokens, recentrar com 100%, centrar no token ao entrar, zoom fino,
   tecla V, atalho de abrir ficha, /rh, duplicar no diário. Tudo no cliente, sem migração.
2. Mapa ativo da campanha (a fita amarela), depois lote M de edição, com rotação do token e luz direcional: copiar e colar, rotação e espelho, menu de contexto, seleção múltipla,
   desfazer e refazer.
3. Paredes e portas (G), começando por `lib/walls.ts` puro, que destrava portas, reações, luz presa ao token e a escuridão com diagnóstico.
4. Efeitos, primeiro plano e pastas de mapas.

## Fora do escopo e por quê

- Dungeon Scrawl e vídeo e voz: produtos externos, sem ganho para a primeira versão.
- Mercado de conteúdo e assinatura da Roll20: nosso modelo é convite, conteúdo próprio e SRD.

## Adendo: vista em raio (cubo) e novos itens dos vídeos

- Regra do dono: o mestre pode revelar em células, mas o personagem só vê em raio. No modo dinâmico isso já vale: célula revelada vira memória e a área vista agora é um círculo.
- Vista em cubo: no modo dinâmico, luz e visão já são círculos (distância euclidiana, `lib/vision.ts`). O quadrado vinha do modo manual, onde a névoa é revelada por células. Entregue: ferramenta **Circle** na névoa (`cellsInCircle` em `lib/fogArea.ts`), arrasta do centro para fora e revela ou oculta um disco.
- Visão do token (vídeo de configuração de visão): campo de visão em graus (ex: 120), direção da visão (0 cima, 90 direita, 180 baixo, 270 esquerda), rotação do token (E + roda = 45 graus, Alt = livre, alça azul acima do token), cor de tom da visão noturna e efeito de nitidez. Nada disso existe ainda: precisa de colunas `vision_angle`, `vision_dir`, `rotation` e `night_tint` em tokens.
- Fichas sincronizadas com o site de personagens (vídeo de importação): importar do VTT, acesso fora da mesa, sincronização em tempo real das duas pontas, opção de copiar ou manter desconectada. Para nós: a ficha já vive no site, então falta só o modo "copiar para outra campanha".
- Mods Roll20 (pages.roll20.net/mods): são scripts da comunidade, disponíveis em todos os planos, instalados pelo menu "Mod Scripts". A página não documenta a API. Exemplos: TokenMod, GroupInitiative, HealthColors, GroupCheck, TokenNameNumber. Cada um vira recurso nativo nosso, sem rodar JavaScript de terceiros. A wiki de macros devolveu 403 ao leitor automático, então a sintaxe segue a do tradutor já feito em `lib/roll20Macro.ts`.

## Adendo: D&D Beyond (vídeo de apresentação)

Itens citados e o que fazer no nosso site:
- QuickBuilder (criar personagem rápido por classe, espécie e antecedente): conferir o fluxo atual de criação e, se faltar, oferecer um modo de poucos passos com padrões por classe.
- Maps VTT integrado (mapas, miniaturas, combate tático): já temos o tabuleiro; o ganho está em ligar encontros prontos direto ao mapa.
- Dados compartilhados (resultado visível ao grupo): já existe o log de rolagens da mesa; conferir se rolagens da ficha entram nele.
- Drops semanais (encontros prontos): equivalente aos encontros e aventuras do compêndio; candidato a "encontros prontos" no `EncounterBuilder`.
- Biblioteca de magias, monstros e itens: já temos o compêndio.
Prioridade: baixa, depende de decidir o escopo do QuickBuilder e dos encontros prontos.

## Adendo: capturas do D&D Beyond (criador e ficha)

Observado nas capturas enviadas (criador de personagem e ficha do Balam, Tiefling Rogue 1):
- Criador: três cartões grandes (Class, Species, Background) com arte, botão de dado para sortear cada um e "See options". Nome sugerido e retrato no lado direito. Cada opção mostra uma frase de descrição, o atributo principal e, no antecedente, o talento que ele dá (ex: Criminal dá Alert). Botões "Learn more" e "Select". Dá para montar sem conta e salvar depois.
- Nosso criador hoje: passo a passo completo em `components/creator/CharacterCreator.tsx`, que já mostra o talento de origem. O `CreateCharacterForm.tsx` é só o atalho da campanha. Lacuna: cartões com descrição e atributo principal, botão de sortear por passo e nomes sugeridos.
- Ficha: cabeçalho com nome, espécie, classe e nível, botões Short Rest, Long Rest e Find a Group. Linha de atributos com modificador grande, bônus de proficiência, deslocamento, inspiração heroica, PV com campos de curar e dano, CA, iniciativa, defesas e condições. Perícias com marca de proficiência e expertise, salvaguardas, percepção passiva e sentidos (ex: Visão no Escuro 60 pés). Aba Actions com filtros (Attack, Action, Bonus Action, Reaction, Limited Use), tabela de ataques com alcance, bônus e dano clicáveis, e a lista de "Actions in Combat".
- A nossa ficha já cobre descansos, PV, perícias e ataques. Falta conferir: filtros de ações por tipo, bônus e dano clicáveis em uma única tabela, defesas e condições no topo, inspiração heroica.
