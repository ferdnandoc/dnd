# Modelos de pacote de aventura e Book

Formato de arquivo para levar uma aventura pronta para uma campanha do VTT: mapas já com grade, névoa inicial, monstros escondidos no lugar certo, encontros preparados e um livro de consulta do mestre (o **Book**).

**Vai criar uma aventura? Comece pelo [GUIA-PARA-MODELOS.md](GUIA-PARA-MODELOS.md).** Este README é a referência campo a campo.

Estado: **`schema_version: 1`, em uso**. O validador roda no seu PC e no navegador, o instalador fica em `/campaigns/{id}/adventures/install` e a biblioteca do site em `/admin/adventures`. Desenho original: `docs/superpowers/specs/2026-12-02-aventuras-books-design.md`.

Acrescentado em 2026-12-24, tudo opcional (pacotes antigos continuam valendo): `walls`, `lights`, `sound_theme`, luz carregada por token e efeito real de `lighting.ambient`. Precisa da migração `20270103160000_adventure_walls_lights.sql`; um banco sem ela recusa só os pacotes que usam os campos novos.

| Arquivo | O que é |
|---|---|
| `adventure.json` | Aventura mínima completa e válida: 2 cenas, mapas, grade, névoa inicial, tokens de monstros escondidos por slug do compêndio, 1 encontro preparado, notas do mestre, pins |
| `GUIA-PARA-MODELOS.md` | Passo a passo para uma IA ou pessoa criar uma aventura do zero |
| `exemplo-completo/` | Aventura com paredes, portas, janela, luzes, som, encontros e Book. Copie esta |
| `monstros-srd.md`, `srd-slugs.json` | Slugs do SRD que existem na plataforma |
| `book.json` | Livro de consulta ligado à aventura: 3 capítulos, seções, texto para ler em voz alta, tabela, imagem, handout, links |
| `adventure.schema.json` | JSON Schema (draft 2020-12) do `adventure.json` |
| `book.schema.json` | JSON Schema (draft 2020-12) do `book.json` |

Todo o conteúdo dos exemplos é sintético (homebrew escrito do zero). Os monstros, magias e itens citados são do SRD 5.2.1 e existem no seed do projeto, então o exemplo instala em qualquer banco.

## Licença: o que nunca entra no repositório

- Conteúdo de livro comercial (texto, mapas, imagens, nomes de cena copiados) é **uso privado**: vive no seu disco, no seu Drive e no banco da sua campanha, nunca neste repositório, nunca num pacote compartilhado, nunca num issue ou PR.
- No repositório só entram o formato, os schemas e exemplos sintéticos como os desta pasta.
- Pacote gerado de livro seu: `"license": "personal-copy"`. Pacote seu de verdade (homebrew): `"own"`. SRD: `"cc-by-4.0"` com a atribuição exigida.
- Um pacote `personal-copy` usa monstros do seu pacote de compêndio `personal-copy` (prefixo como `bk_`), que precisa estar ligado à campanha em `/admin/compendium` (pacotes `personal-copy` nunca são públicos).

## Estrutura do pacote

Um arquivo zip com extensão `.dndmod`:

```
cripta-do-sino.dndmod            (zip comum, sem senha, sem pasta raiz extra)
  adventure.json                 obrigatório
  book.json                      opcional (sem ele não há Book)
  images/maps/capela.webp        mapas que os jogadores veem
  images/tokens/irmao-tobias.png arte de token (opcional)
  images/book/sino-rachado.jpg   ilustrações do Book
  images/handouts/carta.jpg      handouts
```

Regras:

1. `adventure.json` e `book.json` ficam na raiz do zip, não dentro de uma pasta.
2. Toda imagem fica sob `images/` e é declarada uma vez em `assets` do `adventure.json`. Arquivo no zip que não está em `assets`, ou asset sem arquivo, é erro.
3. Nenhum outro arquivo é aceito (`.DS_Store`, `Thumbs.db`, `__MACOSX/` também são erro: gere o zip pelo seu gerador, não pelo Finder).
4. Nomes de arquivo só com `a-z`, `0-9`, `-`, `_` e `/`, extensão `.png`, `.jpg`, `.jpeg` ou `.webp`, tudo minúsculo.
5. JSON em UTF-8, sem BOM, sem comentários, sem vírgula final.

## Decisões do dono (2026-12-02)

