# Aventuras prontas e Books: design

Data: 2026-12-02. Estado: proposta para o dono decidir (seção 11). Detalha o item 5.8 do roteiro (`2026-11-12-vtt-roadmap-design.md`, "Módulos de aventura").

Formato exato, exemplos válidos e checklist do gerador: `docs/adventure-templates/` (`README.md`, `adventure.json`, `book.json`, `adventure.schema.json`, `book.schema.json`). Esta spec explica o porquê, o comportamento no app, o banco e as fases. Se as duas divergirem, o README e os schemas valem para o formato e esta spec vale para o comportamento.

## 1. Objetivo

Pedido do dono: "um modelo de Aventuras e Books: no aventuras os mapas estão pré-prontos com fog, monstros escondidos e mapa já carregado; e books para consulta do DM acerca da aventura que estão jogando".

O dono gera, com um gerador próprio, um pacote a partir dos livros dele (dados 5etools com imagens de mapa, uso privado) e o instala numa campanha. Ao instalar:

- cada cena vira um mapa com imagem, grade calibrada e névoa inicial;
- os monstros já estão no lugar, escondidos, ligados ao compêndio pelo slug;
- os encontros estão preparados para começar com um clique;
- o mestre abre o Book ao lado do mapa para consultar o texto da aventura durante a sessão.

Foco em PC (desktop, `lg` e acima). Celular fica para depois: nesta entrega o Book e a instalação só precisam não quebrar em tela pequena.

O roteiro 5.8 mandava esperar o tabuleiro v2 (5.4, cenas) e o diário (5.6, handouts). O combate (5.3) já existe; desta vez entra só o mínimo dessas duas peças que a aventura precisa: mapa escondido dos jogadores (`maps.visible_to_players`, no lugar de "cena que os jogadores veem") e handout compartilhado (`book_shares`). Quando 5.4 e 5.6 vierem, elas reaproveitam essas colunas e tabelas.

Fora do escopo: exportar uma campanha como pacote, editar o Book no app (o Book é só consulta; no máximo comentários, em fase futura), mapa separado do mestre, grade hexagonal, paredes e luz (visão 5.5e, `2026-12-01-visao-design.md`), monstros homebrew dentro do pacote (vão pelo importador do compêndio, como hoje), marketplace ou compartilhamento de pacotes.

## 2. O que já existe no código (conferido)

| Peça | Onde | O que importa aqui |
|---|---|---|
| `maps` | `20260916144119_vtt_maps_tokens.sql`, `20260916150000_maps_grid_offset.sql` | `image_path` (bucket `maps`), `grid_cols`, `grid_rows`, `grid_cell_size_px` (padrão 64), `grid_offset_x_px`, `grid_offset_y_px`, `fog_enabled` (padrão true), `fog_revealed_cells` jsonb `[[col,row],...]`. Membros leem todos os mapas da campanha; só o mestre escreve. Sem coluna de visibilidade do mapa |
| `tokens` | idem e `20260916164500`, `20260916190500`, `20261201120000` | `kind` em `player`, `monster`, `npc`, `custom`; `label`; `color`; `grid_col`/`grid_row`; `size_cells` numérico (Tiny 0,5) definido por `creature_size` via gatilho; `visible_to_players` (padrão true na tabela); `monster_slug` (sem FK); `image_path` (bucket `tokens`); `locked`; `owner_user_id` |
| RLS da névoa | `20261201140000_tokens_fog_rls.sql` | Jogador só lê token visível cuja célula do canto está revelada (`token_cell_revealed`) |
| Guarda de pacote no token | `20261210130000_compendium_token_pack_guard.sql` | Gatilho recusa `monster_slug` de pacote não visível na campanha (`monster not available in this campaign`); slug desconhecido passa |
| Combate | `20261201120000_combat_encounters.sql`, `20261201130000_combat_add_monsters.sql` | `open_encounter(p_map_id)` cria o encontro e põe como combatente TODO token do mapa com `kind` em player/monster/npc ou com slug ou personagem; PV de `compendium_monsters.hit_points`. `add_encounter_monsters(p_map_id, p_monsters)` cria token, combatente e stats; exige `hp_max` do cliente; até 50 por chamada; SECURITY INVOKER |
| Compêndio | `20261210120000_compendium_packs_entries.sql`, `app/src/lib/compendium/` | Pacotes com `license` (`personal-copy` exige `slug_prefix` e nunca é público), visibilidade por campanha (`compendium_pack_campaigns`, o mestre lê os vínculos da própria campanha). `compendium_monsters.slug` único. 27 kinds (`kinds.ts`); não há kind `rule` |
| Markdown seguro | `markdownLite.ts`, `CompendiumMarkdown.tsx` | Parágrafo, `###`/`####`, negrito, itálico, listas simples, tabela, links `[[kind:slug\|Texto]]`. Sem HTML, imagem, link externo, citação. Link com kind desconhecido vira texto |
| Storage | `20260916144133_vtt_storage_buckets.sql` | Buckets `maps` e `tokens` **públicos**; caminho `{campaign_id}/...`; leitura por URL pública (`getPublicUrl` na página do mapa e no `Board`) |
| Painel lateral do mapa | `components/vtt/MapTable.tsx` | Abas `Table` e `Compendium`; ponte do compêndio (`CompendiumBridge`) abre entrada por link |
| Trilho "Next step" | `lib/firstSession.ts`, `components/FirstSessionChecklist.tsx` | Passos fixos para o mestre; usa o mapa mais recente |
| Upload de mapa | `components/MapUploadForm.tsx`, `lib/formMessages.ts`, `lib/gridDims.ts` | PNG/JPG até 20 MB (`MAP_IMAGE_MAX_BYTES`); grade por `gridDimsFor` com `ceil` |
| Chat | `20261112120000_chat_messages.sql` | Corpo até 2000 caracteres |

