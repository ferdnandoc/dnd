# Arquitetura — VTT D&D 5.5e

Este documento cobre os 3 entregáveis combinados: o parser Markdown→JSON
(`parser/`), a modelagem do banco (`db/schema.sql`) e como o motor de
extração (Markdown + web) se conecta à lógica de rolagens do VTT. Não é o
sistema completo (fichas, tabuleiro, etc.) — é a espinha dorsal de dados que
tudo o resto vai consumir.

## 0. Nota sobre os arquivos enviados

Os três `.md` enviados (`Monster Manual 2025`, `Dungeon Master's Guide 2024`,
`Player's Handbook 2024`) são exports de um renderizador estilo *5etools*: os
monstros e feitiços aparecem só como placeholders (`<div data-rd-uid="...">
Loading "Aarakocra"...</div>`), sem o texto real — os dados de fato ficam em
outro lugar, carregados via JS. Além disso, o conteúdo por trás desses
placeholders é o texto comercial integral dos livros 2024/2025 da WotC, não o
SRD gratuito. Por isso o parser e o scraper aqui foram construídos e testados
contra o **SRD 5.2** (licença CC-BY-4.0) — o parser é genérico o bastante para
rodar contra seus livros reais no dia em que você tiver uma versão com o texto
de fato presente no arquivo (não os placeholders).

## 1. Visão geral

```
┌─────────────────┐      ┌──────────────────┐
│  Livros .md      │      │  Site licenciado  │
│  (seus arquivos)  │      │  (scraper)        │
└────────┬─────────┘      └────────┬──────────┘
         │ parser/                  │ scraper/
         │ (regex sobre Markdown)   │ (Cheerio sobre HTML)
         └───────────┬──────────────┘
                      │  mesmo shape JSON
                      │  { kind: 'monster'|'spell', ... }
                      ▼
            ┌───────────────────┐
            │   Loader/ETL       │   valida, gera slug, dedup por
            │  (ingest pipeline) │   (source_id, entity_type, slug)
            └─────────┬──────────┘
                      ▼
     ┌───────────────────────────────────┐
     │  PostgreSQL                        │
     │  rules_entities (JSONB, fonte da   │
     │  verdade) + projeções tipadas      │
     │  (monsters, spells, classes...)    │
     └─────────────────┬───────────────────┘
                      ▼
        ┌───────────────────────────┐
        │  API (Node.js)              │
        │  - Character Builder        │
        │  - DM Tools / Statblocks    │
        │  - Roll Engine               │──► WebSocket ──► Chat/Dados 3D (todos os clientes da campanha)
        │  - Journal (links dinâmicos) │
        └───────────────────────────┘
                      ▲
        ┌───────────────────────────┐
        │  Next.js (frontend)         │
        └───────────────────────────┘
```

## 2. Pipeline de ingestão (entregável 1 e a parte "web" do entregável 3)

Duas fontes, **um único formato de saída**:

- `parser/src/monsterParser.js` + `spellParser.js` — Markdown → JSON, via
  regex sobre um documento dividido em seções `## Nome` / `### Subseção`
  (`parser/src/utils/markdown.js`). Ver `parser/README.md` para o porquê de
  regex em vez de AST completa aqui: o formato de campos `**Rótulo** valor` é
  regular o bastante para não precisar de uma AST de Markdown — mas se uma
  fonte futura tiver prosa mais livre (ex: uma variante de regras escrita em
  texto corrido), o ponto de extensão é trocar `splitTopLevelSections` por um
  parser AST via `remark`/`unified` e manter os extratores de campo iguais.
- `scraper/src/adapter.js` — contrato `SourceAdapter` genérico para sites
  licenciados, com `scraper/src/sources/example-licensed-source.js` como
  implementação de referência (Cheerio). **Não aponta para Roll20, D&D Beyond
  ou 5etools** — ver `scraper/README.md` para o motivo (ToS + copyright da
  WotC) e para como plugar uma fonte real quando houver uma licenciada.

Ambos emitem exatamente o mesmo shape (`{ kind: 'monster', armorClass: {...},
actions: [...], ... }` / `{ kind: 'spell', components: {...}, ... }`), então
o loader que grava no banco **não sabe nem precisa saber** se uma entidade
veio de um arquivo `.md` ou de um scrape — só valida o shape e grava em
`rules_entities` (payload completo em JSONB) + na tabela tipada
correspondente (`monsters`, `spells`, ...) para consultas rápidas. Isso é o
que permite re-importar um livro inteiro (errata, nova edição) sem quebrar
fichas de personagem: elas referenciam `rules_entities.id` por FK, nunca
copiam o texto da regra.

## 3. Modelagem do banco (entregável 2)

Detalhado com comentários em `db/schema.sql` (testado com `psql` neste
ambiente — schema aplica limpo, inserção + join validados). Resumo do
raciocínio:

- **`rules_entities`** é uma tabela genérica (`entity_type` + `data JSONB`)
  que recebe qualquer entidade do compêndio sem precisar de migração para
  cada novo tipo de regra ou campo.
- **Projeções tipadas** (`monsters`, `spells`, `classes`, `races`, `items`)
  compartilham a PK com `rules_entities` (1:1) e existem só para os campos
  que o app realmente filtra/ordena/soma (CR, nível de feitiço, custo de
  item...). Um campo que falta numa projeção não vira migração — lê-se de
  `rules_entities.data`.