- Um único mapa por cena (sem versão separada do mestre).
- Só grade quadrada.
- O Book é somente consulta: sem edição no app (no máximo comentários, no futuro).
- Primeira aventura pequena, níveis 1 a 5 (o formato aceita 1 a 20).
- Prefixo de slugs: `bk_`.

## Validador local (fase A1)

Roda no seu PC, sem rede, sem banco e sem credencial. A partir de `app/`:

```
npm install
npm run adventure:validate -- caminho/aventura.dndmod
npm run adventure:validate -- caminho/pasta-descompactada
npm run adventure:validate -- ../docs/adventure-templates      # só os JSON (sem imagens)
```

Aceita um `.dndmod` ou uma pasta com `adventure.json`, `book.json` e `images/`. Cada problema sai numa linha com o caminho do campo, por exemplo `ERROR scenes[1].tokens[0].positions[0]: token footprint (large, 2x2) does not fit the grid (code token_out_of_grid)`. Código de saída: 0 sem erros (avisos não contam), 1 com erros de validação, 2 arquivo ou pasta ilegível. Opções: `--json` (saída em JSON), `--no-warnings`, `--lang pt` (mensagens em português).

Conferências além do JSON Schema: chaves únicas, referências entre cenas, tokens, encontros e seções, imagens do zip contra `assets` (existência, tipo e tamanho reais lidos do cabeçalho), fórmula da grade, pegada dos tokens, névoa dentro da grade, prefixos de slug, links do Book, nada de PV no arquivo, limites de tamanho. Para ver quais formas o schema aceita, o código fica em `app/src/lib/adventures/`.

## Montar o pacote

```
npm run adventure:pack -- caminho/pasta caminho/aventura.dndmod
npm run adventure:pack -- caminho/pasta caminho/aventura.dndmod --draw-maps
```

Valida e escreve o `.dndmod`. Com erro, não escreve nada (código 1). Com `--draw-maps`, desenha em PNG os mapas declarados cujo arquivo não existe, no tamanho declarado: chão onde dá para chegar, rocha no resto, paredes, portas e janelas. Uma imagem que já existe nunca é trocada.

### Conferir o compêndio offline (`--compendium-slugs`)

O validador não consulta o banco. Para saber, antes de enviar o arquivo, quais slugs de monstro, magia, item e demais entradas o pacote usa e **não existem** no seu compêndio, dê a ele uma lista de slugs conhecidos:

```
npm run adventure:validate -- caminho/aventura.dndmod --compendium-slugs slugs.json
```

Formato de `slugs.json`: um objeto com uma lista por categoria, com os mesmos nomes dos links `[[tipo:slug]]` (`monster`, `spell`, `item`, e as outras categorias como `feat`, `condition`, `class`...). Categoria ausente do arquivo **não é conferida** (sai como "not checked"), nunca como faltante.

```json
{ "monster": ["goblin", "bk_ghoul-da-cripta"], "spell": ["fireball"], "item": ["srd_crowbar"] }
```

Para gerar o arquivo, rode no SQL Editor do Supabase (ou `psql`) do seu projeto, como dono (vê todos os packs):

```sql
select jsonb_object_agg(kind, slugs)
from (select kind, jsonb_agg(slug order by slug) as slugs
      from public.compendium_index
      group by kind) t;
```

Copie o JSON do resultado para `slugs.json`. É só leitura; o CLI nunca acessa o banco. A saída lista cada faltante com a cena, o encontro ou a seção do Book onde é usado, e uma lista limpa por categoria (um slug por linha) para levar ao gerador. Faltante é **aviso**: o código de saída não muda (0 sem erros de validação, 1 com erros, 2 arquivo ilegível, inclusive o `slugs.json`). Com `--json` a saída ganha o campo `compendium`.

A página de instalação (`/campaigns/{id}/adventures/install`) faz a mesma conferência sozinha, contra o que o mestre consegue ler no compêndio, e mostra "What is missing from the compendium" com o botão "Copy list". Diferença: ela também separa o que existe mas está num pack não ligado à campanha.

## Como validar só a forma (sem o validador)

Com Node (sem instalar nada no projeto):

```
npx ajv-cli@5 validate --spec=draft2020 --strict=false -s adventure.schema.json -d adventure.json
npx ajv-cli@5 validate --spec=draft2020 --strict=false -s book.schema.json -d book.json
```

Com Python (`pip install jsonschema`; é o caminho conferido: os dois exemplos passam sem erro com `jsonschema` 4.26):

