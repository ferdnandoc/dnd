# Compêndio completo (modelo de inclusão de conteúdo) - design

Data: 2026-12-01
Estado: aguardando revisão
Antecedentes: o roteiro `docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md` (seções 3, 4, 5.5 e 5.6), o combate (`docs/superpowers/specs/2026-11-30-combate-design.md`), a visão (`docs/superpowers/specs/2026-12-01-visao-design.md`), a lista de ideias `docs/superpowers/specs/2026-12-01-ideias-paridade-roll20-dndbeyond.md` e os modelos em `docs/compendium-templates/` (`README.md` e os 16 JSONs).

## 1. Por quê e para quem

Pedido do dono: "focar em finalizar o modelo de inclusão de" 23 categorias de conteúdo: Classes, Backgrounds, Feats, Species, Other Character Creation Options, Other Options and Features, Cults, Supernatural Boons, Objects, Traps, Hazards, Actions, Bastions, Bestiary, Conditions & Diseases, Decks, Deities, Items, Languages, Supernatural Gifts & Rewards, Psionics, Spells, Vehicles.

Meta do projeto: uma mesa de amigos joga D&D 5.5e (e 5e) inteira no app, com o compêndio ligado à ficha, ao mapa, ao combate e ao mestre (referências: Roll20 e D&D Beyond).

Hoje o compêndio tem três tabelas tipadas (monstros, magias, itens), um importador que só faz `JSON.parse` e `upsert`, e 13 modelos JSON de proposta sem tabela. Nada garante que um JSON colado no painel está certo, não há lugar para as outras 20 categorias, e não há como guardar conteúdo dos livros do dono de forma privada.

Este subprojeto define o modelo de inclusão: onde cada categoria mora, que campos tem, como é validada antes de gravar, quem pode ler, como entra em lote, e como a ficha, o mapa e o combate a usam.

Sucesso: o admin cola um arquivo com 300 entradas de qualquer categoria, vê uma prévia com erros por registro e duplicatas antes de gravar, confirma, e as entradas aparecem no navegador com facetas; uma entrada de um livro do dono, liberada só para a campanha A, nunca chega a um jogador da campanha B nem pela interface nem pela API; a ficha, o combate e o importador continuam funcionando com os dados de hoje sem nenhuma reimportação.

## 2. Objetivos, não objetivos e antiobjetivos

Objetivos
- Um modelo de dados comum para toda entrada: slug estável, nome, nome em pt-BR opcional, edição, pacote de origem com licença e visibilidade, tags, resumo, descrição em Markdown seguro, relações por slug, versão do schema.
- Lugar e formato para as 23 categorias, com campos essenciais e opcionais de cada uma, e o uso no app.
- Validação por categoria com Zod no navegador, com checagens mínimas no banco.
- Importador com prévia: erros por registro, duplicatas, resumo e confirmação; lote grande em partes, idempotente.
- Privacidade por pacote (fonte): público, liberado para campanhas, ou só admin. RLS sem vazar entre campanhas.
- Busca com facetas por categoria, texto completo, paginação e painel lateral durante o jogo.
- Conteúdo inicial do SRD 5.2.1 (CC-BY-4.0) para as categorias que o SRD cobre, carregado pelo importador.
- Nenhuma quebra: `compendium_monsters`, `compendium_spells` e `compendium_items` continuam com o mesmo nome, colunas e slugs.

Não objetivos (ficam para depois ou fora)
- O criador de personagem 5.5 e a subida de nível (subprojeto 5.5). Aqui só o formato que ele vai ler e as funções de consulta.
- Motor de efeitos (`effects[]`) aplicado na ficha. O formato fica aberto e validado só no tipo; quem aplica é o 5.5.
- Diário, handouts e tabelas roláveis por campanha (subprojeto 5.6). Aqui só a tabela rolável global do compêndio.
- Rastreador de Bastião por personagem, cartas sacadas por campanha, cargas de item por personagem. Aqui só a referência.
- Homebrew criado por formulário (sem JSON). Fica no 5.7.
- Arte de compêndio (imagens de monstros, itens, cartas).
- Tradução do conteúdo do SRD.

Antiobjetivos (seria um fracasso mesmo que funcionasse)
- Texto de livro comercial no repositório, em seed, em fixture de teste ou em bucket público.
- Raspar sites de terceiros para encher o compêndio.
- Uma entrada privada de uma campanha chegar a membro de outra campanha (select, view, função SECURITY DEFINER ou tempo real).
- Renomear ou trocar slug existente e orfanar fichas (`character_spells.spell_slug`, `character_items.item_slug`, `tokens.monster_slug`).
- Um importador que grava metade do arquivo e não diz o que ficou.
- Uma tabela por categoria com 24 cópias da mesma RLS.

## 3. Estado atual conferido no código

| O quê | Onde | Observação |
|---|---|---|
| Tabelas tipadas | `app/supabase/migrations/20260916190000_compendium_monsters_spells_items.sql` | `compendium_monsters`, `compendium_spells`, `compendium_items`. Cada uma com `slug text not null unique`, `name`, colunas tipadas, `description`, `source text default 'homebrew'`, `data jsonb default '{}'`, `created_by`, `created_at`, `updated_at` (sem gatilho de `updated_at`). Índice GIN `to_tsvector('portuguese', name)` (não usado pelo código: as buscas usam `ilike`). RLS: `members can read X` (`using (true)` para `authenticated`) e `site admin manages X` (`is_site_admin()`). |
| Dedupe de itens | `20261115120000_compendium_items_dedupe.sql` | Apagou 107 itens sem prefixo que tinham gêmeo `srd_`. Itens SRD usam `srd_` para sempre. |
| Fontes brutas | `20260916180000_admin_compendium_sources.sql` | `profiles.is_site_admin`, `is_site_admin()` SECURITY DEFINER, tabela `compendium_sources` (Markdown de livros do admin) e bucket privado `compendium` (só admin). |
| Combate | `20261201120000_combat_encounters.sql`, `20261201130000_combat_add_monsters.sql` | `open_encounter` copia `hit_points` e `armor_class` de `compendium_monsters` por `monster_slug`; `add_encounter_monsters` lê o monstro e cria o token com `creature_size = size`. As duas são SECURITY DEFINER e ignoram RLS. `tokens.monster_slug` tem 1 a 120 caracteres. |
| Visão (planejada) | `docs/superpowers/plans/2026-12-01-visao.md` | Gatilho `tokens_senses_from_source` vai ler `compendium_monsters.senses`. |
| Ficha | `20261115130000_character_spells_items_slots.sql`, `app/src/lib/sheet.ts` | `character_spells.spell_slug` (1 a 120) e `character_items.item_slug` (1 a 120, ou item avulso), sem FK. `characters.race`, `class`, `background` são texto livre. |
| Funções do app | `app/src/lib/compendium.ts` | `slugify`, tipos de linha, `CompendiumEntityKind = 'monster' \| 'spell' \| 'item'`, `COMPENDIUM_TABLE`, `COMPENDIUM_LABEL`, `COMPENDIUM_EXAMPLE`, tamanhos de criatura. |
| Consultas | `app/src/lib/compendiumLookup.ts` | `fetch*BySlugs`, `searchSpells` (nome, nível, classe), `searchMonsters` (nome, CR máximo), `searchItems` (nome, categoria), limite 30, `ilike` escapado. |
| Navegador | `app/src/components/CompendiumBrowser.tsx` (226 linhas), `app/src/app/compendium/page.tsx` | Três abas, `ilike` sem escape, 40 resultados, cartões expansíveis com texto puro. |
| Importador | `app/src/components/CompendiumBulkImportForm.tsx`, `app/src/app/admin/compendium/page.tsx` | `JSON.parse`, aceita array ou `{"monsters": [...]}`, exige `name`, gera slug, apaga `kind`, põe `created_by`, `upsert` por `slug` em lotes de 200. Sem validação: uma chave desconhecida derruba o lote de 200. |
| Seed | `app/supabase/seed-data/` | `monsters.json` 331, `spells.json` 339, `items.json` 333 (todos com `source` `SRD 5.2 (CC-BY-4.0)`). Nenhum item mágico com `rarity` (o SRD 5.2.1 tem cerca de 240). Não existe `supabase/seed.sql`: o conteúdo entra pelo painel. Produção tem 120 monstros, cerca de 100 magias e os 333 itens. |
| Teste do seed | `app/src/lib/compendiumSeed.test.ts` | Só itens: nomes e slugs únicos, 333 itens, escudo, `weapon_detail` e `armor_detail`. |
| Condições | `app/src/lib/combat.ts` | `ConditionKey` com 14 chaves (`blinded` ... `unconscious`) e exaustão de 1 a 6 à parte. É a lista canônica do combate. |
| Dependências | `app/package.json` | Sem Zod nem outra biblioteca de validação, sem biblioteca de Markdown. |
| `parser/`, `scraper/` | raiz | `parser/` converte Markdown de monstros e magias; `scraper/` é só um contrato de exemplo contra fixture local, e o README dele já recusa raspar Roll20, D&D Beyond e 5etools. Nenhum dos dois entra neste subprojeto. |
| Postgres local | `app/supabase/config.toml` | `major_version = 17` (view com `security_invoker` disponível). |

### 3.1. O que o SRD 5.2.1 cobre (conferido no PDF oficial)

Conferido no `SRD_CC_v5.2.1.pdf` (CC-BY-4.0), baixado do site oficial para um diretório fora do repositório. [V] conferido; [I] interpretação nossa ou incerto.

