# Roteiro consolidado

Data: 2026-12-03
Substitui a ordem sugerida em `specs/2026-12-01-ideias-paridade-roll20-dndbeyond.md` e a seção 5 do
roteiro `specs/2026-11-12-vtt-roadmap-design.md`. Os planos antigos continuam valendo para o que já foi feito.

## 1. Onde estamos

Feito e em produção:
- Dados e chat, ficha inteligente, combate (fases A a D mais ataque contra alvo), visão dinâmica, movimento com aprovação.
- Compendium único com SRD, 5e e 5.5e, tudo categorizado e filtrável, inclusive no criador de personagem.
- Livros importados (4501 registros), tokens de monstro vinculados, 18 tokens ainda sem monstro (lista em `app/supabase/seed-data/books/CORRECOES.md`).
- Acesso por convite com login Google, admin do site (`profiles.is_site_admin`), `carlapari@gmail.com` é admin.
- Criador de personagem em `/characters/new`, com teste de fumaça contra os livros.
- Hospedagem na Vercel, com previews funcionando.

Feito nesta rodada, no PR 62:
- Régua com diagonal 5-10-5 e gabaritos de cone, esfera, linha e cubo (`app/src/lib/measure.ts`). Sobreposição local, nada é salvo.
- Mapas em vídeo, MP4 e WebM, até 100 MB, reconhecidos pela extensão do arquivo (`app/src/lib/mapMedia.ts`). Sem migração, o bucket `maps` não tem limite de tipo.

## 2. Regras de trabalho

- Um PR por ferramenta, com teste. Lógica pura em `app/src/lib/`, banco é a autoridade.
- Nunca fazer merge sem o usuário pedir. Salvar e documentar tudo para os outros bots.
- Repositório privado, por causa do conteúdo com direitos autorais. Sem segredos no código.
- Realtime: um canal por escopo. `postgres_changes` para estado salvo, `broadcast` e `presence` para o que é efêmero.

## 3. Ondas

### Onda A: mesa ao vivo
| Item | Estado |
|---|---|
| Régua 5-10-5 | feito, PR 62 |
| Gabaritos de área | feito, PR 62 |
| Ping no mapa | feito, canal `board-live:{mapId}:{uuid}` (`useBoardLive`, `boardLive.ts`) |
| Presença, quem está online | feito, avatares na barra do tabuleiro |
| Mapas em vídeo | feito, PR 62 |

Onda A concluída no PR 62. Opcional depois: compartilhar a régua com a mesa por `broadcast`.

### Onda B: ficha
Feito: descanso curto e longo, dados de vida e recursos de classe (`lib/rest.ts`, `RestBlock.tsx`, migração `20261228120000_rests_resources.sql`, já aplicada em produção; colunas `characters.hit_dice_used` e `characters.resources`).
Feito: concentração (`lib/concentration.ts`, coluna `characters.concentrating_on`, migração `20261228130000_concentration.sql` aplicada; CD é `max(10, dano/2)` com teto 30) e subir de nível (`lib/levelUp.ts`, PV por média ou rolagem, dados de vida). Slots e características de classe por nível continuam manuais até modelarmos as tabelas de classe.
Onda B concluída.

### Onda C: mestre
Feito:
- Orçamento de encontro (`lib/encounterBudget.ts`, `EncounterBudgetPanel`). A tabela de orçamento de XP por nível está de memória do livro de 2024 e precisa ser conferida contra o SRD 5.2.
- Diário em `/campaigns/[id]/journal`: handouts que o mestre mostra ou esconde dos jogadores com atualização em tempo real, notas de sessão só do mestre e tabelas roláveis com peso (`lib/rollTable.ts`, `components/journal/JournalClient.tsx`).
- Migração `20261228140000_journal_tables.sql`, aplicada em produção. Tabelas `campaign_journal` (RLS: mestre vê tudo, jogador só handout mostrado) e `campaign_roll_tables` (só mestre).
Falta:
- Teste pgTAP das duas tabelas novas.
- Convite por link: o site é só por convite e o convite é do admin (`site_invites`). Um link público abriria um furo nessa regra, então precisa de decisão do usuário antes de implementar. Hoje o mestre já entra jogadores pela página de convites do admin.

### Onda G: macros e mods da Roll20, pedido do usuário
Feito: tradutor puro de macros (`lib/roll20Macro.ts`, testes). Desenho em `specs/2026-12-03-mods-e-macros-roll20-design.md`.
Próximo: interface de importar e salvar macros (junto da onda D, macros) e decidir o caminho dos mods: recursos nativos, sandbox ou só macros. Aguarda decisão do dono.