- **Fichas de personagem** (`characters`) nunca duplicam texto de regra: elas
  se conectam ao compêndio via tabelas de junção —
  `character_classes`, `character_feats`, `character_spells`,
  `character_inventory` — todas com FK para `rules_entities(id)`. Isso é o
  que mantém "a Bola de Fogo da minha ficha" e "a Bola de Fogo do compêndio"
  sincronizadas quando o livro é reimportado.
- **Combate** (`encounters`/`encounter_combatants`) referencia tanto
  `characters` quanto `rules_entities` (monstros), permitindo NPCs ad-hoc e
  membros do grupo na mesma iniciativa.
- **Diário** (`journal_entries`/`journal_entry_links`) guarda o Markdown da
  anotação e uma tabela de junção para os links dinâmicos (`[[Bola de
  Fogo]]` → `rules_entities.id`), resolvidos no render do frontend.

## 4. Do banco até a rolagem de dados

Esta é a ponte entre o motor de extração e o VTT em si (entregável 3).

1. **Character Builder** lê `rules_entities` (via API, filtrando por
   `entity_type`) para popular os seletores de raça/classe/antecedente. Ao
   escolher uma opção, grava só o FK (`characters.race_entity_id`,
   `character_classes.class_entity_id`) — os bônus/traits vêm de
   `rules_entities.data` no momento do cálculo, nunca copiados para a ficha.
2. **Cálculo de modificadores** (CA, bônus de ataque, DC de resistência) é
   uma função pura no backend: `computeCharacterStats(character, relatedEntities)`
   combina os atributos da ficha com os dados de classe/raça/itens
   equipados (via `character_inventory` → `items`) buscados em lote por
   `entity_id IN (...)`. O resultado é cacheado por personagem e invalidado
   quando a ficha ou uma entidade referenciada muda.
3. **Botão de rolagem (1-click)** no frontend não sabe rolar dado nenhum —
   ele monta uma expressão (`1d20+{bônus calculado}`) e chama o roll engine
   via WebSocket com um `context` (ex: "Ataque com Cimitarra", vindo do
   `actions[].name` da entidade `monster`/de um ataque de arma na ficha).
4. **DM Tools / Statblocks** montam o painel do Mestre formatando
   `rules_entities.data` de `entity_type = 'monster'` diretamente — o mesmo
   JSON que o parser/scraper produziram, sem transformação adicional. Ao
   arrastar um monstro para o tracker de iniciativa, cria-se um
   `encounter_combatants` com `hit_points_max` copiado do statblock (esse
   copy é intencional: HP em combate é estado mutável da sessão, não deve
   mudar retroativamente se o livro for reimportado no meio da campanha).
5. **Roll Engine** (serviço Node.js, sem estado) recebe a expressão, resolve
   com um RNG, grava em `dice_rolls` (`expression`, `result` JSONB,
   `context`) e publica o resultado no canal WebSocket da campanha — todo
   cliente conectado (dado 3D, chat, tracker de HP se for dano) reage ao
   mesmo evento. O roll engine não consulta o compêndio diretamente: o
   *bônus* já vem calculado do passo 2/3, mantendo o serviço de rolagem
   simples e reutilizável (macros de chat `/r 1d20+5` passam pelo mesmo
   caminho, sem precisar resolver contexto de personagem).

```
Compêndio (rules_entities) ──► Character Builder ──► Ficha (characters + joins)
                                                            │
                                                            ▼
                                              computeCharacterStats()
                                                            │
                                                            ▼
                                        botão "Rolar" monta expressão
                                                            │
                                                            ▼
                                    Roll Engine (WebSocket) ──► dice_rolls
                                                            │
                                                            ▼
                                   broadcast campanha (chat, dado 3D, HP tracker)
```

## 5. Stack sugerida para as próximas fases

- **Frontend**: Next.js (App Router) + WebSocket client para chat/rolagens em
  tempo real; Canvas/WebGL (ex: Konva ou Pixi) para o tabuleiro com grid e
  fog of war.
- **Backend**: Node.js (API + roll engine + WebSocket server, ex: `ws` ou
  Socket.IO).
- **Dados**: PostgreSQL com JSONB (ver acima) — sem necessidade de um NoSQL
  separado neste estágio; o JSONB cobre a "flexibilidade para blocos densos
  de regras" sem a complexidade operacional de dois bancos.
- **Ingestão**: os dois pacotes deste repositório (`parser/`, `scraper/`) já
  emitem para um loader comum — o loader em si (ETL: valida shape → upsert em
  `rules_entities` + projeção tipada) é o próximo pedaço a construir.

## 6. Próximos passos sugeridos

1. Loader/ETL que lê a saída de `parser/`/`scraper/` e faz upsert no schema
   de `db/`.
2. API REST/GraphQL mínima sobre `rules_entities` para o Character Builder.
3. Roll Engine + WebSocket (passo 5 da seção 4) como serviço isolado,
   testável sem UI.
4. Se/quando houver uma fonte real e licenciada para scraping, implementar
   um novo `SourceAdapter` em `scraper/src/sources/` seguindo o contrato —
   nenhuma outra peça muda.