| Categoria | No SRD 5.2.1 |
|---|---|
| Classes e subclasses | [V] 12 classes, uma subclasse cada (Berserker, Lore, Life, Land, Champion, Open Hand, Devotion, Hunter, Thief, Draconic Sorcery, Fiend Patron, Evoker) |
| Antecedentes | [V] 4: Acolyte, Criminal, Sage, Soldier; e a regra "Creating a Background" no Gameplay Toolbox |
| Espécies | [V] 9: Dragonborn, Dwarf, Elf, Gnome, Goliath, Halfling, Human, Orc, Tiefling |
| Talentos | [V] origem, gerais, estilos de luta e dádivas épicas (Boon of Combat Prowess, Dimensional Travel, Fate, Irresistible Offense, Spell Recall, the Night Spirit, Truesight) |
| Opções de classe | [V] Metamagic Options (Feiticeiro) e Eldritch Invocation Options (Bruxo). Sem manobras (Battle Master não está) |
| Idiomas | [V] tabelas Standard Languages e Rare Languages |
| Ações | [V] seção Actions e Rules Glossary (Attack, Dash, Disengage, Dodge, Help, Hide, Influence, Magic, Ready, Search, Study, Utilize) |
| Condições | [V] 15 no Rules Glossary (incluindo Exhaustion) |
| Doenças | [V] Magical Contagions: Cackle Fever, Sewer Plague, Sight Rot; e Curses (Demonic Possession) |
| Perigos | [V] Environmental Effects (Deep Water, Extreme Cold, Extreme Heat, Frigid Water, Heavy Precipitation, High Altitude, Slippery Ice, Strong Wind, Thin Ice), Fear and Mental Stress, e os perigos do glossário (Burning, Dehydration, Falling, Malnutrition, Suffocation) [I: lista do glossário a reconferir na transcrição] |
| Armadilhas | [V] 8: Collapsing Roof, Falling Net, Fire-Casting Statue, Hidden Pit, Poisoned Darts, Poisoned Needle, Rolling Stone, Spiked Pit. Formato: severidade (Nuisance ou Deadly) e faixa de níveis, Trigger, Duration, efeito, Detect and Disarm, At Higher Levels |
| Objetos | [V] "Breaking Objects" no glossário com as tabelas Object Armor Class e Object Hit Points, e Damage Threshold |
| Veículos | [V] tabela Airborne and Waterborne Vehicles (Airship, Galley, Keelboat, Longship, Rowboat, Sailing Ship, Warship) com Speed, Crew, Passengers, Cargo, AC, HP, Damage Threshold, Cost; e montarias e veículos puxados (Tack, Harness, and Drawn Vehicles). Sem armas nem componentes de navio |
| Itens | [V] equipamento, propriedades e Mastery Properties de armas, venenos, e Magic Items A-Z (cerca de 240 entradas) |
| Magias | [V] Spell Descriptions (o seed tem 339) |
| Bestiário | [V] Monsters A-Z e Animals (o seed tem 331) |
| Baralhos | [V] não há Deck of Many Things nem outro baralho |
| Deidades | [V] não há panteão; o Clérigo só menciona "deity or pantheon" |
| Bastiões, cultos, dádivas sobrenaturais (bênçãos, encantos), psiônicos | [V] não estão no SRD 5.2.1 |
| Outras opções de criação | [V] não há linhagens ou origens opcionais além das da espécie; só "Creating a Background" |

Consequência: 9 categorias (Cults, Supernatural Boons, Bastions, Decks, Deities, Supernatural Gifts & Rewards, Psionics, Other Character Creation Options e boa parte de Other Options and Features) entram só como formato, com um exemplo homebrew escrito do zero. O conteúdo vem dos livros do dono pelo painel, privado, ou de homebrew do grupo.

O SRD 5.1 (5e de 2014) também é CC-BY-4.0. Este desenho suporta a edição 2014, mas não traz conteúdo do SRD 5.1 (decisão D7).

## 4. Arquitetura do modelo

### 4.1. Opções

| | Como funciona | Validação | Facetas | RLS | Tipos TS | Migrações futuras | Simplicidade |
|---|---|---|---|---|---|---|---|
| (a) Uma tabela por categoria | 24 tabelas novas `compendium_<categoria>` com colunas tipadas, como o `README.md` dos modelos propõe | Forte no banco (colunas e `check`) | Por coluna, índice comum | 24 pares de política e 24 testes | Gerados por tabela | Cada campo novo é migração; categoria nova é tabela nova | Baixa: 24 tabelas para dezenas de linhas cada |
| (b) Tudo genérico | Uma `compendium_entries` para tudo, e as três tabelas atuais migradas para ela | Só no app, mais `check` mínimos | Colunas genéricas e `jsonb` | Uma política | Union discriminada no app | Campo novo não precisa de migração | Média, mas a migração dos três quebra o combate e a ficha |
| (c) Híbrido | Três tabelas tipadas ficam; as outras 24 categorias vão para uma `compendium_entries` genérica com colunas comuns, poucas colunas de faceta e `data jsonb`; uma view une as quatro para a busca | Zod por categoria no app, `check` comuns no banco | Colunas de faceta + GIN em `data` | Uma regra por pacote, aplicada às quatro tabelas | Union discriminada | Categoria nova é uma linha no `check` e um schema Zod | Alta |

### 4.2. Recomendação: (c) híbrido

- Monstros, magias e itens são os únicos lidos por SQL (combate, visão) e pela ficha com colunas tipadas, e são os mais volumosos (cerca de 1000 linhas hoje, 1200 com itens mágicos). Mudar de tabela custa reescrever `open_encounter`, `add_encounter_monsters`, o gatilho de sentidos da visão, `compendiumLookup.ts`, `CompendiumBrowser`, os testes pgTAP, e não ganha nada.
- As outras 24 categorias têm poucas linhas (o SRD inteiro dá cerca de 200), são lidas por slug ou por busca, e a forma delas muda até o criador 5.5 existir. Um `jsonb` validado por Zod aceita essa mudança sem migração.
- A RLS e os metadados de direitos são iguais nas quatro tabelas, pela coluna `pack_id` (seção 5.2).
- A view `compendium_index` dá uma busca única para o painel lateral, sem union no cliente.

Unificar as três tabelas na genérica fica registrado como fase H, não recomendada (D2).

### 4.3. Mapa das 23 categorias do pedido

| Categoria do pedido | Tipo (`CompendiumKind`) | Onde mora |
|---|---|---|
| Classes | `class`, `subclass` | `compendium_entries` |
| Backgrounds | `background` | `compendium_entries` |
| Feats | `feat` | `compendium_entries` |
| Species | `species` | `compendium_entries` |
| Other Character Creation Options | `character-option` | `compendium_entries` |
| Other Options and Features | `class-option` | `compendium_entries` |
| Cults | `cult` | `compendium_entries` |
| Supernatural Boons | `boon` | `compendium_entries` |
| Objects | `object` | `compendium_entries` |
| Traps | `trap` | `compendium_entries` |
| Hazards | `hazard` | `compendium_entries` |
| Actions | `action` | `compendium_entries` |
| Bastions | `bastion-facility` | `compendium_entries` |
| Bestiary | `monster` | `compendium_monsters` (existe) |
| Conditions & Diseases | `condition`, `disease` | `compendium_entries` |
| Decks | `deck` | `compendium_entries` |
| Deities | `deity` | `compendium_entries` |
| Items | `item` (e `item-property` de apoio) | `compendium_items` (existe) e `compendium_entries` |
| Languages | `language` | `compendium_entries` |
| Supernatural Gifts & Rewards | `gift` | `compendium_entries` |
| Psionics | `psionic` | `compendium_entries` |
| Spells | `spell` | `compendium_spells` (existe) |
| Vehicles | `vehicle` | `compendium_entries` |
| (apoio) Tabelas roláveis | `table` | `compendium_entries` |

Os nomes das categorias do pedido coincidem com a navegação de sites de referência conhecidos. Usamos só os nomes como lista; nenhum conteúdo nem estrutura de dados é copiado de lá.

Modelos antigos sem categoria própria: `skill.json` (perícias continuam em `app/src/lib/dnd.ts`), `tool.json` (ferramenta é item `category: tools`, com o detalhe em `data.tool`), `weapon-mastery.json` (vira `item-property` com `subtype: mastery`), `rollable-table.json` (vira `table`), `encounter-template.json` e `journal-page.json` (ficam para o 5.6; não são compêndio global).

## 5. Dados

### 5.1. Pacotes (`compendium_packs`)

Um pacote é uma fonte de conteúdo com um só conjunto de direitos: o SRD 5.2.1, o homebrew do grupo, um livro do dono. Origem, licença, atribuição e visibilidade moram no pacote; toda entrada aponta para um pacote. Assim o mesmo livro não fica com uma entrada pública e outra privada por engano, e liberar um livro para uma campanha é uma linha só.

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid | chave primária |
| `slug` | text | único, `^[a-z0-9]+(-[a-z0-9]+)*$`, 1 a 40. Ex.: `srd-5-2-1`, `homebrew`, `phb-2024` |
| `name` | text | 1 a 120. Ex.: `System Reference Document 5.2.1` |
| `edition` | text | `2024` ou `2014`, padrão das entradas do pacote |
| `license` | text | `cc-by-4.0` (SRD), `own` (homebrew do grupo), `personal-copy` (livro que o dono possui; uso privado da mesa), `other` |
| `visibility` | text | `public` (todo usuário autenticado), `campaigns` (membros das campanhas ligadas e admin), `private` (só admin do site) |
| `attribution` | text | 0 a 1000. Para o SRD, o texto exato exigido (seção 13) |
| `slug_prefix` | text | 0 a 16, `^([a-z0-9]+_)?$`. Vazio no SRD; `homebrew_` no homebrew; obrigatório (não vazio) quando `license` é `personal-copy` ou `other` |
| `in_repo` | boolean | verdadeiro só quando o conteúdo pode estar no repositório (`cc-by-4.0` ou `own`). `check (not in_repo or license in ('cc-by-4.0','own'))` |
| `notes` | text | 0 a 2000, para o admin |
| `created_by`, `created_at`, `updated_at` | | |

`check (license <> 'personal-copy' or visibility <> 'public')`: livro do dono nunca é público.

`compendium_pack_campaigns (pack_id, campaign_id)`, chave primária composta, FK com `on delete cascade` nos dois lados: as campanhas que leem um pacote `campaigns`.

A migração cria dois pacotes com UUID fixo: `srd-5-2-1` (`public`, `cc-by-4.0`, `in_repo`, edição 2024) e `homebrew` (`public`, `own`, `in_repo`, prefixo `homebrew_`, edição 2024).

### 5.2. Campos comuns de toda entrada

Valem para `compendium_entries` e passam a existir também nas três tabelas tipadas (colunas novas, aditivas).