### Onda F: automação de ataques e magias, pedido do usuário
Feito, lado da ficha:
- Conjurar executa tudo: gasta o espaço, anuncia no chat, rola o ataque de magia e o dano com os dados por nível do espaço, e inicia a concentração avisando qual magia terminou (`lib/castPlan.ts`).
- Magias de salvaguarda mostram a linha "SAB save DC 15, fogo" no cartão.
- Sofrer dano com concentração ativa mostra a CD da salvaguarda de Constituição e encerra a concentração ao chegar a 0 PV (`concentrationAfterDamage`).
- Ataque + dano em um clique para ataques da ficha e armas do inventário.
Falta, lado da mesa. O desenho do servidor está escrito em `specs/2026-12-03-combate-magia-alvo-design.md`, aguardando revisão do dono, nada aplicado:
- Magia com alvo: o cartão do ataque contra alvo já existe para ataques. Estender para magia de ataque e para magia de salvaguarda (rolar a salvaguarda de cada alvo contra a CD, metade do dano no sucesso, aplicar pelo mestre).
- Áreas: usar os gabaritos da régua para escolher os alvos dentro da área.
- Condições vindas de magia e de ataque (envenenado, caído) aplicadas ao alvo, e fim de condição por duração em rodadas.
- Concentração do monstro e do alvo durante o combate.
- Espaços de magia e características de classe que sobem por nível a partir das tabelas de classe.

### Onda D: avançado
Macros, homebrew pela interface, trilha sonora, desenho livre, névoa em polígono.

### Onda E: paridade com a Roll20, levantamento pronto
Pedido do usuário: incluir os recursos divulgados em https://www.youtube.com/@Roll20App/playlists.
O quadro completo, com o que já temos, o que falta e o esforço de cada item, está em `specs/2026-12-03-paridade-roll20-vtt.md`. O YouTube não abre daqui, então a fonte foi o texto oficial "35 VTT upgrades you might have missed", e os dois vídeos que o usuário mandou depois não puderam ser lidos.
Ordem proposta: lote pequeno de tabuleiro sem migração, lote de edição (copiar, girar, seleção múltipla, desfazer), paredes e portas, depois efeitos, primeiro plano e pastas de mapas.

### Onda F: automação de ataques e magias, pedido do usuário
Feito, lado da ficha:
- Conjurar executa tudo: gasta o espaço, anuncia no chat, rola o ataque de magia e o dano com os dados por nível do espaço, e inicia a concentração avisando qual magia terminou (`lib/castPlan.ts`).
- Magias de salvaguarda mostram a linha "SAB save DC 15, fogo" no cartão.
- Sofrer dano com concentração ativa mostra a CD da salvaguarda de Constituição e encerra a concentração ao chegar a 0 PV (`concentrationAfterDamage`).
- Ataque + dano em um clique para ataques da ficha e armas do inventário.
Falta, lado da mesa. O desenho do servidor está escrito em `specs/2026-12-03-combate-magia-alvo-design.md`, aguardando revisão do dono, nada aplicado:
- Magia com alvo: o cartão do ataque contra alvo já existe para ataques. Estender para magia de ataque e para magia de salvaguarda (rolar a salvaguarda de cada alvo contra a CD, metade do dano no sucesso, aplicar pelo mestre).
- Áreas: usar os gabaritos da régua para escolher os alvos dentro da área.
- Condições vindas de magia e de ataque (envenenado, caído) aplicadas ao alvo, e fim de condição por duração em rodadas.
- Concentração do monstro e do alvo durante o combate.
- Espaços de magia e características de classe que sobem por nível a partir das tabelas de classe.

### Onda D: avançado
Macros, homebrew pela interface, trilha sonora, desenho livre, névoa em polígono.

### Onda E: paridade com a Roll20, nova
Pedido do usuário: incluir os recursos divulgados em https://www.youtube.com/@Roll20App/playlists.
As playlists relevantes são "Roll20 VTT Updates", "Roll20 Dynamic Lighting", "Dungeon Scrawl Updates", "Releases", "Roll20 Tutorials" e "Game Master Walkthroughs and First Looks".
O YouTube só carrega com JavaScript, então ainda falta abrir os vídeos um a um e extrair a lista de recursos.
Passo seguinte: montar a tabela recurso, o que já temos, o que falta, e distribuir nas ondas acima. Sem copiar texto ou arte da Roll20, só a ideia do recurso.

## 4. Pendências fora das ondas

- Convite por link: decidido pelo dono em 2026-12-03, fica como está (convite só pelo admin do site).

- Ilustrações do criador de personagem.
- Rodar os testes pgTAP de visibilidade `dms` e de convite e admin.
- 18 tokens sem monstro e defeitos de texto vindos do 5etools.
- Confirmar o domínio final de produção e as variáveis de ambiente na Vercel. Migração para Cloudflare só se o usuário pedir.
- Armazenamento de vídeo grande: se os mapas animados crescerem, avaliar bucket próprio ou R2.

## 5. Ordem de execução

1. Ondas A e B concluídas.
2. Onda C quase toda, falta decidir o convite por link.
3. Teste pgTAP do diário.
4. Levantamento da onda E e priorização com o usuário.
5. Onda D conforme a prioridade da onda E.