## 3. Formato do pacote

### 3.1. Arquivo único `.dndmod` (zip)

Decisão recomendada (D1): um zip com `adventure.json` (manifesto, assets, cenas, tokens, encontros, tudo num JSON), `book.json` opcional e `images/`.

Por quê:

- Um arquivo só para enviar, guardar e reinstalar; imagens grandes (mapas de 5 a 20 MB) não cabem bem em JSON (base64 aumenta 33% e trava o navegador ao parsear).
- `adventure.json` único em vez de `manifest.json` + `scenes/*.json` (o que o roteiro 5.8 previa): o gerador escreve um objeto só, o JSON Schema valida tudo de uma vez e as referências entre cena, token e encontro ficam no mesmo arquivo. O ganho de arquivos separados (diff por cena) não importa para um pacote gerado.
- `book.json` separado: é grande, muda em outro ritmo (correção de texto) e tem schema próprio.
- Monstros não vão no pacote: vão por slug do compêndio. Homebrew e livro do dono entram antes pelo importador do compêndio (`/admin/compendium`), que já valida, deduplica e controla licença e visibilidade.
- Hash de arquivo no manifesto (previsto no roteiro) sai: o instalador calcula o SHA-256 de cada imagem e usa no nome do objeto no storage. O gerador não precisa calcular nada.

### 3.2. Resumo do formato

Detalhe campo a campo no README. Pontos de projeto:

- Identidade estável: `adventure.slug` (com prefixo, como os pacotes `personal-copy` do compêndio) identifica a aventura na campanha; `key` de cena, token, encontro, pin e `id` de seção identificam cada objeto entre versões. É isso que torna a reinstalação aditiva.
- Cena: `map.asset` (um único mapa por cena, o mesmo para mestre e jogadores; a névoa é o que esconde o resto), grade quadrada (`cell_size_px`, offsets, `cols`, `rows` pela fórmula de `gridDimsFor`), névoa (`enabled`, retângulos e células reveladas), notas do mestre (Intro, Purpose, Outcomes), pins, `lighting.ambient` reservado para a F1 da visão (opcional, guardado sem efeito).
- Token: `kind` com os mesmos valores da coluna, `monster_slug` opcional, `size` obrigatório sem slug, `positions` (uma cópia por posição: é a quantidade), `visible_to_players` com padrão **false**, `gm_note`, `image`. PV, CA e iniciativa não existem no formato.
- Encontro: chaves de tokens da mesma cena, reforços (slug, rótulo, posições), dificuldade em texto do autor, notas.
- Book: seções em ordem com `level` 1 a 3, blocos `markdown`, `read_aloud`, `image`, `handout`; `shareable` por bloco (padrão false); links `[[kind:slug|Nome]]` do compêndio e `[[scene:...]]`, `[[encounter:...]]`, `[[section:...]]` do pacote.
- Schema estrito em todo objeto: campo desconhecido é erro, como nos schemas do compêndio (`.strict()`).

## 4. Banco de dados proposto

Todas as tabelas novas têm `campaign_id` (RLS por `is_campaign_dm`/`is_campaign_member`, como o resto do app), `revoke all ... from anon`, gatilho que confere que o `campaign_id` do filho é o do pai (padrão de `tokens_character_same_campaign`) e nenhuma política de leitura para jogador, salvo onde dito.

### 4.1. Fase A2: instalação, mapas e armazenamento privado

**Migração `..._adventures_install.sql` (MUDANÇA DE PERMISSÃO: exige revisão do Opus e autorização do dono antes de aplicar).**

Storage:

- Bucket novo `adventure-assets` com `public = false`, `file_size_limit` 20 MB, `allowed_mime_types` `image/png`, `image/jpeg`, `image/webp`.
- Caminho: `{campaign_id}/{adventure_slug}/{area}/{sha256}.{ext}`, `area` em `table` (mapas e arte de token) ou `gm` (imagens do Book e handouts).
- Políticas em `storage.objects` para `bucket_id = 'adventure-assets'`:
  - insert, update, delete: `is_campaign_dm((storage.foldername(name))[1]::uuid)`;
  - select: mestre da campanha, ou membro quando `area = 'table'` e `public.adventure_asset_readable(name)` (SECURITY DEFINER, só lê `maps` e `tokens` da campanha do caminho e devolve booleano: existe mapa com `visible_to_players` e `image_path = name`, ou token com `visible_to_players` e `image_path = name`; como DEFINER ignora RLS, a função repete essas condições explicitamente e responde false para quem não é membro, como `token_cell_revealed`). A4 acrescenta o caso do handout compartilhado.
- Os buckets `maps` e `tokens` continuam públicos e intocados (D4). Nada de pacote vai para eles.

Colunas novas:

- `maps.image_bucket text not null default 'maps' check (image_bucket in ('maps','adventure-assets'))`.
- `maps.visible_to_players boolean not null default true` e troca da política "members can see campaign maps" por `is_campaign_dm(campaign_id) or (visible_to_players and is_campaign_member(campaign_id))` (D12). Sem isso, instalar 12 cenas mostra aos jogadores o nome e a imagem de todas antes da hora. Mapas existentes continuam visíveis. Na mesma migração, `token_cell_revealed` passa a responder false quando o mapa tem `visible_to_players = false`: sem isso, um PNJ visível numa área revelada de uma cena escondida continuaria legível pela API.
- `tokens.image_bucket text not null default 'tokens' check (image_bucket in ('tokens','adventure-assets'))`.