| Campo | Tipo | Regra |
|---|---|---|
| `slug` | text | 1 a 120, `^[a-z0-9]+([_-][a-z0-9]+)*$`. Estável para sempre (seção 5.4) |
| `name` | text | 1 a 120, sem espaços nas pontas. Inglês, como o SRD |
| `name_pt` | text nulo | 1 a 120. Nome em pt-BR opcional, entra na busca |
| `edition` | text | `2024` (5.5e) ou `2014` (5e). Padrão do pacote |
| `pack_id` | uuid | FK `compendium_packs`, `on delete restrict`. Define licença, atribuição e visibilidade |
| `source` | text | Já existe nas três tabelas. Passa a ser texto de exibição (ex.: `SRD 5.2.1 p. 199`), 0 a 200. Não decide nada |
| `summary` | text | 0 a 500, uma ou duas frases para listas e dicas |
| `description` / `description_md` | text | Markdown seguro (seção 5.6). Nas três tabelas continua `description`; na genérica é `description_md`, até 100 000 caracteres |
| `tags` | text[] | cada uma `^[a-z0-9-]{1,40}$`, até 20 |
| `relations` | jsonb | array de `{type, kind, slug}` (seção 5.5), até 100 |
| `schema_version` | int | começa em 1; sobe quando o formato do `data` de uma categoria muda de forma incompatível |
| `data` | jsonb | objeto; o que é próprio da categoria |
| `created_by`, `created_at`, `updated_at` | | como hoje |

Só a tabela genérica tem `category` e as colunas de faceta da seção 5.3.

### 5.3. `compendium_entries`

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid | chave primária |
| `category` | text | uma das 24 do `check` (seção 4.3, sem `monster`, `spell`, `item`) |
| campos comuns | | seção 5.2 |
| `subtype` | text nulo | `^[a-z0-9-]{1,40}$`. Faceta principal de cada categoria (seção 7) |
| `parent_slug` | text nulo | 1 a 120. Pai na hierarquia: a classe da subclasse. As cartas ficam dentro do baralho e não são entradas próprias |
| `level` | int nulo | 0 a 30. Nível usado para ordenar e filtrar (seção 7 diz qual em cada categoria) |
| `rarity` | text nulo | `common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact` (para dádivas e baralhos) |
| `search` | tsvector | gerada (seção 9.2) |

Restrições: `unique (category, slug)`; `check` de cada regra da seção 5.2; `jsonb_typeof(data) = 'object'`, `jsonb_typeof(relations) = 'array'`.

Índices: `(category, name)`, `(category, subtype)`, `(category, level)`, `(category, parent_slug)`, `(pack_id)`, GIN em `tags`, GIN `jsonb_path_ops` em `data`, GIN em `search`.

O banco não valida o conteúdo de `data` por categoria. Só o admin do site escreve, pelo importador que valida com Zod; um `check` em plpgsql por categoria duplicaria a regra em duas linguagens (é o mesmo motivo da decisão de visão de não duplicar regra em SQL).

### 5.4. Slugs, edições e duplicatas

Regras:
1. O slug é a identidade e nunca muda. Corrigir nome muda `name`, não `slug`.
2. Único por tabela; na genérica, único por `(category, slug)`. A ficha e os tokens continuam referenciando só o slug.
3. Slugs existentes ficam como estão: monstros e magias sem prefixo, itens SRD com `srd_`.
4. SRD novo: sem prefixo, em inglês, kebab-case do nome (`slugify`). Itens mágicos do SRD seguem a convenção de itens: `srd_bag-of-holding`.
5. Pacote com `slug_prefix`: todo slug do pacote começa com o prefixo, que só tem letras minúsculas e dígitos seguidos de `_` (`homebrew_lantern-of-embers`, `phb24_hex`). Slug gerado pelo importador já leva o prefixo. Isso impede que um livro do dono ou um homebrew sobrescreva uma entrada do SRD ou de outro livro.
6. Edição: em pacote sem prefixo, a versão 2024 usa o slug base e a versão 2014 da mesma coisa ganha o sufixo `-2014` (`fireball` e `fireball-2014`). Em pacote com prefixo, o prefixo já separa e não há sufixo (`phb14_fireball`). As duas versões se apontam por `relations` `{type: 'edition-variant'}`.
7. Dentro de uma tabela, uma entrada pertence a um só pacote. Importar um slug que já existe em outro pacote é conflito: o importador recusa o registro, salvo se o admin marcar `Move entries between packs` (seção 8.4).
8. Mesmo nome (sem caixa nem acento), mesma categoria e mesma edição em slugs diferentes geram aviso de possível duplicata, não erro (ex.: `goblin-warrior` do SRD e `homebrew_goblin-warrior`).

### 5.5. Relações

`relations` é uma lista de `{type, kind, slug}`:

| `type` | Uso |
|---|---|
| `edition-variant` | a mesma coisa na outra edição |
| `grants` | a entrada concede outra (antecedente concede talento; espécie concede magia; item concede magia) |
| `requires` | pré-requisito (talento exige outro talento; invocação exige magia) |
| `see-also` | referência solta |
| `item` | a versão comprável no inventário (baralho, veículo, ferramenta) |
| `stat-block` | o monstro que representa a entrada no combate (montaria, veículo de guerra homebrew) |

As relações mais usadas também têm campo próprio no `data` (por exemplo `origin_feat_slug` no antecedente), porque a ficha vai ler esses campos; `relations` é a lista genérica para o navegador e a checagem de referências. A checagem (`checkReferences`) roda no seed e na prévia do importador: referência a slug inexistente é aviso, não erro (a ordem de importação pode trazer o alvo depois).

### 5.6. Markdown seguro

Texto de descrição é Markdown restrito: parágrafos, `###` e `####`, listas com `-` e `1.`, negrito, itálico, tabelas com `|`, e links internos `[[Nome]]` ou `[[kind:slug|Texto]]`. HTML não é interpretado (aparece como texto). Links externos aparecem como texto. O renderizador próprio (`markdownLite.ts`) converte em uma árvore e o componente monta elementos React, sem `dangerouslySetInnerHTML` (D10).

### 5.7. Colunas novas nas três tabelas tipadas

Em `compendium_monsters`, `compendium_spells`, `compendium_items` (todas aditivas, com padrão):
- `pack_id uuid not null default '<uuid do homebrew>' references compendium_packs`, preenchida na migração: `source` começando com `SRD` vai para o pacote SRD, o resto para `homebrew`.
- `edition text not null default '2024'`, `name_pt text`, `summary text not null default ''`, `tags text[] not null default '{}'`, `relations jsonb not null default '[]'`, `schema_version int not null default 1`, `search tsvector` gerada.
- Os `check` de slug não são aplicados com `validate` nas linhas existentes: entram como `not valid` e são validados na mesma migração só se todas as linhas passarem (os 1003 slugs do seed passam na regra; a migração confere com `validate constraint`, e se falhar em produção a migração falha inteira e nada muda).

Nada é renomeado e nada é apagado. O índice antigo `to_tsvector('portuguese', name)` fica até a fase F, que o troca pelo da coluna `search`.

## 6. Validação

### 6.1. Biblioteca

Zod 3 (`zod@3.23.8`) como única dependência nova (D3). Alternativa: validador próprio em TypeScript (sem dependência, mas mais código e mensagens piores). Os schemas ficam em `app/src/lib/compendium/schemas/`, um arquivo por tipo, e não existe `app/src/lib/compendium/index.ts` (para `@/lib/compendium` continuar resolvendo o `compendium.ts` atual).

### 6.2. Formato de importação

Cada registro é "plano": campos comuns e campos da categoria no mesmo objeto, como os modelos de `docs/compendium-templates/` já fazem. Um `data` explícito no registro é mesclado (os campos da categoria vencem). O importador decide a categoria por `category` (ou `kind`, aceito por compatibilidade com a saída do `parser/`) no registro, ou pela categoria escolhida no formulário.

Arquivo aceito: array de registros; ou `{"monsters": [...]}`, `{"spells": [...]}`, `{"items": [...]}` (compatível com hoje); ou `{"pack": "<slug>", "entries": [...]}` com categorias misturadas.

### 6.3. Schemas

- `base.ts`: `slugSchema`, `nameSchema`, `editionSchema`, `tagsSchema`, `relationSchema`, `diceSchema` (`^\d{1,3}d\d{1,3}([+-]\d{1,3})?$`), `abilitySchema` (`str` ... `cha`), `skillSchema` (chaves de `SKILLS` em `dnd.ts`), `featureSchema`, `choiceSchema`, `effectSchema`, `entryCommonSchema`.
- `monster.ts`, `spell.ts`, `item.ts`: `.strict()` com exatamente as colunas da tabela mais os campos comuns, para que chave desconhecida seja erro na prévia e não derrube o lote no banco. Campos estruturados opcionais de ação de monstro (`kind`, `attack_bonus`, `damage[]` etc.) como no `monster.json`.
- Um arquivo por categoria da genérica, com os campos da seção 7. Campos desconhecidos na genérica: erro (`.strict()`), salvo dentro de `data.extra` (objeto livre, para o que ainda não tem campo).
- `registry.ts`: `SCHEMAS: Record<CompendiumKind, ZodTypeAny>`, `FACETS_OF: Record<EntryCategory, (r) => {subtype, parent_slug, level, rarity}>`, `toRow(kind, record, pack)`.
- `featureSchema`: `{key, name, level?, desc, uses?: {count?: number, formula?: string, recharge?: 'turn'|'short'|'long'|'dawn'}, choices?: choice[], effects?: effect[]}`.
- `choiceSchema`: `{id, type, count, from?: string[], filter?: {kind, subtype?, tags?}, label?}`, `type` em `skill`, `tool`, `language`, `feat`, `asi-or-feat`, `subclass`, `weapon-mastery`, `spell`, `cantrip`, `expertise`, `class-option`, `ability`, `equipment`, `other`.
- `effectSchema`: `{type, ...}` com `type` em `sense`, `sense-bonus`, `speed`, `resistance`, `immunity`, `proficiency`, `language`, `ability-increase`, `ac`, `hp-per-level`, `spell-granted`, `resource`, `note`, e os demais campos livres (`passthrough`). O motor do 5.5 fecha esse formato.

