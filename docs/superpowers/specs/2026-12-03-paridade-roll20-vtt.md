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

## Ordem sugerida (depois do que já está no PR 63)

1. Lote P de tabuleiro: numerar tokens, recentrar com 100%, centrar no token ao entrar, zoom fino,
   tecla V, atalho de abrir ficha, /rh, duplicar no diário. Tudo no cliente, sem migração.
2. Lote M de edição: copiar e colar, rotação e espelho, menu de contexto, seleção múltipla,
   desfazer e refazer.
3. Paredes e portas (G), que destravam portas, reações e a escuridão com diagnóstico.
4. Efeitos, primeiro plano e pastas de mapas.

## Fora do escopo e por quê

- Dungeon Scrawl e vídeo e voz: produtos externos, sem ganho para a primeira versão.
- Mercado de conteúdo e assinatura da Roll20: nosso modelo é convite, conteúdo próprio e SRD.