```python
import json
from jsonschema import Draft202012Validator
for name in ("adventure", "book"):
    schema = json.load(open(f"{name}.schema.json", encoding="utf-8"))
    doc = json.load(open(f"{name}.json", encoding="utf-8"))
    for e in Draft202012Validator(schema).iter_errors(doc):
        print(name, list(e.absolute_path), e.message)
```

O JSON Schema confere a forma de cada campo. As regras entre campos (chave repetida, referência a cena inexistente, token fora da grade, link quebrado, imagem com tamanho diferente do declarado) não cabem em JSON Schema: estão na checklist abaixo e o validador da fase A1 (`npm run adventure:validate -- caminho.dndmod`, já disponível; veja "Validador local") confere todas.

## Convenções gerais

- **Chave** (`key`, `id` de asset e de seção): kebab-case minúsculo, `^[a-z0-9]+(-[a-z0-9]+)*$`, até 60 caracteres. É a identidade do objeto entre versões do pacote: o instalador reconhece numa reinstalação o que já instalou pela chave. Não mude chaves entre versões.
- **Slug com prefixo** (`adventure.slug`, `book.slug`, `book.adventure`): `^[a-z0-9]{1,15}_[a-z0-9]+(-[a-z0-9]+)*$`, por exemplo `bk_cripta-do-sino` ou `homebrew_cripta-do-sino`. O prefixo é obrigatório.
- **Slug do compêndio** (`monster_slug`): exatamente como está no banco, `^[a-z0-9]+([_-][a-z0-9]+)*$`. SRD sem prefixo (`goblin-warrior`, `skeleton`), itens SRD com `srd_` (`srd_crowbar`), livro seu com o prefixo do pacote (`bk_goblin`).
- **Enums** sempre em minúsculas e exatamente como na tabela (`"monster"`, não `"Monster"`; `"2024"` como texto, não número).
- **Campos desconhecidos são erro** em todos os objetos (schema estrito). Não existe campo "extra" livre.
- **Coordenadas** `[col, row]`, inteiros, 0-based, a partir da primeira célula completa no canto superior esquerdo (depois do offset).
- **Texto de uma linha** (`label`, `name`): 1 a 80 caracteres, sem espaço nas pontas, sem quebra de linha nem tab.
- Opcional ausente é ausente: não mande `null` nem `""` no lugar de um campo opcional.

## adventure.json campo a campo

### Raiz

| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| `$schema` | texto | não | Ignorado; útil para o editor achar o schema |
| `format` | `"dnd-vtt-adventure"` | sim | Constante |
| `schema_version` | `1` | sim | Número, não texto |
| `adventure` | objeto | sim | Manifesto (abaixo) |
| `assets` | lista | sim | 1 a 300 imagens |
| `scenes` | lista | sim | 1 a 50 cenas, na ordem em que aparecem para o mestre |
| `encounters` | lista | não | Até 100 encontros preparados |

### `adventure` (manifesto)

| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| `slug` | slug com prefixo | sim | Identidade da aventura na campanha. Reinstalar com o mesmo slug é atualização aditiva |
| `title` | texto 1 a 120 | sim | |
| `edition` | `"2024"` ou `"2014"` | sim | Texto |
| `source` | sigla 1 a 16 `[A-Za-z0-9]` | sim | Sigla do livro de origem (`HB` para homebrew) |
| `license` | `"personal-copy"`, `"own"`, `"cc-by-4.0"` | sim | Livro comercial seu: `personal-copy` |
| `attribution` | texto até 1000 | sim | Pode ser `""`. Obrigatório de fato com `cc-by-4.0` |
| `version` | `"M.m.p"` | sim | Suba a versão a cada novo envio; o Book é substituído quando ela muda |
| `summary` | texto até 1000 | não | Aparece na prévia |
| `levels` | `{min, max}` 1 a 20 | sim | `min <= max` |
| `starting_scene` | chave | sim | Chave de uma cena de `scenes` |
| `sound_theme` | chave | não | Tema sonoro geral (ver "Som") |
| `compendium_prefixes` | lista de `""` ou `"xx_"` | sim | Prefixos de slug que o pacote usa (`""` = SRD). Slug de monstro ou link com outro prefixo é erro |
| `converter` | `{name, version}` | sim | Nome e versão do seu gerador, para diagnóstico |

### `assets[]`

| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| `id` | chave | sim | Único na lista |
| `path` | texto | sim | `images/...` dentro do zip, minúsculo, `.png`/`.jpg`/`.jpeg`/`.webp` |
| `media_type` | `image/png`, `image/jpeg`, `image/webp` | sim | Tem de bater com o conteúdo do arquivo (o validador lê o cabeçalho) |
| `width`, `height` | inteiro 1 a 16384 | sim | Tamanho REAL em pixels do arquivo. O validador lê a imagem e compara |
| `use` | `map`, `token`, `book-image`, `handout` | sim | Decide onde a imagem é guardada e quem pode lê-la (ver "Imagens") |

Limite por imagem: 20 MB (o mesmo do upload de mapa atual).

### `scenes[]`

Cada cena vira um mapa (`maps`) na campanha.

| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| `key` | chave | sim | Única entre as cenas |
| `name` | texto 1 a 80 | sim | Nome do mapa |
| `map.asset` | id de asset `use: map` | sim | O mapa da cena. É um só, igual para mestre e jogadores: não existe versão separada do mestre. Sem legendas que entreguem a cena (a névoa esconde o resto) |
| `grid` | objeto | sim | Abaixo |
| `fog` | objeto | sim | Abaixo |
| `lighting.ambient` | `bright`, `dim`, `dark` | não | Luz do ambiente do mapa novo. Padrão `bright`. Reinstalar não muda um mapa que já existe |
| `walls` | lista até 500 | não | Paredes, portas e janelas (abaixo) |
| `lights` | lista até 200 | não | Fontes de luz fixas (abaixo) |
| `sound_theme` | chave | não | Tema sonoro do mapa, no lugar do geral |
| `notes` | `{intro_md?, purpose_md?, outcomes_md?}` | sim (pode ser `{}`) | Só o mestre vê. Markdown seguro, até 5000 cada |
| `book_section` | id de seção do `book.json` | não | Atalho "Open in Book" da cena |
| `pins` | lista até 100 | não | Lugares nomeados, só o mestre vê: um número no mapa e a lista em "Scene notes" |
| `tokens` | lista até 300 | sim (pode ser `[]`) | Abaixo |

#### `grid`

```
        offset_x_px
        |<-->|
  +-----+----+----+----+---   <- borda da imagem
  |     |    |    |    |      offset_y_px = 0 neste desenho
  |     | 0,0| 1,0| 2,0|
  +-----+----+----+----+---
  |     | 0,1| 1,1| 2,1|        cada célula = cell_size_px
```

| Campo | Regra |
|---|---|
| `type` | Só `"square"`. Grade hexagonal não existe no formato e é erro |
| `cell_size_px` | 16 a 400. Tamanho de uma célula de 5 pés na imagem, em pixels da imagem |
| `offset_x_px`, `offset_y_px` | 0 até `cell_size_px - 1`. Onde começa a primeira linha de grade. Se seu dado tem offset negativo ou maior que a célula, normalize: `offset mod cell_size_px` |
| `cols` | Exatamente `ceil((width - offset_x_px) / cell_size_px)` do asset do mapa |
| `rows` | Exatamente `ceil((height - offset_y_px) / cell_size_px)` |

A fórmula é a mesma de `gridDimsFor` (`app/src/lib/gridDims.ts`), usada pelo upload e pelo tabuleiro: uma célula parcial na borda conta, para a névoa cobrir a imagem inteira. Máximo 300 colunas e 300 linhas.

#### `fog`

| Campo | Regra |
|---|---|
| `enabled` | `true` para cena com névoa (o normal). `false` = jogadores veem tudo |
| `revealed_rects` | `[[col0, row0, col1, row1], ...]`, inclusivo, `col0 <= col1`, `row0 <= row1`, dentro da grade. Até 500 |
| `revealed_cells` | `[[col, row], ...]` dentro da grade. Até 10000 |

O instalador expande retângulos e células, tira repetidas e grava em `maps.fog_revealed_cells` (`[[col,row], ...]`). Tudo que não foi revelado começa coberto. Reinstalar nunca mexe na névoa de um mapa que já existe.

#### `walls[]`

`{points, kind?, open?, secret?}`. Uma linha de n pontos vira n - 1 segmentos em `map_walls`.

| Campo | Regra |
|---|---|
| `points` | 2 a 200 pontos `[x, y]` em quadrados, no **canto** das células: `[0, 0]` é o canto superior esquerdo da célula `[0, 0]` e `[cols, rows]` o canto inferior direito. Aceita fração. Dois pontos seguidos não podem ser iguais |
| `kind` | `wall` (padrão), `door` ou `window`. Porta tem exatamente 2 pontos |
| `open` | Só em porta. Padrão `false` |
| `secret` | Só em porta. Só muda o mapa desenhado por `adventure:pack`, que a mostra como parede. Na mesa ela é uma porta comum, e o contorno das paredes só o mestre vê |

