# Trilha sonora da mesa

Data: 2026-12-24. Pedido do dono: trilha sonora no estilo do Pocket Bard, com o tema vindo da aventura e dos mapas, e troca automática quando o combate começa. Só a ideia do recurso foi usada, nenhum áudio ou arte.

## O que faz

- Uma música por vez para a campanha toda. O mestre toca, pausa, para, repete e regula o volume da mesa. Cada pessoa tem o seu volume e o seu mudo, guardados no aparelho.
- A música continua ao trocar de mapa, abrir a ficha ou o diário: o player mora em `app/campaigns/[id]/layout.tsx`.
- O jogador não vê o título nem a biblioteca, porque um nome pode contar a história.
- Cada faixa pode ter um tema (`lib/soundThemes.ts`) e um momento: exploração ou combate.
  - Mapa ativo com tema: toca uma faixa de exploração do tema.
  - Rodada 1 do combate: toca a faixa de combate do tema do encontro ou, na falta, do tema do mapa ou, na falta, uma de combate sem tema. A preparação (rodada 0) não muda nada, para não avisar os jogadores.
  - Fim do combate: volta o que tocava antes. Se nada tocava, entra o tema do mapa.
  - Tema sem música não muda nada. Combate fora do mapa ativo não muda nada.
  - "Follow the active map and the combat" desliga tudo isso.
- Faixas da campanha (até 100) e faixas do site (até 300, só o admin envia), que servem a todas as campanhas. As da campanha têm preferência.

## Músicas que já vêm no site

38 faixas em `app/public/soundtrack`, todas CC0 (domínio público) do OpenGameArt, com autor e origem em `lib/soundtrackCatalog.ts` e na página `/credits`. Há pelo menos uma faixa de exploração para cada tema; pântano, deserto, covil e chefe têm combate próprio, e quatro faixas servem a qualquer combate. Ficam nos arquivos do site, e não no Supabase, para não gastar o tráfego dele. Foram escolhidas pelo título e pelo autor e medidas (duração e volume), sem ninguém ouvir: falta a escuta do dono.

## Contrato com o formato de aventuras

`adventure.sound_theme`, `scenes[].sound_theme` e `encounters[].sound_theme`, sempre uma chave kebab-case. O instalador grava em `maps.sound_theme` e `adventure_encounters.sound_theme`; `start_adventure_encounter` copia o do encontro para `encounters.sound_theme`. O pacote não leva áudio.

## Como funciona

- O banco é o relógio. `soundtrack_state` guarda a posição e o início; `soundtrack_now` devolve a posição já calculada, e o cliente só salta quando a diferença passa de 1,5 s.
- A troca automática é feita por gatilhos em `campaigns.active_map_id`, `maps.sound_theme` e `encounters`, então vale para qualquer jeito de iniciar ou terminar um combate.
- O bucket é privado, e o jogador só abre o arquivo que está tocando.

## Música sem parar (pedido do Fernando, 2026-12-24)

- Enquanto a situação é a mesma, a faixa se repete. A que entra sozinha sempre repete, mesmo que o mestre tenha desligado o Repeat na anterior.
- As faixas do site não têm silêncio no fim, que soaria como parada. Ao trocar uma, cortar o silêncio e acertar a duração no catálogo e no banco.
- Os efeitos tocam por cima e nunca pausam a música.

## Efeitos de ataques e magias

- Um som curto por cima da música quando um ataque acerta ou uma magia funciona: espada, perfuração, flecha, impacto, mordida, fogo, frio, raio, trovão, ácido e veneno, necrótico, radiante e, para o resto, magia genérica. O tipo sai do dano e do nome no cartão de ataque (`app/src/lib/attackSounds.ts`).
- Só toca o que o cartão público já mostra: acerto, resistência que falhou, dano automático, ou o resultado que o mestre escolheu mostrar. Erro, resistência bem sucedida e dano recorrente não tocam.
- Rolagem secreta não toca para ninguém, nem para o mestre (a mesa pode estar na mesma sala), nem se for revelada depois.
- Cada aparelho decide pelos eventos de `combat_attacks` que o RLS já entrega; não há tabela nem migração nova. Uma magia em área toca uma vez.
- Cada pessoa tem o volume dos efeitos no painel Music; o mudo vale para os dois.
- Rolagem feita direto da ficha, sem alvo, não toca: o sistema não sabe se acertou.

## Alternativas descartadas

- Sincronizar por broadcast a partir do navegador do mestre: quem entra depois não ouve, e a música para se o mestre recarregar.
- Tocar de YouTube ou Spotify: exige conta ou anúncio em cada casa, e não dá para sincronizar nem trocar com suavidade.

## Fica para depois

- Um botão do mestre que desligue os efeitos da mesa toda.
- Níveis de intensidade, música de vitória e uma camada de ambiente (chuva, fogueira).
- Apagar do bucket os arquivos de uma campanha excluída.