Tabelas:

`adventure_installs` (uma por aventura por campanha):

| Coluna | Tipo |
|---|---|
| `id` | uuid pk |
| `campaign_id` | uuid fk `campaigns` on delete cascade |
| `adventure_slug` | text, mesmo padrão do formato, até 120 |
| `title`, `edition`, `source`, `license`, `attribution`, `version` | text com os mesmos `check` do formato |
| `schema_version` | int |
| `starting_map_id` | uuid fk `maps` on delete set null |
| `installed_by` | uuid default `auth.uid()` |
| `installed_at`, `updated_at` | timestamptz |
| `last_report` | jsonb (relatório da última instalação) |
| | `unique (campaign_id, adventure_slug)` |

`adventure_objects` (mapa de chave do pacote para linha criada, base da idempotência):

| Coluna | Tipo |
|---|---|
| `install_id` | uuid fk on delete cascade |
| `campaign_id` | uuid |
| `object_type` | text check em `scene`, `token`, `encounter` |
| `source_key` | text: `capela`, `capela/esqueletos-nave#2`, `emboscada-na-cripta` |
| `target_id` | uuid sem FK (o mestre pode apagar o alvo; a linha fica e diz "já instalado, apagado pelo mestre") |
| `gm_data` | jsonb objeto: notas e pins da cena, `gm_note` do token |
| | `primary key (install_id, object_type, source_key)`, índice em `target_id` |

`gm_note` e notas ficam aqui e não em `tokens`/`maps` porque o jogador lê as linhas de `tokens` e `maps` que vê: uma coluna de nota ali vazaria.

`adventure_encounters`: `id`, `install_id`, `campaign_id`, `map_id` (fk on delete cascade), `key`, `name`, `difficulty`, `notes_md`, `token_keys text[]`, `reinforcements jsonb`, `book_section text`, `unique (install_id, key)`.

`books` e `book_sections` (D2: tabelas, não jsonb):

| `books` | `book_sections` |
|---|---|
| `id`, `campaign_id`, `install_id` (fk cascade), `slug`, `title`, `edition`, `source`, `license`, `attribution`, `version`, `unique (campaign_id, slug)` | `id`, `book_id` (fk cascade), `campaign_id`, `section_key`, `position int`, `level smallint check (level between 1 and 3)`, `title`, `scene_key text`, `blocks jsonb check (jsonb_typeof(blocks) = 'array')`, `search tsvector` gerada (título + texto dos blocos, `simple` sem acento como `compendium_search_vector`), `unique (book_id, section_key)`, `unique (book_id, position)`, índice gin em `search` |

Uma linha por seção permite busca com índice, abrir uma seção sem baixar o livro inteiro e compartilhar um bloco por referência. As tabelas entram na A2 (a instalação grava o Book desde o primeiro teste do dono); a interface do Book é a A3.

RLS das cinco tabelas: uma política `for all to authenticated using (is_campaign_dm(campaign_id)) with check (is_campaign_dm(campaign_id))`. Jogador não lê nada delas. Sem realtime (só o mestre usa, e ele mesmo escreve).

### 4.2. Função de instalação

`install_adventure(p_campaign_id uuid, p_adventure jsonb, p_book jsonb, p_assets jsonb) returns jsonb`, `language plpgsql`, **SECURITY INVOKER**, `set search_path = public`, `execute` só para `authenticated`.

Por que INVOKER (D11): tudo que ela grava o mestre já pode gravar pelas políticas (`dm manages maps`, `dm manages tokens`, tabelas novas só do mestre), e a leitura de `compendium_monsters` pela RLS do mestre é exatamente o que se quer (só pacotes legíveis). DEFINER obrigaria a refazer cada regra à mão e abriria caminho para um erro virar escalada de privilégio. Os gatilhos existentes (tamanho, guarda de pacote, mesma campanha) continuam valendo, como em `add_encounter_monsters`.

`p_assets`: `[{id, storage_path, area, media_type, width, height}]`, o resultado do upload feito pelo navegador.

Passos, numa transação:

