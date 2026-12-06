# Fluxo F: mapas e efeitos (o que entrou e o que ficou de fora)

Data: 2026-12-06. Branch `claude/fase2-f`. Migração `20261231310000_map_folders_overlays.sql`.

## Entrou

- `map_folders` e `maps.folder_id`. Só o mestre escreve. O jogador lê uma pasta apenas se ela tiver um mapa que ele pode ler (a subconsulta em `maps` respeita a RLS do chamador).
- `campaigns.active_map_id` e `set_active_map(map)`, que também exibe o mapa. A campanha entra no Realtime.
- `map_overlays` com duas camadas, `foreground` (acima dos tokens) e `effect` (abaixo), formas imagem, caixa e círculo, opacidade, cor, rotação, `visible_to_players` (começa falso) e `expires_at` para efeitos temporários. Limite de 100 por mapa.
- Código: `lib/mapFolders.ts`, `lib/mapOverlays.ts` (puros, com teste), `MapList`, `MapStrip`, `OverlaysTool`. Em `MapTable.tsx` só entram o hook e duas props no `Board`.

## Ficou de fora

- Arrastar e redimensionar overlay na tela, e confirmação em linha ao remover.
- Gabaritos de efeito prontos (cone, linha) e efeito preso a um token que se move com ele.
- Fim de efeito por rodada de combate, hoje só por minutos.
- Ordenar pastas e mapas à mão (a coluna `sort_order` existe, falta a interface).
- Limpar do bucket as imagens de primeiro plano ao apagar o mapa, e bucket privado para elas.
- Névoa em polígono, desenho livre, trilha sonora e kit de segurança, fora desta onda.
- A organização da tela (PR 116) pode mover a faixa e o painel de overlays de lugar. Os componentes são independentes de `MapTable`.