### 6.4. Regras além do tipo (`superRefine`)

- Classe: `progression` com exatamente 20 itens, níveis 1 a 20 em ordem; `proficiency_bonus` igual a `2 + floor((nível - 1) / 4)`; toda chave em `progression[].features` existe em `features`; arrays de conjuração com 20 posições; `subclass_level` entre 1 e 20.
- Antecedente 2024: `ability_score_options` com 3 atributos distintos, `origin_feat_slug` presente, 2 perícias.
- Talento: `ability_score_increase.options` não vazio quando existe.
- Tabela rolável: intervalos sem lacuna nem sobreposição cobrindo o dado (`1d6` cobre 1 a 6; `1d100` cobre 1 a 100).
- Baralho: chaves de carta únicas; `draw_die` cobre o número de cartas quando informado.
- Armadilha: `level_min <= level_max`; faixas de `scaling` sem sobreposição.
- Magia: `material_note` só com `material`; nível 0 a 9.
- Monstro: `size` na lista; `challenge_rating` e `challenge_rating_decimal` coerentes (`1/4` e 0,25); `senses.passive_perception` presente.
- Pacote com `slug_prefix`: slug começa com ele.

### 6.5. Testes de validação

- Cada schema com um exemplo válido mínimo, um completo e casos inválidos nomeados (campo faltando, enum errado, dado mal escrito, chave desconhecida).
- Todos os JSONs de `docs/compendium-templates/` passam no schema do tipo (os modelos são atualizados para o formato final na fase D e E; os de categoria nova são criados).
- Todos os arquivos de `app/supabase/seed-data/` passam (monstros, magias, itens e os novos), com slugs únicos e referências resolvidas dentro do seed.

## 7. As categorias

Formato de cada item: o que é; campos essenciais (E) e opcionais (O), todos dentro do registro plano (os comuns da seção 5.2 valem sempre e não são repetidos); colunas de faceta; uso no app; SRD.

### 7.1. Classes (`class`) e subclasses (`subclass`)

Classe: a profissão do personagem, com progressão de 1 a 20.
- E: `hit_die` (6, 8, 10, 12); `primary_abilities` (1 ou 2); `saving_throw_proficiencies` (2); `skill_choices` `{count, from}`; `armor_proficiencies`, `weapon_proficiencies` (listas de texto: `light`, `medium`, `heavy`, `shields`, `simple`, `martial`, ou slugs de item); `starting_equipment` `[{option: 'A', items: [{slug, quantity}], gold_gp}]`; `subclass_level`; `progression[20]` `{level, proficiency_bonus, features: [chaves], columns: {...}, choices: [choice]}`; `features[]` (`featureSchema`, com `level`).
- O: `tool_proficiencies` (`[{slug}]` ou `[{choose, from}]`); `spellcasting` (nulo ou `{ability, kind: 'prepared'|'known'|'pact', spell_list, focus, ritual_casting, cantrips_known[20], prepared_spells[20], slots: {"1": [20], ..., "9": [20]}}`, e para pacto `{pact_slots[20], pact_slot_level[20]}`); `multiclass` `{prerequisites: {str: 13}, proficiencies_gained: {...}}`; `subclass_slugs` (derivado; não obrigatório porque a subclasse aponta para a classe); `columns_labels` (rótulos das colunas da tabela, ex.: `rages`).
- Faceta: `level` nulo; `subtype` nulo; `tags` (ex.: `spellcaster`).
- Subclasse: E `class_slug` (vai para `parent_slug`), `features[]` com `level`. O: `granted_spells` `[{level, spell_slugs}]`, `choices`.
- Uso: o criador 5.5 lê classe e subclasse para montar a ficha e a subida de nível (dado de vida, salvaguardas, perícias, espaços de magia por `set_spell_slot_max`, escolhas de cada nível); a ficha mostra as features por nível; o navegador mostra a tabela de progressão montada de `progression` e `columns`.
- SRD: 12 e 12.

### 7.2. Antecedentes (`background`)

- E (2024): `ability_score_options` (3 atributos), `origin_feat_slug`, `skill_proficiencies` (2), `tool_proficiency` (`{slug}` ou `{choose, from}`), `starting_equipment` (opção A com itens e opção B com ouro).
- E (2014): `skill_proficiencies`, `feature` `{name, desc}`. O (2014): `languages` `{choose}`, `personality_tables` (slugs de `table`).
- O: `ability_score_rule` (texto, ex.: `+2/+1 or +1/+1/+1`).
- Faceta: `subtype` nulo; `relations` `grants` para o talento.
- Uso: criador (atributos, perícias, ferramenta, talento de origem, inventário em `character_items`); a ficha guarda o nome em `characters.background` até o 5.5 criar `background_slug`.
- SRD: 4, e a regra "Creating a Background" como `character-option` (seção 7.5).

### 7.3. Talentos (`feat`)

- E: `feat_category` (`origin`, `general`, `fighting-style`, `epic-boon`; em 2014 só `general`), `benefits[]` (`featureSchema`).
- O: `prerequisite` (texto), `prerequisite_rule` `{level?, abilities?: {str: 13}, feats?: [slug], class_feature?: text, spellcasting?: bool, proficiency?: text}`, `repeatable`, `ability_score_increase` `{options, amount, max}`.
- Faceta: `subtype` = `feat_category`; `level` = `prerequisite_rule.level`.
- Uso: escolhas `feat` e `asi-or-feat` do criador; talento de origem do antecedente; a ficha lista os talentos com o texto. As dádivas épicas do 2024 são talentos desta categoria, não `boon` nem `gift`.
- SRD: origem, gerais, estilos de luta e 7 dádivas épicas.

### 7.4. Espécies (`species`)

- E: `creature_type` (padrão `humanoid`), `size_options` (valores de `CreatureSize`), `speed` `{walk, fly?, swim?, climb?}`, `traits[]` (`featureSchema`; Darkvision como `effects: [{type: 'sense', sense: 'darkvision', range_ft: 60}]`, igual à visão).
- O: `lineage_options` `[{key, name, traits[], spells?}]` (Elfo, Gnomo, Tiefling, Draconato no 2024), `lifespan`, `languages` (só 2014: `{fixed: [slugs], choose}`), `ability_score_increase` (só 2014).
- Faceta: `subtype` nulo; `tags` (ex.: `darkvision`).
- Uso: criador (tamanho e token, deslocamento, sentidos para `characters.senses` da visão, traços); ficha (traços).
- SRD: 9.

### 7.5. Outras opções de criação (`character-option`)

Opções de criação que não são espécie, antecedente, classe nem talento: linhagem personalizada, origem opcional, métodos de gerar atributos, regra de criar antecedente, opção de equipamento inicial, regra de idade ou altura.
- E: `option_kind` (`lineage`, `origin`, `ability-generation`, `background-rule`, `starting-option`, `other`), `features[]` ou `rules_md` (um dos dois).
- O: `applies_to` `{kinds: ['species'|'background'|'class'], slugs?: []}`, `replaces` (o que a opção substitui, texto), `choices[]`, `dm_approval` (bool, padrão verdadeiro).
- Faceta: `subtype` = `option_kind`.
- Uso: o criador mostra as opções que o mestre liberou (lista de slugs por campanha, no 5.5); referência no navegador. Os métodos padrão (Standard Array, Point Buy, Roll) também ficam em código no 5.5; aqui é o texto.
- SRD: só a regra "Creating a Background" e os métodos de atributo (texto de Character Creation).

### 7.6. Outras opções e recursos (`class-option`)

Escolhas opcionais de classe: invocações, metamagia, manobras, estilos de luta (2014), infusões, runas, disparos arcanos, dádivas de pacto, e afins.
- E: `option_kind` (`eldritch-invocation`, `metamagic`, `maneuver`, `fighting-style`, `infusion`, `rune`, `arcane-shot`, `pact-boon`, `other`), `class_slugs` (quem pode escolher), `benefits[]`.
- O: `subclass_slugs`, `prerequisite`, `prerequisite_rule` `{level?, class_level?, feature?, spell?: slug, pact?: text}`, `repeatable`, `cost` `{resource: 'sorcery-points'|'superiority-dice'|'focus-points'|'psionic-energy'|'other', amount}`.
- Faceta: `subtype` = `option_kind`; `level` = nível mínimo; `data.class_slugs` filtrado por GIN (`data @> {"class_slugs": ["warlock"]}`).
- Uso: escolhas `class-option` na progressão da classe (`filter: {kind: 'class-option', subtype: 'eldritch-invocation'}`); a ficha lista as escolhidas como features; recurso gasto (pontos de feitiçaria) fica para o 5.2/5.5.
- SRD: Metamagic Options e Eldritch Invocation Options.

### 7.7. Cultos (`cult`)

Organização secreta ou religiosa usada como antagonista ou facção.
- E: `goals_md`, `typical_members` (texto ou slugs de monstro em `relations`).
- O: `deity_slug` ou `patron` (texto), `alignment`, `ranks` `[{name, desc}]`, `signs` (símbolos, saudações), `rituals_md`, `lairs_md`, `hooks_table` (slug de `table`), `boon_slugs` (dádivas que o culto concede).
- Faceta: `subtype` (`religious`, `elemental`, `demonic`, `other`).
- Uso: referência do mestre; links `[[...]]` no diário (5.6); os membros viram tokens pelos monstros relacionados. Segredos do mestre não ficam no compêndio (todo membro lê o que o pacote libera): ficam no diário privado do 5.6.
- SRD: nenhum. Formato e exemplo homebrew.

### 7.8. Dádivas sobrenaturais (`boon`)

Dádiva concedida por uma entidade (demônio, diabo, fada, patrono) a quem a serve, com benefício e custo.
- E: `granted_by` (texto e, se houver, `relations` `stat-block` ou deidade), `benefits[]`.
- O: `requirements_md`, `drawbacks_md`, `duration` (texto), `revocation_md`, `effects[]`.
- Faceta: `subtype` (`demonic`, `fiendish`, `celestial`, `fey`, `elemental`, `other`).
- Uso: a ficha lista a dádiva como feature com origem; referência do mestre. As dádivas épicas do 2024 ficam em `feat` (7.3); bênçãos e encantos ficam em `gift` (7.20).
- SRD: nenhuma. Formato e exemplo homebrew.