1. `is_campaign_dm(p_campaign_id)` ou `raise 'not the campaign dm'`.
2. Validação de novo no banco (o navegador pode ser contornado): tipos (`jsonb_typeof`), chaves permitidas por objeto (conjunto de `jsonb_object_keys` contido na lista; campo desconhecido é erro), regex de slug, chave e cor, limites da seção "Limites" do README, unicidade de chaves, referências (cena inicial, cena do encontro, tokens do encontro na mesma cena, assets), fórmula de `cols`/`rows`, células e pegadas dentro da grade, `storage_path` começando com `{p_campaign_id}/{adventure_slug}/`. Erro: `raise exception 'invalid adventure: <caminho>: <motivo>'`, o primeiro encontrado. A lista completa de erros é papel do validador do navegador.
3. `pg_advisory_xact_lock` sobre `(campaign_id, adventure_slug)`: dois cliques em "Install" não duplicam.
4. Upsert de `adventure_installs` (metadados podem mudar; não é conteúdo que o mestre edita).
5. Cenas, na ordem do pacote, com a cena inicial por último (vira o mapa mais recente, que o trilho "Next step" e o "Open the map" usam). Para cada cena: se `adventure_objects` tem a chave, pula (conta "já instalada" ou "apagada pelo mestre"). Senão cria o mapa: `image_bucket = 'adventure-assets'`, `image_path`, `gm_image_path`, grade, `fog_enabled`, `fog_revealed_cells` = retângulos expandidos mais células, sem repetição, ordenados; `visible_to_players = (cena é a inicial)`; grava a chave e `gm_data` (notas, pins, `book_section`, `lighting`).
6. Tokens de cada cena cujo mapa existe (criado agora ou antes e não apagado): uma linha por posição, chave `cena/token#n`. Se a chave existe, pula (nunca move de volta nem reexibe um token que o mestre mexeu). Senão insere com `kind`, `label` (numerado quando há mais de uma posição), `color` (padrão por kind: monstro `#b91c1c`, PNJ `#3b82f6`, custom `#a3a3a3`), `grid_col`/`grid_row`, `creature_size` = tamanho do compêndio se o slug é legível, senão `size` do arquivo, senão `medium`; `monster_slug`; `visible_to_players` (padrão false); `image_bucket`/`image_path` da arte; `created_by = auth.uid()`. A inserção fica num bloco `begin ... exception` que só captura `monster not available in this campaign`: nesse caso grava sem `monster_slug` e registra aviso (D7). Qualquer outro erro desfaz tudo.
7. Encontros: insere os que não existem (`on conflict do nothing`), com o `map_id` da cena. Cena apagada pelo mestre: pula com aviso.
8. Book (se `p_book` não é nulo): upsert de `books`; se a versão mudou ou o livro é novo, apaga e regrava todas as seções (D9; o Book não é editável no app, então não há trabalho do mestre a perder).
9. Atualiza `starting_map_id` e `last_report`; devolve o relatório:

```json
{
  "install_id": "uuid",
  "starting_map_id": "uuid",
  "created": { "scenes": 2, "tokens": 8, "encounters": 1, "sections": 6 },
  "skipped": { "scenes": 0, "tokens": 0, "encounters": 0, "deleted_by_dm": 0 },
  "warnings": [{ "code": "monster_missing", "path": "scenes.1.tokens.0", "slug": "bk_ghoul" }]
}
```

Códigos de aviso: `monster_missing` (slug não existe ou não é legível: token instalado com o slug, sem ficha até o pacote do compêndio chegar), `monster_pack_not_in_campaign` (token instalado sem slug), `scene_deleted_by_dm`, `book_replaced`.

Tamanho da chamada: `adventure.json` até 2 MB mais `book.json` até 5 MB numa só chamada RPC. Se o limite de corpo da API do Supabase recusar, o Book passa para uma segunda função `install_book` na mesma lógica (risco R5).

### 4.3. Fase A4: encontros preparados e compartilhamento

**Migração `..._adventures_encounters_shares.sql` (MUDANÇA DE PERMISSÃO na política de storage: revisão do Opus e autorização do dono).**

- `open_encounter(p_map_id uuid, p_token_ids uuid[] default null)`: com a lista, entram só esses tokens mais os de jogador (`kind = 'player'` ou com `character_id`); sem a lista, comportamento atual. Troca de assinatura com `drop function` da antiga na mesma migração; `add_encounter_monsters` continua chamando com um argumento. Hoje "Start combat" num mapa instalado puxaria para o tracker todos os monstros escondidos das outras salas (D10).
- `start_adventure_encounter(p_encounter_id uuid, p_reveal boolean default false) returns uuid`, SECURITY INVOKER: resolve as chaves em ids por `adventure_objects`, chama `open_encounter(map, ids)`; se já há encontro ativo no mapa, acrescenta como combatentes os tokens da lista que ainda não estão nele (com stats do compêndio, como `open_encounter`); com `p_reveal`, marca esses tokens como visíveis.
- Reforços: o navegador chama `add_encounter_monsters` com `hp_max` = `hit_points` do compêndio (o mesmo que o painel do compêndio faz hoje) e `visible_to_players` do arquivo (padrão false). Slug ausente: botão desabilitado com o motivo.
- `book_shares`: `id`, `campaign_id`, `book_id`, `section_key`, `block_index`, `kind` (`read_aloud`, `image`, `handout`), `title`, `md` (cópia do texto no momento), `asset_path`, `shared_by`, `shared_at`. Membros leem (`is_campaign_member`), mestre faz tudo, entra no realtime. A cópia do texto garante que o jogador lê só o bloco mostrado, nunca o livro.
- Política de storage: membro lê objeto da área `gm` só se existe `book_shares` da campanha com aquele `asset_path` (função SECURITY DEFINER de booleano, mesmo padrão de `token_cell_revealed`). "Hide from players" apaga a linha e o acesso some (a URL assinada já emitida vale até expirar, no máximo 10 minutos para handouts).

## 5. Instalação: fluxo do mestre

