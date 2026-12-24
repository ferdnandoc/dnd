# Kit de segurança da mesa

Data: 2026-12-24. Item 6 da fase 2 do roteiro. O desenho segue a linha "Kit de segurança da mesa" de `2026-12-03-paridade-roll20-vtt.md`. São ferramentas de segurança de RPG (linhas, véus e a ideia do X-card), não segurança de sistema.

## O que faz

- Página Safety da campanha: o mestre escreve as linhas (nunca aparece no jogo) e os véus (acontece fora de cena), um item por linha. Todos leem, só o mestre edita, e a mudança chega na hora.
- Botão "Pause game" para todos, no topo do mapa e no canto de baixo das outras páginas da campanha. Dois toques: abrir e confirmar.
- Com o jogo pausado, um aviso cobre a tela inteira de todos, inclusive a cena. É o mesmo para quem pediu, então uma tela compartilhada não entrega ninguém.
- Fechar o aviso não retoma o jogo: o mestre pode precisar da mesa para mudar a cena. O botão passa a dizer "Game paused".
- Só o mestre retoma. Um novo pedido durante a pausa abre o aviso de novo e não é engolido por uma retomada que já estava a caminho.

## Anonimato

- O banco não guarda nem devolve quem pediu. Não criar coluna de autor, linha no log nem mensagem de chat para a pausa.
- Limite: os registros técnicos do servidor (Supabase) guardam as chamadas por um tempo, e quem administra o projeto poderia cruzá-las. Por isso o texto da tela promete que ninguém "at the table" vê.

## Como funciona

- Três colunas em `campaigns` (`safety_lines`, `safety_veils`, `safety_paused_at`) e a função `pause_game`. As políticas e o tempo real de `campaigns` já serviam.
- O estado mora em `app/campaigns/[id]/layout.tsx` (`SafetyProvider`), que relê o banco a cada sinal, ao reconectar e quando a aba volta a ficar visível.

## Alternativas descartadas

- Pausa só por broadcast: quem entra depois ou está com o celular dormindo não vê.
- Tabela própria: mais políticas e outra publicação, sem ganho.

## Fica para depois

- O jogador sugerir uma linha ou um véu de forma anônima.
- A pausa também parar a trilha sonora (depende do PR 160).