Até 500 segmentos por cena. Avisos do validador: porta sobre uma parede não cortada (`door_over_wall`), porta com ponta solta (`door_detached`), token ou pin murado em relação às células reveladas (`unreachable`).

#### `lights[]`

| Campo | Regra |
|---|---|
| `cell` | `[col, row]`. A luz sai do centro da célula |
| `bright_ft` | 0 a 1000, em pés. Obrigatório |
| `dim_ft` | 0 a 1000, a penumbra **além** da luz plena. Padrão 0. Os dois não podem ser 0 |
| `kind` | `light` (padrão) ou `darkness` (escuridão mágica, só `bright_ft`) |
| `angle`, `rotation` | Cone de 10 a 360 graus (padrão 360) e direção de 0 a 359 (0 para cima, 90 direita) |
| `sharpness` | 0 a 100, nitidez da borda. Padrão 50 |
| `note` | 1 a 60 caracteres, só o mestre vê |

Paredes e luzes entram uma vez por cena. Reinstalar não devolve o que o mestre apagou. Uma versão nova do pacote acrescenta paredes e luzes a uma cena já instalada que não as tinha, a menos que o mestre já tenha desenhado as dele (a instalação avisa).

#### `pins[]`

`{key, name, cell: [col,row], note_md?, book_section?}`. `note_md` até 2000.

#### `tokens[]`

| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| `key` | chave | sim | Única dentro da cena |
| `kind` | `monster`, `npc`, `custom` | sim | `custom` = objeto ou marcador (baú, sino, armadilha). Mesmos valores da coluna `tokens.kind` |
| `monster_slug` | slug do compêndio | não | Proibido em `custom`. Com slug, tamanho e CA vêm do compêndio |
| `label` | texto 1 a 80 | sim | Com mais de uma posição, o instalador numera: `Rato gigante 1`, `Rato gigante 2` |
| `size` | `tiny` ... `gargantuan` | sem slug: sim | Com slug é ignorado se o monstro existir no compêndio (o tamanho do compêndio vence); serve de reserva e para o validador conferir a pegada |
| `color` | `#rrggbb` | não | Padrão: monstro `#b91c1c`, PNJ `#3b82f6`, custom `#a3a3a3` |
| `positions` | lista de `[col,row]`, 1 a 50 | sim | Uma cópia do token por posição. É assim que se põe quantidade |
| `visible_to_players` | booleano | não | **Padrão `false` (escondido)**. Só ponha `true` no que o grupo vê ao entrar |
| `gm_note` | texto até 1000 | não | Só o mestre vê, ao selecionar o token. Nunca é gravado na tabela `tokens` |
| `light` | `{bright_ft, dim_ft?}` | não | Luz que o token carrega (0 a 1000 pés). A de um token escondido não ilumina para os jogadores |
| `image` | id de asset `use: token` | não | Sem imagem: círculo colorido com a inicial |

Pegada (regra de 5e/5.5e, a mesma do gatilho `tokens_set_size_from_creature_size`): `tiny` meia célula (ocupa 1 célula para limites), `small` e `medium` 1x1, `large` 2x2, `huge` 3x3, `gargantuan` 4x4. A posição é a célula do canto superior esquerdo, e a pegada inteira tem de caber na grade: `col + pegada <= cols` e `row + pegada <= rows`. Dois tokens na mesma célula geram aviso, não erro.

Importante:

- **PV nunca vai no arquivo.** Não existe `hp`, `hit_points`, `ac`, `initiative` em token. Os PV vêm do compêndio no momento em que o combate começa. Campo assim é recusado como desconhecido.
- Um token escondido (`visible_to_players: false`) não chega ao jogador nem pela API. Um token visível sob névoa também não chega (RLS da névoa, migração `20261201140000_tokens_fog_rls.sql`): o jogador só lê token visível cuja célula do canto está revelada.

### `encounters[]`

| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| `key` | chave | sim | Única |
| `name` | texto 1 a 80 | sim | |
| `scene` | chave de cena | sim | |
| `difficulty` | texto até 80 | não | Texto livre do autor ("Moderada para 4 personagens de nível 1"). O app não calcula |
| `tokens` | lista de chaves de token da MESMA cena | sim | Todas as cópias de cada chave entram. Até 50 chaves |
| `reinforcements` | lista até 20 | não | `{monster_slug, label, positions, visible_to_players?}`: monstros que não estão no mapa e entram quando o mestre clica "Bring reinforcements". Total de posições por encontro até 50 |
| `notes_md` | Markdown até 5000 | não | |
| `sound_theme` | chave | não | Tema sonoro deste combate, no lugar do tema do mapa |
| `book_section` | id de seção | não | |

No jogo: "Start encounter" abre o combate só com os tokens listados mais os tokens dos jogadores, e os PV de cada monstro saem do compêndio. Reforços entram pela mesma função que o painel do compêndio usa hoje (`add_encounter_monsters`), escondidos por padrão.

### Som

O pacote só leva a chave do tema, nunca áudio. O instalador grava em cada mapa o tema da cena ou, na falta, o da aventura. Quem toca é a trilha sonora da mesa, que tem uma versão de exploração e uma de combate por tema. Chave fora da lista (`app/src/lib/soundThemes.ts`) é aviso e não toca nada. As chaves estão no [guia](GUIA-PARA-MODELOS.md#som).

## book.json campo a campo

### Raiz e `book`

| Campo | Regra |
|---|---|
| `format` | `"dnd-vtt-book"` |
| `schema_version` | `1` |
| `book.slug` | Slug com prefixo, único na campanha |
| `book.adventure` | Igual a `adventure.slug` do `adventure.json` do mesmo zip |
| `book.title` | 1 a 120 |
| `book.edition`, `book.source`, `book.license`, `book.attribution`, `book.version` | Mesmas regras do manifesto |
| `sections` | 1 a 1000, na ordem de leitura |

### `sections[]`

| Campo | Regra |
|---|---|
| `id` | Chave única no livro. Alvo de `[[section:id|...]]` e de `book_section` das cenas |
| `title` | 1 a 120. É o título; não repita como `#` no corpo |
| `level` | `1` capítulo, `2` seção, `3` subseção. A primeira seção é `1` e o nível nunca sobe mais de um de cada vez (1 -> 3 é erro) |
| `scene` | Chave de cena (opcional). A seção aparece em "For this scene" quando o mestre está nesse mapa |
| `blocks` | 1 a 60 blocos |

### Blocos

| `type` | Campos | Uso |
|---|---|---|
| `markdown` | `md` (1 a 20000) | Texto corrido, listas, tabelas. Sempre só do mestre |
| `read_aloud` | `md` (1 a 5000), `shareable?` | Texto para ler em voz alta. Caixa destacada; com `shareable: true` o mestre pode mostrar aos jogadores ou mandar ao log da mesa |
| `image` | `asset`, `caption?` (até 300), `shareable?` | Ilustração (`use: book-image` ou `handout`) |
| `handout` | `key`, `title`, `md?`, `asset?` (pelo menos um dos dois), `shareable?` | Carta, mapa do tesouro, pista. `key` única no livro |

`shareable` ausente = `false` = só o mestre. Bloco `markdown` não aceita `shareable`.

### Markdown seguro (o mesmo do compêndio, `app/src/lib/compendium/markdownLite.ts`)

O texto nunca vira HTML: o que estiver fora do subconjunto aparece literalmente.

| Funciona | Sintaxe |
|---|---|
| Parágrafo | linha em branco separa |
| Título interno | `### Título` (vira h3) e `#### Título` (h4). `#` e `##` também viram h3; use `###` |
| Negrito, itálico | `**negrito**`, `*itálico*`, `_itálico_` |
| Lista | `- item` ou `1. item` (sem lista aninhada) |
| Tabela | `\| a \| b \|` + linha `\|---\|---\|` |
| Link do compêndio | `[[kind:slug\|Nome]]` |
| Link do pacote | `[[scene:chave\|Nome]]`, `[[encounter:chave\|Nome]]`, `[[section:id\|Nome]]` |

Não funciona (fica como texto): HTML, `![imagem](...)`, `[texto](http...)`, citação `>`, código, lista aninhada. Imagem vai em bloco `image`; texto para ler em voz alta vai em bloco `read_aloud`, não em `>`.

Kinds de compêndio aceitos nos links (os de `app/src/lib/compendium/kinds.ts`): `monster`, `spell`, `item`, `class`, `subclass`, `background`, `species`, `feat`, `character-option`, `class-option`, `language`, `condition`, `disease`, `action`, `object`, `trap`, `hazard`, `deity`, `cult`, `boon`, `gift`, `deck`, `table`, `item-property`, `vehicle`, `bastion-facility`, `psionic`. Não existe kind `rule`: regras do glossário vão como `condition`, `action` ou `item-property`, ou ficam no texto. O slug do link segue as mesmas regras de prefixo do `monster_slug`. Link para entrada que não existe no compêndio da campanha é aviso (aparece como texto sublinhado sem ação), não erro. Link `scene`, `encounter` ou `section` para chave inexistente é erro.

Os links do pacote (`scene`, `encounter`, `section`) valem no Book e nas notas da cena. No compêndio e no chat eles continuam texto.

## Imagens

- Toda imagem é referenciada por `id` de asset, nunca por caminho ou URL. Nenhuma URL externa é aceita.
- Onde fica: num bucket **privado** novo (`adventure-assets`), em `{campaign_id}/{adventure_slug}/{area}/{sha256}.{ext}`. O nome é o hash do conteúdo, então reenviar a mesma imagem não duplica.
- Quem lê, por `use`:

| `use` | Área | Quem lê |
|---|---|---|
| `map` | `table` | Mestre; membros da campanha quando o mapa está mostrado aos jogadores |
| `token` | `table` | Mestre; membros |
| `book-image` | `gm` | Só o mestre; um jogador só depois de o mestre usar "Show to players" num bloco `shareable` |
| `handout` | `gm` | Idem |

- O navegador recebe URL assinada com validade curta, nunca URL pública. Os buckets `maps` e `tokens` de hoje são públicos e não são usados por pacotes.
- Formatos: PNG, JPEG, WebP (os mapas do 5etools vêm em WebP; não precisa converter). 20 MB por arquivo.
- `width` e `height` são os do arquivo real. Se o seu gerador redimensionar a imagem, recalcule `cell_size_px`, offsets, `cols` e `rows` na mesma escala.

## Limites

| Item | Limite |
|---|---|
| Arquivo `.dndmod` | 300 MB |
| `adventure.json` | 2 MB |
| `book.json` | 5 MB |
| Imagem | 20 MB, até 16384 px por lado |
| Assets | 300 |
| Cenas | 50 |
| Tokens (soma de `positions`) | 300 por cena, 2000 por aventura |
| Encontros | 100; até 50 chaves de token e 50 reforços (soma de posições) por encontro |
| Paredes | 500 segmentos por cena |
| Luzes | 200 por cena |
| Pins | 100 por cena |
| Grade | 300 x 300 células; célula de 16 a 400 px |
| Seções do Book | 1000; 60 blocos por seção |
| Markdown | 20000 por bloco `markdown`; 5000 em `read_aloud`, `handout`, notas de cena e `notes_md`; 2000 em `note_md` de pin; 1000 em `gm_note` |

## Checklist do gerador (confira antes de enviar)

Forma (o JSON Schema pega):

1. `format`, `schema_version: 1` (número) e todos os campos obrigatórios presentes.
2. Nenhum campo fora das tabelas acima, em nenhum nível (nada de `hp`, `id` de banco, `notes` em token, `extra`).
3. Enums em minúsculas e exatos: `edition` `"2024"`/`"2014"` como texto, `license`, `kind`, `size`, `use`, `media_type`, `type` de bloco (`read_aloud` com underline), `grid.type: "square"`.
4. `adventure.slug`, `book.slug` e `book.adventure` com prefixo (`bk_...`).
5. Toda chave em kebab-case minúsculo; todo `monster_slug` como está no banco.
6. Coordenadas como `[col, row]` de inteiros (não `{x, y}`, não pixels).
7. `label`/`name` sem espaço nas pontas e sem quebra de linha.

Coerência (o validador A1 pega; o JSON Schema não):

8. Chaves únicas: assets, cenas, tokens dentro da cena, encontros, seções, handouts.
9. `starting_scene`, `encounters[].scene`, `sections[].scene`, `book_section`, `map.asset`, `image`, `asset` de bloco apontam para algo que existe, com o `use` certo.
10. Cada arquivo em `images/` está em `assets` e vice-versa; `width`, `height` e `media_type` batem com o arquivo.
11. `cols` e `rows` seguem a fórmula com o asset do mapa; offsets menores que a célula.
12. Retângulos e células de névoa, pins, tokens (pegada inteira) e reforços dentro da grade.
12a. Pontos de parede entre `[0, 0]` e `[cols, rows]`; porta no vão entre duas paredes, nunca sobre uma parede; luzes dentro da grade.
13. `encounters[].tokens` só com chaves de token da mesma cena; total de reforços até 50.
14. Todo `monster_slug` e todo link de compêndio usa um prefixo listado em `compendium_prefixes`.
15. `book.adventure` igual a `adventure.slug`; primeira seção nível 1, sem pular nível.
16. Links `[[scene:...]]`, `[[encounter:...]]`, `[[section:...]]` resolvem; links `[[kind:slug|Nome]]` usam kind da lista.
17. Nada de HTML, `![...]`, `[texto](url)` ou `>` nos textos.
18. Nenhum PV, CA ou estatística em token; nenhuma URL externa em lugar nenhum.
19. `version` maior que a do último envio quando o conteúdo mudou; chaves não mudam entre versões.

Compêndio (só a prévia da instalação sabe, porque depende do banco; são avisos):

20. Os slugs `bk_...` existem no pacote do livro e esse pacote está ligado à campanha. Slug que não existe instala com aviso (token sem ficha até o pacote ser importado). Slug de pacote não ligado à campanha instala o token sem slug, com aviso.

## Erros comuns

| Erro | Por quê | Correção |
|---|---|---|
| `Additional properties are not allowed ('hp' was unexpected)` | Schema estrito; PV vem do compêndio | Tire o campo |
| `'Monster' is not one of ['monster', 'npc', 'custom']` | Caixa de enum | Minúsculas |
| `2024 is not one of ['2024', '2014']` | `edition` como número | `"2024"` entre aspas |
| `'cripta-do-sino' does not match '^[a-z0-9]{1,15}_...'` | Slug da aventura sem prefixo | `bk_cripta-do-sino` |
| `'Goblin' does not match` em `monster_slug` | Nome no lugar do slug | Use o slug do compêndio (`bk_goblin`) |
| `'size' is a required property` | Token sem slug precisa de tamanho | Ponha `size` ou `monster_slug` |
| Token `custom` com `monster_slug` recusado | Objeto não tem ficha | Use `kind: "npc"` ou `"monster"`, ou tire o slug |
| `'square' was expected` | Grade hexagonal ou `"Square"` | Só quadrada, minúsculo |
| `Expected at most 2 items` em posição | `[col,row,z]` ou `{x,y}` | `[col,row]` |
| `cols` ou `rows` diferente do esperado | Arredondamento para baixo, ou offset/escala do dado original | `ceil((width - offset) / cell)` com a imagem final |
| Token fora da grade | Pegada `large` na última coluna | `col + pegada <= cols` |
| Imagem com tamanho diferente do declarado | Gerador redimensionou e não recalculou | Declare o tamanho real e reescale a grade |
| `' Esqueleto'` não casa o padrão de `label` | Espaço nas pontas ou `\n` | `trim` e uma linha só |
| Link `[[scene:cripta]]` sem nome | Formato do link | `[[scene:cripta\|A Cripta]]` |
| `> texto` aparecendo com o `>` | Citação não existe no subconjunto | Bloco `read_aloud` |

## Dicas para converter dados 5etools

Isto é orientação, não contrato: confira nos seus arquivos.

- Entradas `{"type": "image", ...}` de mapa costumam trazer `width`, `height` e um objeto `grid` (tipo, tamanho, offsets). Converta para `grid` daqui; grade que não for quadrada fica de fora (avise no seu log).
- Tags inline: `{@creature nome|FONTE}` vira `[[monster:bk_slug|nome]]`; `{@spell ...}` vira `[[spell:...]]`; `{@item ...}` vira `[[item:...]]`; `{@condition ...}` vira `[[condition:...]]`; `{@area ...}` vira `[[section:...]]` se a área tiver seção; `{@b ...}` e `{@i ...}` viram `**...**` e `*...*`; demais tags viram texto simples.
- Blocos `insetReadaloud` viram `read_aloud`; `inset` vira `markdown` (ou `handout` se for um documento do mundo); `table` vira tabela Markdown; `list` vira lista; `entries` com `name` viram seção (nível pela profundidade, no máximo 3).
- Monstros do texto que estão no mapa viram `tokens` escondidos; o número na legenda do mapa vira `pins` quando você quiser, com `book_section` apontando para a área.
- Gere o slug do monstro com a mesma regra que gerou o pacote `bk_` do compêndio (o importador usa `prefixo + slugify(nome)`), senão o token não acha a ficha.