1. Na página da campanha (mestre): botão "Install an adventure" na seção de mapas, e o passo `map` do trilho "Next step" ("Upload your first map") ganha uma segunda ação "Install an adventure" ao lado de "Upload a map" (`StepAction` passa a aceitar uma ação secundária). Rota: `/campaigns/[id]/adventures/install`.
2. Escolher o arquivo `.dndmod` (até 300 MB). O navegador descompacta (D14), valida (formato e coerência, todos os erros de uma vez, com o caminho do campo), lê cada imagem (`createImageBitmap`) e compara largura, altura e tipo com o declarado, calcula o SHA-256 (`crypto.subtle`).
3. Prévia (nada gravado ainda):
   - cabeçalho: título, edição, fonte, licença, níveis, versão, versão já instalada (se houver);
   - cenas em ordem com miniatura, grade (`20 x 15`, célula 70 px), células reveladas, tokens visíveis e escondidos, a cena inicial marcada;
   - monstros: uma linha por slug com o resultado da consulta a `compendium_monsters` (em lotes) e aos vínculos `compendium_pack_campaigns` da campanha: `found`, `missing from compendium` (aviso) e `pack not linked to this campaign` (aviso com instrução: ligar o pacote em `/admin/compendium`);
   - links do Book para o compêndio que não resolvem (aviso);
   - reinstalação: "N new scenes, N new tokens, N already installed, N deleted by you (not restored), Book 1.0.0 -> 1.1.0";
   - erros bloqueiam o botão "Install"; avisos não.
4. "Install": envia as imagens ao bucket privado (caminho com hash; "já existe" conta como sucesso), com barra de progresso; depois chama `install_adventure`. Falha no meio do upload ou na função: nada aparece na campanha; as imagens já enviadas são reaproveitadas na próxima tentativa (mesmo hash). Limpeza de imagem órfã fica para depois (R7).
5. Resultado: relatório e "Open the starting scene" (vai ao mapa inicial). No trilho "Next step", os passos `map` e `reveal` ficam feitos pela instalação; o passo `grid` só conta como feito se a célula não é 64 px ou há offset (regra atual de `deriveFirstSession`), então a A2 passa a considerar calibrado todo mapa com `image_bucket = 'adventure-assets'`. O mestre vê os tokens escondidos com a marca de escondido de hoje; os jogadores veem só a cena inicial, só a área revelada e só os tokens visíveis nela.

Regras:

- Só o mestre da campanha instala (função e políticas). Administrador do site não ganha nada a mais aqui.
- Idempotente e aditiva: reinstalar o mesmo pacote não muda nada; uma versão nova só acrescenta cenas, tokens e encontros de chaves novas e substitui o Book. Nunca apaga, nunca move, nunca reexibe, nunca refaz a névoa, nunca recria o que o mestre apagou (D8).
- Desinstalar não existe na v1: o mestre apaga mapas como hoje. Apagar um mapa de aventura não apaga a imagem do bucket privado (outra cena ou reinstalação pode usar o mesmo hash); `DeleteMapButton` passa a olhar `image_bucket` e só remove objetos do bucket `maps`.

## 6. Na mesa

### 6.1. Mapa

- A página do mapa gera URL assinada (`createSignedUrl`, 1 hora) quando `image_bucket = 'adventure-assets'`, no servidor com a sessão do usuário. O `Board` troca `getPublicUrl` dos tokens por um mapa de URLs assinadas em lote (`createSignedUrls`), renovado aos 50 minutos ou no erro de carregamento da imagem.
- Mestre: botão "Show to players" / "Hide from players" no cabeçalho do mapa (coluna `maps.visible_to_players`). Na lista de mapas da campanha, mapas escondidos aparecem só para o mestre, com a marca "Hidden".
- "Scene notes" (mestre): painel com Intro, Purpose, Outcomes e "Open in Book" (seção da cena).
- Pins (mestre): camada ligável "Pins" no tabuleiro; clicar mostra nome, nota e "Open in Book". Jogadores não veem pins na v1 (D16).
- Token de aventura selecionado (mestre): a nota (`gm_note`) aparece no painel do token.

### 6.2. Book (A3)

- Nova aba `Book` ao lado de `Table` e `Compendium` em `MapTable`, só para o mestre e só quando a campanha tem livro instalado. Com a aba aberta em `xl`, a coluna lateral passa de 20rem para 28rem (leitura confortável); fecha de volta ao trocar de aba.
- Topo: seletor de livro (se houver mais de um), busca ("Search the book", tecla `/` com a aba aberta), resultados com título da seção e trecho; busca no banco por `book_sections.search` com prefixo, como a do compêndio.
- "For this scene": as seções com `scene_key` do mapa aberto ficam fixadas no topo. O índice (capítulos e seções, níveis 1 a 3, recolhíveis) vem abaixo.
- Leitura: título, blocos na ordem. `markdown` pelo `CompendiumMarkdown`, com o parser estendido só no Book para os kinds `scene`, `encounter` e `section`: link do compêndio abre a entrada na aba Compendium (ponte existente); `scene` vai ao mapa daquela cena (ou "Not installed"); `encounter` abre o cartão do encontro; `section` rola até a seção.
- `read_aloud`: caixa destacada com o rótulo "Read aloud"; ações "Send to table log" (publica no chat como mensagem do mestre; texto acima de 2000 caracteres é recusado com aviso) e, se `shareable`, "Show to players" (A4).
- `image`: miniatura com URL assinada; clique amplia. `handout`: cartão com título, texto e imagem, "Show to players" se `shareable` (A4).
- Cartão de encontro (A4): nome, dificuldade do autor, monstros com CA e PV do compêndio, notas, "Start encounter", "Start and reveal", "Bring reinforcements".
- Do mapa para o livro: "Open in Book" nas notas da cena e nos pins. Do livro para o mapa: links `scene` e o nome da cena no topo de cada seção ligada.

### 6.3. Jogadores

