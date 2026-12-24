# Guia para criar uma aventura (para IA ou pessoa)

Entregue este arquivo a qualquer modelo e peça uma aventura. Seguindo os passos, o resultado instala na plataforma com mapa, inimigos, paredes, portas, luzes, som, encontros e anotações do mestre.

Você vai escrever **dois arquivos JSON**. Nada além disso é obrigatório: se não houver imagem de mapa, um comando desenha um mapa simples a partir das paredes.

| Precisa de | Use |
|---|---|
| Um modelo completo para copiar | [exemplo-completo/](exemplo-completo/) (`adventure.json` e `book.json`) |
| Escolher monstros | [monstros-srd.md](monstros-srd.md) |
| Slugs de magias e itens para links | [srd-slugs.json](srd-slugs.json) |
| Regra exata de um campo | [README.md](README.md) |
| Schemas para saída estruturada | [adventure.schema.json](adventure.schema.json), [book.schema.json](book.schema.json) |

**Se você não tem acesso à pasta**, este guia basta para escrever o JSON, desde que use só slugs de monstro que alguém lhe passou. Nunca invente um slug.

## O que entregar

```
minha-aventura/
  adventure.json      obrigatório: cenas, paredes, luzes, monstros, encontros
  book.json           opcional: o livro do mestre, com textos para ler em voz alta
  images/maps/*.png   opcional: sem elas, o comando desenha os mapas
```

## Passo a passo

1. **Planeje no papel.** Para cada cena, defina a grade em quadrados (1 quadrado = 5 pés), as salas como retângulos `coluna, linha` e por onde se passa de uma para outra. Um bom tamanho é de 18 a 30 colunas por 12 a 20 linhas.
2. **Calcule a imagem.** Use `cell_size_px: 70` e offsets `0`. Então `width = cols * 70` e `height = rows * 70`. Declare o asset como `.png` com `media_type: "image/png"`.
3. **Desenhe as paredes** (`walls`), deixando um vão onde há passagem, e ponha a porta no vão.
4. **Ilumine** (`lighting.ambient` e `lights`).
5. **Coloque os tokens** nas células, com `monster_slug` da lista. Monstro começa escondido.
6. **Escreva as anotações do mestre**: `notes` da cena, `pins` nos lugares e `gm_note` nos tokens.
7. **Monte os encontros** com as chaves dos tokens da cena.
8. **Escolha o som** (`sound_theme`).
9. **Confira e empacote** com o comando do fim desta página, corrija o que ele apontar e repita até `0 error(s)`.

## Coordenadas: duas contas diferentes

Este é o erro mais comum. Tudo é contado em quadrados, a partir do canto superior esquerdo, mas:

- **Células** (`positions`, `cell`, névoa): `[coluna, linha]` inteiros. A primeira célula é `[0, 0]`, a última é `[cols - 1, rows - 1]`.
- **Pontos de parede** (`points`): `[x, y]` nos **cantos** das células. Vão de `[0, 0]` a `[cols, rows]` e aceitam fração (`3.5`).

```
 ponto [1,1]      ponto [4,1]
        +----+----+----+
        | célula  |    |     A sala com as células de [1,1] a [3,2]
        | [1,1]   |    |     tem paredes de x = 1 a x = 4
        +----+----+----+     e de y = 1 a y = 3.
        |    |    |    |
        +----+----+----+     Regra: a parede da direita fica em
 ponto [1,3]      ponto [4,3]   última coluna + 1; a de baixo, em
                                última linha + 1.
```

## Paredes, portas e janelas

```json
"walls": [
  { "points": [[3, 3], [4, 3], [4, 1], [1, 1], [1, 3], [2, 3]] },
  { "points": [[2, 3], [3, 3]], "kind": "door" }
]
```

A primeira linha contorna a sala inteira e **para antes do vão** entre `[2,3]` e `[3,3]`. A porta ocupa esse vão.

| Campo | Regra |
|---|---|
| `points` | 2 a 200 pontos ligados em sequência. Para fechar um contorno, repita o primeiro ponto no fim |
| `kind` | `wall` (padrão), `door` ou `window` |
| `open` | Só em porta. `true` começa aberta. Padrão: fechada |
| `secret` | Só em porta. No mapa desenhado pelo comando ela parece parede. Diga onde ela está num `pin` |