### 7.9. Objetos (`object`)

Objeto com estatísticas de combate: porta, estátua, carroça, barricada, máquina de cerco.
- E: `object_size` (`tiny` ... `gargantuan`), `armor_class`, `hit_points` (número ou `{dice, average}`).
- O: `substance` (`cloth`, `crystal`, `wood`, `stone`, `iron`, `mithral`, `adamantine`, ...), `resilience` (`fragile`, `resilient`), `damage_threshold`, `damage_immunities` (padrão `poison`, `psychic`), `damage_resistances`, `damage_vulnerabilities`, `condition_immunities`, `actions[]` (máquina de cerco, com os campos estruturados de ação de monstro), `crew` (operadores).
- Faceta: `subtype` (`object`, `siege-equipment`, `furniture`, `structure`); `level` nulo.
- Uso: mapa (token do mestre com tamanho de `object_size`); combate com PV e CA na fase G; as tabelas Object Armor Class e Object Hit Points do SRD ficam como `table` para o mestre consultar.
- SRD: as duas tabelas e a regra de Damage Threshold; objetos prontos não.

### 7.10. Armadilhas (`trap`)

- E: `severity` (`nuisance` ou `deadly` no 2024; `setback`, `dangerous`, `deadly` no 2014), `level_min`, `level_max`, `trigger`, `duration`, `effect_md`.
- O: `nature` (`mechanical`, `magical`), `complexity` (`simple`, `complex`), `save` `{ability, dc}`, `attack` `{bonus}`, `damage` `[{dice, type}]`, `conditions` (chaves de condição aplicadas), `detect` `[{action: 'search', ability, skill?, dc}]`, `disarm` `[{ability, skill?, tool?, dc, desc?}]`, `reset` (texto), `scaling` `[{level_min, level_max, dc?, attack?, damage?}]`, `countermeasures_md`, `set_the_trap` `{tool?, ability, skill, dc, time}`, e para complexas `initiative`, `active_elements_md`, `dynamic_elements_md`.
- Faceta: `subtype` = `severity`; `level` = `level_min`.
- Uso: o mestre põe um marcador escondido no mapa (token `custom`, `visible_to_players = false`, ligado pelo `entry` da fase G); botão `Trigger` no painel do mestre: rola o dano com o motor de dados e mostra a CD de salvaguarda; o chat registra. Sem automação de quem caiu.
- SRD: 8.

### 7.11. Perigos (`hazard`)

Perigo de ambiente ou de masmorra: frio extremo, gelo fino, vento forte, queda, sufocamento, mofo.
- E: `hazard_kind` (`environment`, `dungeon`, `planar`, `glossary`), `effect_md`.
- O: `trigger` ou `exposure` (texto, ex.: `each hour`), `interval` (`turn`, `minute`, `hour`, `day`), `save` `{ability, dc}`, `damage` `[{dice, type}]`, `conditions`, `exhaustion` (níveis ganhos), `terrain` (tags de terreno), `area` `{shape, size_ft}`, `detect` `{skill, dc}`, `mitigation_md`.
- Faceta: `subtype` = `hazard_kind`.
- Uso: referência do mestre; botão de rolagem como na armadilha; área desenhada no mapa quando o 5.4 tiver modelos de área.
- SRD: Environmental Effects (9), Fear and Mental Stress, e os do glossário.

### 7.12. Ações (`action`)

As ações gerais do jogo.
- E: `action_time` (`action`, `bonus-action`, `reaction`, `free`, `none`), `rules_md`.
- O: `check` `{ability, skill?, dc?}` (Hide: Destreza (Furtividade) CD 15; Search: Sabedoria; Study: Inteligência; Influence), `related_conditions` (chaves), `combat_only` (bool).
- Faceta: `subtype` = `action_time`.
- Uso: lista rápida no painel de combate e no modo de jogo da ficha; cada ação abre o texto; Hide e Search oferecem a rolagem da perícia pelo `useSheetRoller`. Sem efeito automático (Dodge não muda rolagens).
- SRD: 12.

### 7.13. Bastiões (`bastion-facility`)

Instalações de bastião (regra opcional do 2024).
- E: `facility_kind` (`basic`, `special`), `level` (5, 9, 13, 17 para especiais; 0 para básicas), `space` (`cramped`, `roomy`, `vast`), `desc_md`.
- O: `prerequisite`, `hirelings` (número), `orders` (subconjunto de `craft`, `empower`, `harvest`, `maintain`, `recruit`, `research`, `trade`), `order_options` `[{order, name, desc, time_days?, cost_gp?}]`, `enlarge` `{to_space, cost_gp, time_days}`, `charm`/efeito especial em `benefits[]`.
- Faceta: `subtype` = `facility_kind`; `level`.
- Uso: só referência agora. Um rastreador de bastião por personagem (instalações escolhidas, ordens por turno de bastião) fica para depois.
- SRD: nenhuma. Formato e exemplo homebrew.

### 7.14. Bestiário (`monster`)

É o `compendium_monsters` que existe. Mudanças: campos comuns (seção 5.7) e o schema estrito com os campos estruturados opcionais de ação (`kind`, `attack_type`, `attack_bonus`, `reach_ft`, `range_ft {normal, long}`, `damage[{dice, type}]`, `save_ability`, `save_dc`, `on_success`, `recharge`, `uses`) que o `monster.json` já mostra. A ficha de monstro do combate (fase C) continua lendo o texto; quando o campo estruturado existir, ele vence (mudança no `monsterStatblock.ts`, fora desta entrega).
- Uso: tokens (`add_encounter_monsters`), combate (`open_encounter`), visão (sentidos), navegador, montador.
- SRD: 331 no seed; produção tem 120.

### 7.15. Condições (`condition`) e doenças (`disease`)

Condição:
- E: `condition_key` (para as 15 do SRD, igual ao slug e a `ConditionKey` de `combat.ts`, mais `exhaustion`), `rules_md`.
- O: `levels` `[{level, effect}]` (exaustão), `effects[]`, `ends_md`, `icon` (nome de ícone interno).
- Faceta: `subtype` (`condition`, `status`); `status` é para marcas como `concentrating`, `bloodied`, `hidden`.
- Uso: o tracker de combate e a ficha mostram o texto da condição pelo slug; a lista de chaves continua em `combat.ts` (o combate não depende do banco para saber quais existem). Teste garante que as 14 chaves mais `exhaustion` existem no seed.

Doença (também maldições e contágios):
- E: `disease_kind` (`disease`, `contagion`, `curse`, `madness`), `effect_md`.
- O: `transmission`, `incubation`, `save` `{ability, dc}`, `symptoms_md`, `progression` (o que acontece a cada falha), `recovery` (ex.: 3 sucessos), `cure_md`, `immunity_after`.
- Faceta: `subtype` = `disease_kind`.
- Uso: referência do mestre; o mestre registra na ficha (texto) ou como condição; rolagem de salvaguarda pelo painel.
- SRD: 15 condições; Cackle Fever, Sewer Plague, Sight Rot, Demonic Possession.

### 7.16. Baralhos (`deck`)

Baralho mágico com cartas e efeito por carta.
- E: `cards` `[{key, name, effect_md, count?}]`, `draw_rules_md`.
- O: `variants` `[{key, name, card_keys}]` (baralho de 13 e de 22, por exemplo), `draw_die` (ex.: `1d22`), `item_slug` (o item mágico, também em `relations` `item`), `rarity`.
- Faceta: `rarity`; `subtype` nulo.
- Uso: botão `Draw a card` para o mestre (sorteio pelo motor de dados do servidor, `roll_dice`, para o resultado ser auditável no chat; mostrado só ao mestre ou a todos, escolha do mestre); referência. Cartas sacadas por campanha não são guardadas.
- SRD: nenhum. Formato e exemplo homebrew. Imagens de cartas fora do escopo.

### 7.17. Deidades (`deity`)

- E: `pantheon`, `alignment`, `domains` (slugs de domínio de Clérigo ou texto, ex.: `life`, `light`).
- O: `rank` (`greater`, `intermediate`, `lesser`, `quasi`), `symbol`, `province` (área de influência), `titles`, `worshipers`, `holy_days`, `relations` com cultos.
- Faceta: `subtype` = `pantheon` normalizado; `tags` = domínios.
- Uso: a ficha do Clérigo e do Paladino mostra a deidade (texto agora, `deity_slug` no 5.5); referência; links no diário.
- SRD: nenhuma. Formato e exemplo homebrew.

### 7.18. Itens (`item`)

É o `compendium_items` que existe, mais os campos comuns. Campos novos, todos opcionais, em `weapon_detail` e `data`:
- `weapon_detail.mastery` (slug de `item-property` de maestria: `cleave`, `graze`, `nick`, `push`, `sap`, `slow`, `topple`, `vex`), `weapon_detail.range` `{normal, long}`.
- `data.magic` `{bonus?: 1|2|3, charges?: {max, recharge: 'dawn'|'dusk'|'short'|'long'|'none', recharge_dice?}, attunement_requirement?: text, spells?: [{slug, charges?, level?}], cursed?: bool, sentient?: bool, variant_of?: slug, consumable?: bool}`.
- `data.tool` `{ability, utilize_md, craft: [slug]}` para ferramentas (substitui `tool.json`).
- Item mágico do SRD: `rarity` (`common` ... `artifact`), `requires_attunement`, `category` (`wondrous-item`, `potion`, `ring`, `rod`, `scroll`, `staff`, `wand`, `weapon`, `armor`).
- Apoio `item-property` (na genérica): `property_kind` (`property`, `mastery`), `rules_md`; `subtype` = `property_kind`. SRD: as propriedades de arma e as 8 maestrias.
- Uso: inventário, CA, ataques com maestria (texto na dica do ataque), sintonia; cargas por personagem ficam para o 5.2 (precisam de coluna em `character_items`).
- SRD: completar os cerca de 240 itens mágicos que faltam no seed (fase E).

### 7.19. Idiomas (`language`)