- Não veem a aba Book, nenhuma tabela de aventura, nem `gm_note`, notas, pins ou imagens do livro (RLS e storage, não só interface).
- Veem um handout compartilhado (A4) num painel "Handouts" da mesa, com o que foi mostrado e quando.
- Observação herdada (D10 do combate): o jogador pode ler no compêndio o stat block de um monstro cujo token ele vê, inclusive de um pacote `personal-copy` ligado à campanha. Aceito como hoje.

## 7. Validação

Três camadas com as mesmas regras:

1. Gerador do dono: JSON Schema desta pasta (forma) e o CLI da A1 (tudo).
2. Navegador (prévia): o mesmo módulo TypeScript do CLI, mais as checagens que só o navegador faz (imagem real, compêndio do banco).
3. Banco: `install_adventure` repete forma, limites e referências.

Módulo puro `app/src/lib/adventures/` (A1): schemas zod `.strict()` (o mesmo padrão de `app/src/lib/compendium/schemas/`), `validateAdventurePackage(files)` que devolve `{errors, warnings}` com caminho e mensagem em inglês, funções puras reaproveitadas pela instalação (`expandFog`, `tokenFootprint`, `numberedLabels`, `gridDimsFor` existente).

CLI: `app/scripts/validate-adventure.ts`, rodado com `npm run adventure:validate -- caminho.dndmod` ou uma pasta descompactada; opção `--compendium export.json` (arquivo do "Export JSON" de um pacote) para conferir slugs sem banco. Saída com código 0 (sem erro), 1 (erros), 2 (arquivo ilegível). Roda no PC do dono, sem rede e sem credencial.

## 8. Testes

Vitest (A1, A3):

- `docs/adventure-templates/adventure.json` e `book.json` passam no zod e nos JSON Schemas (o teste roda os dois, para os schemas da documentação nunca divergirem do código; D13).
- Um caso que falha para cada linha de "Erros comuns" do README, com a mensagem esperada.
- Fórmula da grade igual a `gridDimsFor`; expansão da névoa; pegada por tamanho; rótulos numerados; limites.
- Parser do Book: `[[scene:...]]` etc. viram links só no modo Book; no compêndio e no chat continuam texto; HTML continua texto.

pgTAP (A2, A4), em `app/supabase/tests/adventure_install.test.sql` e `adventure_encounters.test.sql`:

- Mestre instala o exemplo: 2 mapas, grade e névoa exatas, 8 tokens com `visible_to_players` certo, 1 encontro, 6 seções; o mapa inicial é o mais recente e o único visível aos jogadores.
- Segunda chamada igual: nenhuma linha nova, relatório com tudo pulado. Mestre move e revela um token, apaga outro, mexe na névoa: reinstalar não desfaz nada nem recria o apagado. Versão nova com cena nova: só ela entra; Book substituído só quando a versão muda.
- Jogador e mestre de outra campanha chamando a função: `not the campaign dm`; `anon` sem `execute`.
- Jogador não lê `adventure_installs`, `adventure_objects`, `adventure_encounters`, `books`, `book_sections` (0 linhas) nem grava nelas; não lê mapa escondido nem token visível e revelado de mapa escondido; não lê tokens escondidos nem sob névoa (regras atuais continuam).
- Storage: jogador não lê `gm/`; lê `table/` só de mapa visível; membro de outra campanha não lê nada; jogador não grava.
- Slug de pacote não ligado: token sem slug e aviso; slug inexistente: token com slug e aviso; outro erro desfaz tudo.
- Recusas: campo desconhecido, regex, limites (51 cenas, 301 tokens numa cena), célula fora da grade, `cols` errado, `storage_path` de outra campanha.
- `campaign_id` inconsistente entre pai e filho recusado pelos gatilhos.
- A4: `open_encounter` com lista só põe os tokens listados e os de jogador; sem lista, os testes atuais de combate continuam passando; `start_adventure_encounter` acrescenta a um encontro ativo sem duplicar; `book_shares`: membro lê, não grava; objeto do handout legível só depois do compartilhamento e não depois de apagado.

## 9. Fases

| Fase | Entrega | Tamanho | Migração |
|---|---|---|---|
| A1 | Formato `schema_version 1` congelado, módulo `app/src/lib/adventures/` (zod, validador puro), CLI `adventure:validate`, testes Vitest, schemas e exemplos desta pasta testados | M | Nenhuma |
| A2 | Instalador: rota de instalação com prévia, upload privado, `install_adventure`, mapas com grade e névoa, tokens escondidos, notas e pins do mestre, "Show to players" do mapa, URLs assinadas no mapa e nos tokens, ação no "Next step", tabelas do Book já gravadas | G | **Sim: bucket privado e políticas de storage, `maps.visible_to_players` com troca de política de leitura e de `token_cell_revealed`, coluna `image_bucket`, 5 tabelas, função. Mudança de permissão: revisão do Opus e autorização do dono** |
| A3 | Aba Book: índice, busca, "For this scene", leitura com links, "Send to table log", "Open in Book" nas notas e pins | M | Pequena ou nenhuma (índice de busca já vem na A2; só se a busca pedir ajuste) |
| A4 | Encontros preparados (cartão, "Start encounter", reforços), `open_encounter` com lista, handouts e blocos compartilháveis, painel "Handouts" dos jogadores | M | **Sim: troca de assinatura de `open_encounter`, `start_adventure_encounter`, `book_shares`, política de storage para handout. Mudança de permissão: revisão do Opus e autorização do dono** |

Ordem: A1, A2, A3, A4. O dono pode gerar e validar pacotes desde a A1; o primeiro teste real de instalação é na A2. Até a A4, o mestre não deve usar "Start combat" num mapa de aventura com monstros em várias salas (todos entrariam no tracker); a A2 mostra esse aviso no cartão de combate dos mapas instalados.