- Parede e porta fechada bloqueiam visão, luz e movimento. Porta aberta não bloqueia nada. Janela deixa ver, mas bloqueia luz e movimento.
- **Nunca passe uma parede por trás de uma porta**: a porta abriria para uma parede. O validador avisa (`door_over_wall`).
- Porta trancada, emperrada ou com armadilha: use `kind: "door"` e escreva a CD num `pin` ao lado.
- Pilar ou rocha no meio da sala: um contorno fechado pequeno.
- Limite: 500 segmentos por cena (uma linha de 6 pontos são 5 segmentos).

## Luz

`"lighting": { "ambient": "dark" }` define o ambiente: `bright` (dia, padrão), `dim` (penumbra) ou `dark` (masmorra). As fontes vão em `lights`:

```json
"lights": [
  { "cell": [1, 14], "bright_ft": 20, "dim_ft": 20, "note": "Tocha na entrada" },
  { "cell": [17, 1], "bright_ft": 20, "dim_ft": 20, "angle": 90, "rotation": 180 },
  { "cell": [20, 3], "kind": "darkness", "bright_ft": 15 }
]
```

| Fonte | `bright_ft` | `dim_ft` |
|---|---|---|
| Vela | 5 | 5 |
| Tocha, magia Light | 20 | 20 |
| Lanterna | 30 | 30 |
| Magia Daylight | 60 | 60 |
| Escuridão mágica (`kind: "darkness"`) | 15 | não use |

`dim_ft` é a penumbra **além** da luz plena. `angle` faz um cone e `rotation` diz para onde ele aponta: 0 para cima, 90 para a direita, 180 para baixo, 270 para a esquerda. `note` só o mestre vê. Luz que anda com alguém vai no token: `"light": { "bright_ft": 30, "dim_ft": 30 }`.

## Névoa: escolha um dos dois modos

A visão da plataforma é automática: cada jogador vê só o que o personagem enxerga, conforme paredes, luz e visão no escuro. A névoa é uma camada a mais, controlada pelo mestre.

| Modo | Como escrever | O que acontece |
|---|---|---|
| O mestre revela sala a sala | `"fog": { "enabled": true, "revealed_rects": [[1, 10, 5, 14]] }` | Os jogadores começam vendo só as células listadas. Bom para guardar surpresas |
| Exploração automática | `"fog": { "enabled": false }` | O mapa aparece conforme o personagem anda. Só use em cena com paredes ou escura |

`revealed_rects` é `[coluna0, linha0, coluna1, linha1]`, incluindo as duas pontas. Revele a área de chegada do grupo.

## Inimigos e outros tokens

```json
{ "key": "guardas", "kind": "monster", "monster_slug": "goblin-warrior", "label": "Goblin guarda",
  "positions": [[14, 10], [16, 13]], "gm_note": "Jogam dados. Desvantagem em Percepção." }
```

- Uma posição por cópia: duas posições são dois goblins, numerados sozinhos.
- `kind`: `monster`, `npc` ou `custom` (baú, alavanca, estátua). `custom` não tem `monster_slug` e exige `size`.
- **Não escreva PV, CA nem iniciativa.** Vêm do compêndio.
- Criatura `large` ocupa 2x2, `huge` 3x3, `gargantuan` 4x4, contando a partir do canto superior esquerdo. Ela precisa caber na sala.
- Tudo começa escondido. Use `"visible_to_players": true` só no que o grupo pode ver ao chegar.
- Não crie tokens dos personagens: o mestre os coloca.

## Anotações do mestre

Os jogadores nunca recebem estes textos.

| Onde | Para quê | Como aparece |
|---|---|---|
| `scenes[].notes.intro_md` | Como o grupo chega | Painel "Scene notes" |
| `scenes[].notes.purpose_md` | O objetivo da cena | Painel "Scene notes" |
| `scenes[].notes.outcomes_md` | Para onde cada desfecho leva | Painel "Scene notes" |
| `scenes[].pins[]` | Armadilha, segredo, CD, tesouro num lugar | Número no mapa e lista no painel |
| `tokens[].gm_note` | Tática, fala, tesouro da criatura | Ao selecionar o token |
| `encounters[].notes_md` | Como o combate se desenrola | Junto do encontro preparado |
| `book.json` | Texto longo e texto para ler em voz alta | Aba "Book" |

Markdown aceito: `**negrito**`, `*itálico*`, listas com `-`, tabelas, `### título` e links `[[monster:goblin-boss|Goblin Boss]]`, `[[scene:chave|Nome]]`, `[[encounter:chave|Nome]]`, `[[section:id|Nome]]`. Não use HTML, `>`, `![]()` nem `[texto](url)`.