- E: `language_rarity` (`standard`, `rare`; `secret` para Druidic e Thieves' Cant), `typical_speakers`.
- O: `script`, `origin`, `dialects` (Primordial: Aquan, Auran, Ignan, Terran), `sign_language` (bool).
- Faceta: `subtype` = `language_rarity`.
- Uso: o criador escolhe idiomas padrão; a ficha mostra em `proficiencies_languages`; o texto de idiomas do monstro pode ganhar links depois.
- SRD: as duas tabelas.

### 7.20. Dádivas e recompensas sobrenaturais (`gift`)

Bênçãos, encantos e recompensas fora do tesouro: bênção de um deus, encanto de uso limitado, marca de prestígio, treinamento.
- E: `gift_kind` (`blessing`, `charm`, `mark-of-prestige`, `training`, `piety`, `epic-boon-2014`, `other`), `benefits[]`.
- O: `granted_by`, `uses` `{count, then: 'vanishes'|'recharges'}`, `duration`, `effects[]`.
- Faceta: `subtype` = `gift_kind`; `rarity` opcional.
- Uso: a ficha lista como feature com origem e usos; referência. Dádivas épicas do 2024 ficam em `feat`.
- SRD: nenhuma. Formato e exemplo homebrew.

### 7.21. Psiônicos (`psionic`)

Disciplinas, talentos e poderes psiônicos (material de 2014 e playtest, ou homebrew). No 2024, os poderes psiônicos de subclasse (dados de energia psiônica) ficam na própria subclasse e em `class-option`.
- E: `psionic_kind` (`discipline`, `talent`, `power`), `benefits[]` ou `modes[]`.
- O: `order` (ex.: `awakened`, `immortal`, `nomad`, `wu-jen`), `focus_md`, `modes` `[{name, cost: {resource: 'psi-points'|'psionic-energy', amount}, duration?, concentration?, desc}]`, `psi_limit`, `class_slugs`, `prerequisite`.
- Faceta: `subtype` = `psionic_kind`; `data.order`.
- Uso: referência e escolhas `class-option`-like no criador quando uma classe homebrew usar; o recurso (pontos psíquicos) fica com os recursos de classe do 5.2.
- SRD: nenhum. Formato e exemplo homebrew.

### 7.22. Magias (`spell`)

É o `compendium_spells` que existe, mais os campos comuns. Campos novos opcionais em `data`: `area` `{shape: 'cone'|'cube'|'cylinder'|'emanation'|'line'|'sphere', size_ft}`, `save_ability`, `attack` (`melee`, `ranged`), `damage` `[{dice, type}]`, `scaling` `{kind: 'cantrip'|'slot', dice}`. O texto continua sendo a fonte para `suggestSpellRolls`.
- Uso: ficha (`character_spells.spell_slug`, espaços, rolagem), navegador, área no mapa no 5.4.
- SRD: 339 no seed; produção tem cerca de 100.

### 7.23. Veículos (`vehicle`)

- E: `vehicle_kind` (`water`, `air`, `land`, `other`), `speed` `{mph?, walk_ft?, fly_ft?, swim_ft?}`, `armor_class`, `hit_points`, `crew`, `passengers`, `cargo_tons`.
- O: `damage_threshold`, `dimensions` `{length_ft, width_ft}`, `token_size` (`large` ... `gargantuan`, ou `cells` de 1 a 20), `damage_immunities` (padrão `poison`, `psychic`), `condition_immunities`, `travel_pace` (milhas por dia), `components` `[{name, count?, armor_class, hit_points, damage_threshold?, speed?, actions?}]`, `actions[]` (formato estruturado de ação de monstro, para armas de navio), `item_slug` (`relations` `item`, o veículo comprável que já está em `compendium_items`), `cost_gp`.
- Faceta: `subtype` = `vehicle_kind`.
- Uso: mapa: o mestre põe o veículo como token com pegada quadrada (`token_size` ou `ceil(max(length, width) / 5)` células, máximo 20; D12); combate: na fase G vira combatente com PV, CA e limiar de dano do casco (componentes ficam no texto); referência de viagem (velocidade e ritmo).
- SRD: 7 navios da tabela, e os veículos puxados como itens (já no seed).

### 7.24. Tabelas roláveis (`table`, apoio)

- E: `dice` (`1d4` ... `1d100`, `2d6`), `entries` `[{min, max, text, ref?: {kind, slug}}]`.
- O: `columns` (rótulos quando a tabela tem mais de uma coluna de texto), `roll_label`.
- Faceta: `subtype` (`random`, `reference`); tabelas de referência (Object Armor Class) não têm `dice`.
- Uso: botão `Roll` (motor de dados, resultado no chat); referência de outras entradas (antecedente 2014, culto, objeto).
- SRD: Object Armor Class, Object Hit Points, Travel Pace e as tabelas que as categorias acima citam.

## 8. Importador com prévia

### 8.1. Fluxo

1. O admin escolhe o pacote (lista de `compendium_packs`, com `New pack` abrindo um formulário curto) e, opcionalmente, a categoria padrão.
2. Cola o JSON ou envia o arquivo. Limites: até 10 MB e 5000 registros por importação; acima disso a prévia pede para dividir o arquivo.
3. `Preview` roda tudo no navegador, sem gravar:
   - parse e normalização (nome sem espaços nas pontas, slug gerado com o prefixo do pacote, `kind` lido e removido, `edition` padrão do pacote);
   - schema Zod do tipo (erros com índice do registro, slug e caminho do campo, ex.: `#12 fireball: level: Expected number`);
   - duplicatas dentro do arquivo (mesmo tipo e slug);
   - consulta ao banco em partes de 200 slugs por tipo (`select slug, pack_id, edition, name, updated_at`): cada registro vira `new`, `update` (mesmo pacote, conteúdo diferente), `unchanged` (mesmo pacote, conteúdo igual ao comparar a linha que seria gravada) ou `conflict` (slug existe em outro pacote);
   - avisos: possível duplicata por nome (5.4, regra 8), referência a slug inexistente (5.5), entrada de pacote `personal-copy` com `visibility` `public` (impossível pelo `check`, mas o aviso explica).
4. Resumo: `N new, N updates, N unchanged, N invalid, N conflicts, N warnings`, lista das 50 primeiras mensagens e `Copy full report`.
5. `Import N entries` (desabilitado com zero válidos) grava só os válidos não conflitantes (e os conflitantes se `Move entries between packs` estiver marcado), em partes de 200, em sequência, com barra de progresso. Erro numa parte: para, mostra a parte e a mensagem do banco, e diz quantos foram gravados. Rodar de novo é seguro (idempotente).

### 8.2. Gravação

- Três tabelas: `upsert` com `onConflict: 'slug'`. Genérica: `onConflict: 'category,slug'`.
- `toRow` monta a linha: colunas comuns, colunas de faceta derivadas por `FACETS_OF`, e o resto em `data`. `created_by` vai em todo registro com o id do admin, como hoje (o `upsert` sobrescreve o autor no update; aceito, só há um admin).
- `updated_at = now()` vai no registro (as tabelas não têm gatilho).
- `unchanged` não é enviado.

### 8.3. Por que no navegador e não numa função do banco

Só o admin do site escreve e ele já é confiável; a RLS garante que ninguém mais grava. Uma função `import_compendium(jsonb)` daria atomicidade do arquivo inteiro, mas teria de duplicar a validação em plpgsql ou aceitar qualquer `data`. Partes de 200 idempotentes resolvem o caso real (rodar de novo). Alternativa registrada: RPC transacional por parte, se surgir importação concorrente (não há).

### 8.4. Conflitos entre pacotes

Mover uma entrada de pacote muda quem pode lê-la. Por isso exige a marcação explícita, e a prévia lista cada movimento com `from <pacote> to <pacote>`.

### 8.5. Exportar

`Export JSON` por pacote e categoria baixa o mesmo formato da importação (seção 6.2), para backup e para levar homebrew de um ambiente para outro. Conteúdo `personal-copy` exportado é responsabilidade do admin; o botão mostra `Private content. Do not commit this file.`

## 9. Busca e navegação

### 9.1. Facetas

Definidas em `app/src/lib/compendium/facets.ts`, por tipo, como dados (`{key, label, kind: 'enum'|'range'|'bool'|'text', column?: string, dataPath?: string, options?}`), e transformadas em filtros do PostgREST por uma função pura testada.

| Tipo | Facetas |
|---|---|
| todos | pacote, edição, tags |
| `spell` | nível, escola, classe, ritual, concentração |
| `monster` | CR (faixa), tipo de criatura, tamanho |
| `item` | categoria, raridade, sintonia |
| `class-option` | tipo de opção (`subtype`), classe (`data.class_slugs`), nível mínimo |
| `feat` | categoria (`subtype`), nível |
| `trap` | severidade, nível |
| `subclass` | classe (`parent_slug`) |
| demais da genérica | `subtype` e `level` quando a categoria usa, raridade |

### 9.2. Texto

- Coluna gerada `search tsvector` nas quatro tabelas: `setweight(to_tsvector('simple', unaccent_basic(name)), 'A') || setweight(to_tsvector('simple', unaccent_basic(coalesce(name_pt, ''))), 'A') || setweight(to_tsvector('simple', array_to_string(tags, ' ')), 'B') || setweight(to_tsvector('simple', unaccent_basic(summary)), 'C')`.
- `unaccent_basic(text)` é uma função SQL `immutable` própria com `translate(lower(x), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')`, sem depender da extensão `unaccent` (que não é `immutable` e não serve em coluna gerada).
- Configuração `simple` e não `portuguese` nem `english` (D9): os nomes são em inglês e o `name_pt` em português; um dicionário com radicais erra um dos dois. `simple` com prefixo (`fire:*`) acha `Fireball` e `Fire Bolt` ao digitar `fire`.
- A consulta monta o `tsquery` no cliente com `buildPrefixQuery(text)`: tokens `[a-z0-9]+` depois de remover acentos, cada um com `:*`, unidos por `&`; vazio não filtra. Função pura testada. A descrição completa não entra no índice (busca por nome, nome em português, tags e resumo; é o que uma mesa usa).

### 9.3. View única

`compendium_index` (`with (security_invoker = true)`): `kind`, `slug`, `name`, `name_pt`, `edition`, `pack_id`, `summary`, `tags`, `subtype`, `level`, `search`, união das três tabelas e da genérica. Com `security_invoker`, a RLS de cada tabela vale para quem consulta. É usada pela busca geral do painel lateral; as abas por tipo consultam a tabela do tipo.

### 9.4. Paginação

50 por página, ordem por nome (e nível nas magias), `range` com `count: 'exact'` só na primeira página da consulta. Volume total esperado: 1500 a 5000 linhas; não precisa de cursor.

### 9.5. Navegador e painel lateral

- `/compendium`: lista de tipos à esquerda (agrupados: Character, Rules, Bestiary, Items and Spells, DM), facetas, busca, resultados paginados e detalhe da entrada com o Markdown renderizado, o pacote, a edição e a atribuição (CC-BY-4.0 aparece em toda entrada do SRD).
- Painel no mapa: aba `Compendium` na coluna lateral do `MapTable` (mestre e jogador), com a busca geral pela view, detalhe compacto, e ações por tipo: `Send to chat` (link `[[kind:slug|Nome]]` no chat), para o mestre `Add to encounter` (monstro, pelo montador existente) e, na fase G, `Place on map` (armadilha, perigo, objeto, veículo).
- Componentes novos; `CompendiumBrowser.tsx` atual é substituído por eles na fase F.

## 10. RLS e privacidade

### 10.1. Regra

Uma função define quais pacotes o usuário lê:

```sql
create function public.compendium_readable_pack_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.compendium_packs p
   where public.is_site_admin()
      or p.visibility = 'public'
      or (p.visibility = 'campaigns' and exists (
            select 1 from public.compendium_pack_campaigns pc
              join public.campaign_members cm on cm.campaign_id = pc.campaign_id
             where pc.pack_id = p.id and cm.user_id = auth.uid()));
$$;
```

Políticas de leitura nas quatro tabelas de conteúdo: `using (pack_id in (select public.compendium_readable_pack_ids()))` (a subconsulta é avaliada uma vez por consulta). Escrita: só `is_site_admin()`, como hoje. `compendium_packs`: leitura com a mesma regra pelo `id`; escrita só admin. `compendium_pack_campaigns`: leitura pelo admin e pelo mestre da campanha (`is_campaign_dm`); escrita só admin.

As políticas `members can read monsters/spells/items` (`using (true)`) são trocadas por essas. Como todo conteúdo atual vai para pacotes `public`, nada muda para ninguém no dia da migração.

### 10.2. Caminhos que ignoram RLS

- `open_encounter` e `add_encounter_monsters` são SECURITY DEFINER e leem `compendium_monsters` direto. Um mestre da campanha B poderia criar um token com `monster_slug` de um monstro de pacote só da campanha A e obter PV e CA (só para ele, mas é conteúdo privado de outra mesa). Correção: gatilho `tokens_monster_pack_visible`, SECURITY DEFINER, `before insert or update of monster_slug on tokens`, que recusa (`raise exception 'monster not available in this campaign'`) quando o pacote do monstro não é `public` nem ligado à campanha do token. Um gatilho cobre todos os caminhos (montador, formulário de token, qualquer função futura) sem reescrever o corpo das duas funções.
- O gatilho de sentidos da visão lê `compendium_monsters.senses` depois desse gatilho: com o slug já aprovado, não há vazamento novo.
- Tempo real: as tabelas do compêndio não estão em `supabase_realtime` e não entram.
- `monster_slug` no token continua visível ao jogador (decisão D11 da visão): o slug de um monstro privado diz o nome dele. Aceito; o texto do monstro não chega.

### 10.3. Homebrew por campanha

O mestre da campanha (não admin) pode ter homebrew próprio? Opções:
- (a) Não agora: só o admin escreve; o admin cria um pacote `campaigns` ligado à campanha e importa o homebrew do mestre. Zero RLS nova.
- (b) Pacote de campanha: `compendium_packs.owner_campaign_id`; o mestre dessa campanha escreve só nesse pacote (políticas de `insert`, `update`, `delete` com `is_campaign_dm(owner_campaign_id)` via o `pack_id`), e o importador aceita mestres para esse pacote. Exige RLS de escrita por linha nas quatro tabelas e um `check` que impeça o mestre de mover entrada para outro pacote.

Recomendação: (a) agora (o dono é o admin e o mestre), com (b) desenhado aqui como fase posterior se outro amigo passar a mestrar (D5).

### 10.4. Livros do dono

- Entram só pelo painel, num pacote `personal-copy` com visibilidade `private` ou `campaigns`. `in_repo` falso. Nunca em `seed-data`, em teste, em fixture nem em `docs/`.
- Os buckets `maps` e `tokens` são públicos: arte e texto de livro não vão para lá. O bucket privado `compendium` (só admin) continua guardando os arquivos-fonte. Arte de livro para jogadores fica fora do escopo (precisaria de bucket privado com URL assinada por membro).
- O teste de repositório (`compendiumSeed.test.ts`) falha se algum arquivo de `seed-data` tiver pacote diferente de `srd-5-2-1` ou `homebrew`.

## 11. Tipos

- `app/src/lib/database.types.ts`: tabelas `compendium_packs`, `compendium_pack_campaigns`, `compendium_entries`, view `compendium_index`, e as colunas novas das três tabelas.
- `app/src/lib/compendium/kinds.ts`:

```ts
export const TYPED_KINDS = ['monster', 'spell', 'item'] as const;
export const ENTRY_CATEGORIES = [
  'class', 'subclass', 'background', 'species', 'feat', 'character-option', 'class-option', 'language',
  'condition', 'disease', 'action', 'object', 'trap', 'hazard', 'deity', 'cult', 'boon', 'gift',
  'deck', 'table', 'item-property', 'vehicle', 'bastion-facility', 'psionic',
] as const;
export type TypedKind = (typeof TYPED_KINDS)[number];
export type EntryCategory = (typeof ENTRY_CATEGORIES)[number];
export type CompendiumKind = TypedKind | EntryCategory;
export const KIND_LABEL: Record<CompendiumKind, string>;
export const KIND_GROUP: Record<CompendiumKind, 'character' | 'rules' | 'bestiary' | 'gear' | 'dm'>;
export function tableOf(kind: CompendiumKind): 'compendium_monsters' | 'compendium_spells' | 'compendium_items' | 'compendium_entries';
export function isCompendiumKind(v: unknown): v is CompendiumKind;
export const EDITIONS = ['2024', '2014'] as const;
export const PACK_VISIBILITIES = ['public', 'campaigns', 'private'] as const;
export const PACK_LICENSES = ['cc-by-4.0', 'own', 'personal-copy', 'other'] as const;
```

- Cada schema exporta o tipo inferido (`export type ClassData = z.infer<typeof classSchema>`). A linha da genérica é `CompendiumEntryRow` com `data: unknown`; `parseEntryData(category, data)` devolve o tipo da categoria ou `null` (dado corrompido não derruba a tela).
- `CompendiumEntityKind` de `compendium.ts` continua existindo (alias de `TypedKind`) até a fase F remover os usos.

## 12. Integração

| Parte do app | O que usa | Quando |
|---|---|---|
| Ficha (já existe) | magias e itens por slug, como hoje | sem mudança |
| Ficha, modo de jogo | texto de condição, ação, talento, opção de classe, idioma pelo slug (`fetchEntriesBySlugs(category, slugs)`) | fase F (painel) e 5.2 |
| Criador 5.5 | `class`, `subclass`, `species`, `background`, `feat`, `class-option`, `character-option`, `language`, `spell`, `item`, `deity`; escolhas pelo `choiceSchema` com `filter` por tipo e `subtype` | subprojeto 5.5, lendo este formato |
| Visão | `species.traits[].effects` `sense` para preencher `characters.senses` | 5.5 (`deriveSenses`) |
| Combate | `monster` (como hoje); `condition` para o texto; `action` na lista rápida | F (texto), G (rápida) |
| Mapa | `monster` (montador); `trap`, `hazard`, `object`, `vehicle` como token com ligação ao compêndio | G |
| Mestre | `table` e `deck` com rolagem no chat; `cult`, `deity`, `boon`, `gift`, `bastion-facility`, `psionic`, `hazard`, `disease` como referência | F (referência), G (rolagem) |
| Diário (5.6) | links `[[kind:slug|Nome]]` resolvidos pela mesma função do navegador | 5.6 |

Fase G (opcional): `tokens.entry_category text` e `tokens.entry_slug text` (com `check` de par completo, e `monster_slug` continua para monstros), e uma função `add_encounter_entities` (SECURITY DEFINER, mesmo padrão de `add_encounter_monsters`) que cria token e estatísticas de combate a partir de `vehicle` e `object` (PV, CA, tamanho), e só token escondido para `trap` e `hazard`. O gatilho de pacote (10.2) é estendido para `entry_slug`.

## 13. Conteúdo inicial

- Do SRD 5.2.1, em `app/supabase/seed-data/<categoria>.json`, no formato de importação, pacote `srd-5-2-1`: `class` (12), `subclass` (12), `background` (4), `species` (9), `feat` (cerca de 17), `class-option` (metamagia e invocações), `character-option` (métodos de atributos, criar antecedente), `language` (cerca de 20), `condition` (15), `disease` (4), `action` (12), `trap` (8), `hazard` (cerca de 15), `item-property` (propriedades e 8 maestrias), `vehicle` (7), `table` (tabelas citadas), e `items-magic.json` com os cerca de 240 itens mágicos (pacote SRD, tabela `compendium_items`).
- Transcrição: a partir do PDF oficial `SRD_CC_v5.2.1.pdf` (site da Wizards of the Coast), baixado num diretório fora do repositório e tratado como dado não confiável (`pdftotext -layout`, sem executar nada de dentro dele). Cada arquivo é validado pelo schema e as tabelas numéricas (progressão de 20 níveis, espaços de magia) são conferidas com o PDF por um revisor diferente de quem transcreveu. Sem sites de terceiros.
- Atribuição, texto exato exigido pelo SRD 5.2.1, no `attribution` do pacote, numa página `/credits` e no rodapé do navegador do compêndio: "This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode." O SRD pede para não incluir outra atribuição à Wizards além dessa.
- O `source` das linhas antigas (`SRD 5.2 (CC-BY-4.0)`) fica como texto de exibição; o pacote é o que vale.
- Só formato (exemplo homebrew escrito do zero, pacote `homebrew`, em `docs/compendium-templates/`): `cult`, `boon`, `bastion-facility`, `deck`, `deity`, `gift`, `psionic`, `object`.
- Carga: local, por um script de teste que lê os arquivos (pgTAP usa fixtures pequenas); produção, pelo admin no painel novo depois da fase C, um arquivo por vez (os 211 monstros e 239 magias que faltam em produção também).

## 14. Fases entregáveis

Cada fase é um PR que vai para produção sozinho.

| Fase | Entrega | Migração | Tamanho | Depende de | Riscos |
|---|---|---|---|---|---|
| A. Base de validação | Zod, `kinds.ts`, `schemas/base.ts`, schemas de `monster`, `spell`, `item`, `registry.ts`, `markdownLite.ts`, testes contra seed e modelos | nenhuma | M | nada | Seed com dado fora do padrão (o schema mostra; corrigir o seed é parte da fase) |
| B. Banco | Pacotes, `compendium_entries`, colunas comuns nas três tabelas, RLS por pacote, view, `unaccent_basic`, gatilho de pacote no token, tipos | 2 | M | A | Troca de política das três tabelas; gatilho em `tokens`. pgTAP e revisão do Opus |
| C. Importador com prévia | `importPlan.ts`, formulário novo, pacotes no admin, exportar | nenhuma | M | B | Prévia lenta com 5000 registros (medir) |
| D. Categorias de personagem | Schemas e modelos de `class`, `subclass`, `background`, `species`, `feat`, `character-option`, `class-option`, `language`; seed SRD dessas | nenhuma | G | C | Transcrição de 12 classes x 20 níveis; conferência humana |
| E. Categorias de mundo e mestre | Schemas e modelos das outras 16; seed SRD de condições, doenças, ações, armadilhas, perigos, propriedades, veículos, tabelas e itens mágicos | nenhuma | G | C | Volume de itens mágicos |
| F. Busca e navegador | `facets.ts`, `buildPrefixQuery`, navegador novo, detalhe com Markdown, painel no mapa, `/credits`, índice antigo trocado | 1 pequena (índices) | M | B (D e E para ter conteúdo) | `Board`/`MapTable` crescerem: painel em arquivo novo |
| G. Ligações em jogo (opcional) | `tokens.entry_*`, `add_encounter_entities`, botões de rolagem de armadilha, perigo, tabela e baralho | 1 | M | E, F | Função SECURITY DEFINER nova; revisão do Opus |
| H. Unificar as três tabelas (não recomendada) | Mover monstros, magias e itens para a genérica com views de compatibilidade | 1 grande | G | tudo | Reescrever combate, visão, ficha; nenhum ganho para a mesa |

D e E podem correr em paralelo depois de C. F pode começar depois de B com as categorias que já existirem.

## 15. Testes

- Vitest: schemas (válidos, inválidos, modelos, seed), `toRow`, `FACETS_OF`, `slugRules` (prefixo, sufixo de edição), `importPlan` (classificação `new`, `update`, `unchanged`, `conflict`, duplicata no arquivo, aviso por nome), `checkReferences`, `markdownLite` (incluindo HTML aparecendo como texto e `[[...]]`), `buildPrefixQuery`, `facetsToFilters`, `parseEntryData`.
- pgTAP (`app/supabase/tests/compendium_packs.test.sql`, `compendium_entries.test.sql`, `compendium_token_guard.test.sql`): leitura por pacote público, por campanha (membro lê, membro de outra campanha não lê, mestre de outra campanha não lê), privado (só admin); não admin não escreve em nenhuma das quatro tabelas nem em pacotes; `check` de slug, categoria, edição, prefixo; `unique (category, slug)`; linhas antigas no pacote certo depois da migração; `search` gerada e consultável; view respeita RLS; gatilho de token recusa monstro de pacote de outra campanha e aceita público; `add_encounter_monsters` continua funcionando com monstro público (os testes existentes de combate continuam passando); funções de gatilho sem `execute` para clientes.
- E2E (Playwright com dois navegadores, no padrão dos roteiros de verificação do combate e da névoa: sessões por cookie e consultas `psql` de conferência): admin importa um arquivo misto com erros e vê a prévia; confirma e vê as contagens; pacote `campaigns` ligado à campanha A: jogador de A vê a entrada no navegador e no painel do mapa, jogador de B não vê (interface e resposta de rede); mestre de B não consegue pôr no mapa um monstro do pacote de A; ficha e combate de antes continuam iguais.

## 16. Fora do escopo

- Criador de personagem, subida de nível e motor de efeitos (5.5).
- Recursos e cargas por personagem (5.2).
- Diário, handouts e tabelas por campanha (5.6).
- Homebrew por formulário e homebrew do mestre de campanha (5.7 e D5 b).
- Arte de compêndio e bucket privado com URL assinada.
- Rastreador de bastião, baralho com estado por campanha.
- Conteúdo do SRD 5.1 (D7).
- Tradução do SRD para pt-BR.
- Módulos de aventura (5.8).

## 17. Riscos

| Risco | Mitigação |
|---|---|
| Vazar conteúdo privado entre campanhas | Regra única por pacote, view com `security_invoker`, gatilho de token, pgTAP com usuários de duas campanhas, E2E com rede |
| Quebrar ficha ou combate ao mexer nas três tabelas | Só colunas aditivas com padrão; nenhum rename; testes de combate existentes rodam na fase B |
| Texto comercial entrar no repositório | `in_repo`, teste de seed por pacote, regra no `README.md` dos modelos, revisão de PR |
| Transcrição errada do SRD | Schemas com regras numéricas (bônus de proficiência, 20 níveis), conferência por um segundo revisor, aviso no navegador `Report a problem` fica para depois |
| Zod pesar no bundle | Importado só no admin e no criador; o navegador do jogador usa `parseEntryData` com `safeParse` só na entrada aberta |
| `jsonb` sem `check` aceitar lixo gravado fora do importador | Só admin grava; `parseEntryData` tolera e a tela mostra `This entry has invalid data.` |
| Atribuição CC-BY faltando | Pacote, `/credits` e rodapé na fase F; teste do texto exato |
| Formato de `effects[]` mudar no 5.5 | `schema_version` por categoria e `passthrough` em `effectSchema` |

## 18. Decisões que dependem do dono do projeto

**Resolvido em 2026-12-01: o dono aceitou todas as recomendações (D1 a D16).** A coluna Recomendação vale como decisão. A fase A pode começar.

| # | Decisão | Opções | Recomendação |
|---|---|---|---|
| D1 | Arquitetura | (a) uma tabela por categoria; (b) tudo genérico; (c) híbrido | (c) |
| D2 | Unificar as três tabelas atuais | (a) não; (b) sim, na fase H | (a) |
| D3 | Validação | (a) Zod 3 como dependência nova; (b) validador próprio | (a) |
| D4 | Direitos e privacidade | (a) por pacote (fonte), com campanhas ligadas; (b) colunas por entrada; (c) sem privacidade | (a): um livro tem um só conjunto de direitos |
| D5 | Homebrew do mestre da campanha | (a) só o admin escreve, em pacote ligado à campanha; (b) o mestre escreve no pacote da própria campanha | (a) agora, (b) quando outro amigo mestrar |
| D6 | Edições | (a) slug base para 2024 e sufixo `-2014`; (b) `edition` na chave única | (a): a ficha continua referenciando só o slug |
| D7 | SRD 5.1 (5e de 2014, também CC-BY-4.0) | (a) não trazer agora; (b) trazer como pacote 2014 | (a): a mesa joga 5.5e; o formato já aceita |
| D8 | Nome em pt-BR | (a) coluna `name_pt` opcional, interface em inglês; (b) traduzir nomes do SRD | (a) |
| D9 | Busca de texto | (a) `simple` sem acento com prefixo; (b) `english`; (c) manter `portuguese` | (a) |
| D10 | Markdown | (a) renderizador próprio mínimo; (b) biblioteca | (a): sem dependência e sem HTML |
| D11 | Livros do dono | (a) só pelo painel, pacote `personal-copy` privado ou por campanha, nunca no repositório, sem arte; (b) também arte em bucket privado | (a) |
| D12 | Veículo e objeto no tabuleiro | (a) pegada quadrada; (b) pegada retangular | (a): o token hoje é quadrado (`size_cells`) |
| D13 | Fase G | (a) fazer depois de E e F; (b) não fazer | (a) |
| D14 | Itens mágicos do SRD | (a) completar os cerca de 240 no seed; (b) só sob demanda | (a) |
| D15 | Edição padrão no navegador | (a) filtro com padrão 2024 lembrado no navegador; (b) coluna `rules_edition` na campanha | (a) agora; (b) no 5.5 |
| D16 | Quem carrega produção | (a) o admin pelo painel depois da fase C; (b) migração com dados | (a): sem dados em migração |

## 19. Produção

- Duas migrações na fase B (pacotes e entradas; gatilho de pacote no token), uma pequena na F (índices) e uma na G. Cada uma aplicada pelo coordenador com autorização do dono, só depois de passar na stack local, uma por vez. Todas aditivas.
- Depois da fase B: conferir que as 120 linhas de monstros, as magias e os 333 itens de produção estão no pacote SRD (`select pack_id, count(*) ... group by 1`), que um jogador lê o compêndio como antes e que o combate cria tokens.
- Depois da fase C: o admin importa os arquivos de seed que faltam (monstros, magias, novos), conferindo a prévia antes de cada um.
- Rodar o linter de segurança do Supabase depois de cada migração e conferir `search_path` nas funções novas.

## 20. Fica para quem constrói

- Rótulos exatos das facetas e ordem dos grupos no navegador.
- Visual do detalhe de cada categoria, desde que mostre pacote, edição e atribuição.
- Mensagens de erro de Zod além das listadas no plano.