## 10. Segurança e licença

- Conteúdo comercial nunca no repositório: o código só conhece o formato; testes usam os exemplos sintéticos; `.dndmod` e `book.json` reais entram no `.gitignore` da raiz (`*.dndmod`) na A1.
- Imagens de pacote só em bucket privado com URL assinada; nenhuma URL pública para conteúdo `personal-copy`.
- Texto do Book só em tabelas sem leitura para jogador; compartilhar copia só o bloco escolhido.
- Markdown nunca vira HTML (parser existente); nada de URL externa no formato.
- A função de instalação valida de novo no banco e roda como o próprio mestre (INVOKER).
- As duas migrações com mudança de permissão (A2 e A4) passam por revisão do Opus e autorização explícita do dono antes de ir para produção.

## 11. Decisões para o dono

Padrão: aceitar a recomendação. Responda só as que quiser mudar.

| # | Decisão | Recomendação | Alternativas |
|---|---|---|---|
| D1 | Forma do pacote | (a) zip `.dndmod` com `adventure.json` único, `book.json` e `images/` | (b) zip com `manifest.json` + `scenes/*.json` (roteiro 5.8); (c) JSON único com imagens em base64; (d) JSON com URLs de imagem externas |
| D2 | Onde guardar o Book | (a) tabelas `books` + `book_sections` | (b) um jsonb em `adventure_installs` (sem busca indexada, baixa o livro inteiro) |
| D3 | Escopo do Book | (a) cópia por campanha (RLS simples por `campaign_id`) | (b) biblioteca do dono ligada a campanhas, como os pacotes do compêndio (sem duplicar texto; RLS mais complexa) |
| D4 | Imagens | (a) bucket privado novo `adventure-assets` com URL assinada; `maps`/`tokens` intocados | (b) tornar `maps` e `tokens` privados (migra todo mapa existente e toda leitura); (c) usar os buckets públicos (não recomendado: imagem de livro comercial com URL pública) |
| D5 | Mapa do mestre (`gm_asset`) | DECIDIDO pelo dono: (b) só um mapa por cena; `gm_asset` e `use: gm-map` saem do formato | (a) mapa separado do mestre |
| D6 | Formatos de imagem | (a) PNG, JPEG e WebP (5etools usa WebP) | (b) só PNG e JPEG, como o upload manual (o gerador converte) |
| D7 | Monstro ausente no compêndio | (a) instala com aviso; slug inexistente fica no token, pacote não ligado tira o slug | (b) bloquear a instalação até tudo existir; (c) sempre token livre sem slug |
| D8 | Reinstalação e objetos apagados pelo mestre | (a) nunca recriar | (b) recriar; (c) botão "Restore missing" numa fase futura |
| D9 | Book numa versão nova | (a) substituir as seções quando `version` muda | (b) nunca tocar depois da primeira instalação; (c) sempre substituir |
| D10 | Começar encontro preparado | (a) `open_encounter` com lista de tokens + `start_adventure_encounter` | (b) deixar `open_encounter` como está (todos os monstros do mapa entram); (c) só função nova, sem mexer em `open_encounter` (duplica lógica) |
| D11 | Segurança da função de instalação | (a) SECURITY INVOKER | (b) SECURITY DEFINER com checagens próprias |
| D12 | Visibilidade de mapa | (a) `maps.visible_to_players`; cenas instaladas nascem escondidas, menos a inicial | (b) todas visíveis como hoje (spoiler de nomes e imagens) |
| D13 | Validador | (a) zod no app (padrão do compêndio) e teste que roda também os JSON Schemas da documentação (devDependency `ajv`) | (b) gerar o JSON Schema a partir do zod (`zod-to-json-schema`); (c) só zod, schemas da doc à mão sem teste |
| D14 | Leitura do zip | (a) `fflate` (pequena, sem dependências, navegador e Node) | (b) `jszip`; (c) aceitar só pasta descompactada no CLI e zip só no navegador |
| D15 | Cena inicial | (a) criada por último (vira o mapa mais recente) e redirecionamento após instalar | (b) coluna `campaigns.active_map_id` agora (é parte do 5.4, "cena que os jogadores veem") |
| D16 | Pins | (a) só o mestre na v1 | (b) pin com `visible_to_players` desde já |
| D17 | Cor padrão dos tokens | (a) monstro `#b91c1c`, PNJ `#3b82f6`, custom `#a3a3a3` | (b) todos `#3b82f6` (padrão da tabela) |
| D18 | Texto para ler em voz alta | (a) "Send to table log" já na A3 e "Show to players" na A4 | (b) só "Show to players" na A4 |

### Decisões do dono (2026-12-02)

| # | Decisão | Efeito |
|---|---|---|
| D19 | Mapas em versão única, sem mapa separado do mestre | `map.gm_asset` e `use: gm-map` removidos do formato, dos schemas e do exemplo; `maps.gm_image_path` não existe |
| D20 | Só grade quadrada, sem hexagonal | `grid.type` é a constante `"square"`; hexagonal é erro de validação (já era; nenhum campo hex existe) |
| D21 | Book é somente consulta (sem edição; no máximo comentários no futuro) | Book substituído por inteiro quando a `version` muda (D9); nenhuma coluna ou política de escrita para texto do Book |
| D22 | Primeira aventura pequena, níveis 1 a 5 | O formato continua aceitando `levels` de 1 a 20; o limite de 5 vale só para a aventura de teste do dono |
| D23 | Prefixo de slugs `bk_` | `adventure.slug`, `book.slug`, `book.adventure` e slugs de monstros do pacote de compêndio usam `bk_` |
| D24 | CLI da A1: `npm run adventure:validate -- <arquivo.dndmod ou pasta>`; módulo em `app/src/lib/adventures/` | Substitui o nome `validate:adventure` e o caminho `lib/adventure/` citados antes nas seções 7 e 9 (já ajustadas) |