## Som

`sound_theme` é uma chave da lista. O pacote não leva áudio. Vale o mais específico: o do encontro durante o combate, senão o da cena, senão o da aventura (`adventure.sound_theme`).

`tavern`, `village`, `city`, `dark-streets`, `castle`, `temple`, `camp`, `plains`, `forest`, `enchanted-forest`, `mountains`, `swamp`, `desert`, `winter`, `sea`, `cave`, `dungeon`, `ruins`, `crypt`, `graveyard`, `lair`, `mystery`, `horror`, `boss`

Cada tema tem uma versão de exploração e uma de combate. Use `boss` no encontro com o chefe.

## Regras de escrita do JSON

- Chaves (`key`, `id`) em minúsculas com hífen: `sala-da-guarda`. Não mude uma chave em versões futuras.
- `adventure.slug` com prefixo: `homebrew_nome-da-aventura`. `book.slug` com outro, por exemplo `homebrew_nome-da-aventura-livro`.
- Campo opcional sem valor: não escreva o campo. `null` e `""` são erro. A exceção é `attribution`, que é obrigatória e pode ser `""`.
- Campo que não existe no formato é erro. Não invente campos.
- `edition` é texto: `"2024"`.
- Conteúdo original ou do SRD. Não copie texto nem mapa de livro comercial.

## Esqueleto para preencher

```json
{
  "format": "dnd-vtt-adventure",
  "schema_version": 1,
  "adventure": {
    "slug": "homebrew_CHAVE", "title": "TITULO", "edition": "2024", "source": "HB",
    "license": "own", "attribution": "", "version": "1.0.0", "summary": "UMA FRASE",
    "levels": { "min": 1, "max": 3 }, "starting_scene": "CHAVE-DA-CENA",
    "sound_theme": "dungeon", "compendium_prefixes": [""],
    "converter": { "name": "NOME-DO-MODELO", "version": "1.0.0" }
  },
  "assets": [
    { "id": "mapa-1", "path": "images/maps/mapa-1.png", "media_type": "image/png", "width": 1400, "height": 980, "use": "map" }
  ],
  "scenes": [
    {
      "key": "CHAVE-DA-CENA", "name": "NOME", "map": { "asset": "mapa-1" },
      "grid": { "type": "square", "cell_size_px": 70, "offset_x_px": 0, "offset_y_px": 0, "cols": 20, "rows": 14 },
      "fog": { "enabled": true, "revealed_rects": [[1, 1, 4, 4]] },
      "lighting": { "ambient": "dark" },
      "walls": [], "lights": [],
      "notes": { "intro_md": "...", "purpose_md": "...", "outcomes_md": "..." },
      "pins": [], "tokens": []
    }
  ],
  "encounters": []
}
```

## Conferir e empacotar

Na pasta `app/` do projeto, depois de `npm install`:

```
npm run adventure:pack -- ../minha-aventura ../minha-aventura.dndmod --draw-maps --lang pt
```

O comando desenha os mapas que faltam (nunca troca uma imagem sua), confere tudo e escreve o `.dndmod`. Com erro, não escreve nada e diz o campo a corrigir. Para conferir também se os slugs existem:

```
npm run adventure:validate -- ../minha-aventura --lang pt --compendium-slugs ../docs/adventure-templates/srd-slugs.json
```

Quem não pode rodar comandos entrega os dois JSON, e outra pessoa roda. Para jogar, o mestre abre a campanha, vai em instalar aventura e escolhe o `.dndmod`.

**Avisos que quase sempre são erro seu:** `door_over_wall` (parede atrás da porta), `door_detached` (porta fora do vão), `unreachable` (sala sem entrada), `dark_without_light` (cena escura sem luz), `tokens_overlap` (dois tokens na mesma célula).
Os avisos saem em português com `--lang pt`, e com `--json` cada um traz o código acima.

Para mudar um mapa já desenhado, apague o `.png` da pasta `images/maps/` e rode o comando de novo.

## Conferência final

1. Toda sala tem parede em volta e pelo menos uma porta ou vão.
2. Nenhum token está dentro de parede ou fora da sala dele, e a pegada `large` cabe.
3. Todo segredo que está no mapa (porta secreta, armadilha) tem um `pin` com a CD.
4. Toda cena diz em `outcomes_md` para onde ir depois.
5. Todo combate planejado tem um encontro, e o do chefe tem `sound_theme: "boss"`.
6. O nível dos monstros combina com `levels` (ND na lista de monstros).