## 12. O que o gerador do dono deve produzir

1. Um zip `.dndmod` com `adventure.json` na raiz, `book.json` na raiz (se houver livro) e só imagens declaradas sob `images/`.
2. `adventure.json` que passa em `adventure.schema.json`; `book.json` que passa em `book.schema.json`.
3. `adventure.slug`, `book.slug` e `book.adventure` com o prefixo do seu pacote (ex.: `bk_`), `license: "personal-copy"`, `edition` e `source` corretos, `version` subindo a cada envio.
4. Chaves estáveis (kebab-case) para cenas, tokens, encontros, pins, seções e handouts, iguais entre versões.
5. Para cada mapa: asset com `width`/`height` reais; grade quadrada com `cols`/`rows` pela fórmula; offsets normalizados; um único mapa por cena.
6. Névoa: `enabled: true` e só a área de entrada revelada.
7. Tokens: `monster_slug` exatamente como no seu pacote do compêndio; `size` quando não houver slug; posições `[col,row]` com a pegada dentro da grade; `visible_to_players` ausente (escondido) exceto o que o grupo vê ao chegar; nenhum PV ou estatística.
8. Encontros com chaves de tokens da mesma cena e reforços por slug.
9. Book: seções com nível 1 a 3 sem pular, blocos `read_aloud` para texto de ler em voz alta, tabelas Markdown, links `[[kind:slug|Nome]]` e `[[scene|encounter|section:...|Nome]]` que resolvem, `shareable: true` só em handouts e trechos que podem ir para os jogadores.
10. Nada de HTML, link externo, `![...]`, `>`, campo desconhecido ou enum com maiúscula.
11. Rodar o validador (JSON Schema hoje, CLI da A1 depois) e enviar só com zero erros; mandar junto a saída dos avisos.
12. Antes de instalar: importar o pacote `bk_` de monstros no compêndio e ligá-lo à campanha.

## 13. Perguntas em aberto para o dono

1. (Respondida, ver D19) Mapa único por cena, sem versão do mestre.
2. (Respondida, ver D19) Só grade quadrada.
3. O prefixo do seu pacote de compêndio é `bk_` para todos os livros ou um por livro (`bkmm_`, `bkphb_`)? O formato aceita vários em `compendium_prefixes`.
4. A primeira aventura de teste tem quantas cenas, tokens e quantos MB de imagem? Serve para conferir os limites (50 cenas, 2000 tokens, 300 MB).
5. Quer que os jogadores vejam pins (nomes de lugar) já na v1?
6. (Respondida, ver D19) O Book é só consulta; se um dia ganhar comentários, eles ficam em tabela própria e D9 continua valendo.
7. Uma campanha com duas aventuras instaladas ao mesmo tempo é caso real? O formato aceita; a interface mostra um seletor de livro.
8. Tamanho de mapa: algum passa de 16384 px num lado ou de 20 MB? Se sim, o gerador precisa reduzir e reescalar a grade.

## 14. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | Mudanças de permissão (bucket privado, leitura de mapas, storage de handout) com erro de política expõem conteúdo comercial ou escondem o mapa do jogador | Revisão do Opus, autorização do dono, pgTAP de cada caso da seção 8 antes de produção |
| R2 | Jogador baixa a imagem inteira do mapa e vê salas ainda cobertas pela névoa (já acontece hoje com qualquer mapa) | Mapa único: o gerador deve produzir o mapa sem legendas que entreguem a cena; a névoa por imagem fica fora do escopo |
| R3 | "Start combat" num mapa instalado puxa todos os monstros escondidos para o tracker até a A4 | Aviso no cartão de combate dos mapas instalados na A2; A4 resolve |
| R4 | Gerador erra slugs e os tokens chegam sem ficha | Prévia lista cada slug; `--compendium` no CLI confere offline; slug inexistente fica no token e passa a funcionar quando o pacote for importado |
| R5 | Corpo da chamada RPC grande demais (Book de 5 MB) | Plano B: `install_book` separada; medir com o primeiro pacote real |
| R6 | URL assinada expira no meio da sessão | Renovação aos 50 minutos e no erro de carregamento |
| R7 | Imagens órfãs no bucket após instalação que falhou ou mapa apagado | Reaproveitadas na próxima tentativa pelo hash; limpeza por campanha numa fase futura |
| R8 | Pacote real vazar para o repositório | `*.dndmod` no `.gitignore`; exemplos só sintéticos; README e spec dizem onde o conteúdo vive |
| R9 | Validador do navegador e função do banco divergirem | Mesmos casos de teste nas duas camadas (Vitest e pgTAP); a lista de chaves permitidas vem do mesmo documento |
| R10 | Dados do 5etools com estrutura diferente da esperada (grade, tags) | As dicas do README são orientação; o contrato é o schema; o validador mostra o campo exato |
| R11 | Instalação longa (muitas imagens) no navegador | Upload com progresso e retomada por hash; a transação do banco só começa depois de todas as imagens |
