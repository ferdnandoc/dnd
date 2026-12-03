# Auditoria de spoilers no compêndio: o que um jogador vê hoje

Data: 2026-12-03. Estado: somente leitura. Nada aqui altera política, migração ou tela. O dono decide depois o que restringir.

Regra do dono: apenas o mestre consulta os livros de aventura e o compêndio de monstros, para não estragar surpresas. Os livros de aventura (Book) já seguem a regra (seção 1). O compêndio de monstros, não: um jogador lê o stat block de qualquer monstro de pacote `public` ou de pacote ligado à campanha dele (seção 2).

## 1. Book (aventura instalada): fechado para jogador

| Dado | Tabela | Policy (migração `20261221120000_adventures_install.sql`) | Jogador |
|---|---|---|---|
| Instalações | `adventure_installs` | `dm manages adventure installs`, `for all`, `is_campaign_dm(campaign_id)` | 0 linhas |
| Chaves, notas, pins, `gm_note` | `adventure_objects` | `dm manages adventure objects` | 0 linhas |
| Encontros preparados | `adventure_encounters` | `dm manages adventure encounters` | 0 linhas |
| Livro | `books` | `dm manages books` | 0 linhas |
| Seções e texto | `book_sections` | `dm manages book sections` | 0 linhas |
| Imagens do Book (área `gm/`) | bucket `adventure-assets` | select só do mestre; membro lê só `table/` de mapa ou token visível (`adventure_asset_readable`) | URL assinada recusada |

`anon` não tem grant nas cinco tabelas. Nenhuma tabela está no realtime.

Prova automatizada, já existente (`app/supabase/tests/adventure_install.test.sql`, 141 asserções, rodadas de novo hoje contra o banco local e todas passando): `p1 reads no installs`, `p1 reads no objects (gm notes)`, `p1 reads no prepared encounters`, `p1 reads no books`, `p1 reads no book sections`, `a member of another campaign reads nothing`, `the GM of another campaign reads no object`, `anon has no access to book_sections`. Prova de ponta a ponta feita hoje pela API REST com o token de um jogador (script do teste do navegador): `books`, `book_sections`, `adventure_objects`, `adventure_installs` e `adventure_encounters` devolvem `[]` com status 200, e assinar um objeto `gm/` do bucket privado dá erro. O mesmo pedido com o token do mestre devolve as 6 seções. Nenhuma policy foi alterada.

No app, a fase A3 só monta a aba Book para o mestre: a página do mapa não faz nenhuma consulta ao Book quando o usuário é jogador, e o modo "View as" do mestre desmonta a aba e o painel (teste de navegador: zero requisições às tabelas do Book e a `gm/` na página do jogador; com "View as" ligado a aba e o painel somem do DOM).

## 2. Compêndio: o que o jogador lê

### 2.1. Regra de leitura (RLS)

Todas as tabelas de conteúdo usam a mesma policy de leitura, `members read readable packs`: `pack_id in (select compendium_readable_pack_ids())`. A função (migração `20261224120000_compendium_dm_visibility.sql`, que exige convite do site) devolve:

| Visibilidade do pacote | Quem lê | Jogador lê? |
|---|---|---|
| `public` | todo usuário com convite | sim |
| `campaigns` | membro de QUALQUER papel de uma campanha ligada ao pacote (sem checar `role`) | sim, se for da campanha ligada |
| `dms` | quem é mestre de pelo menos uma campanha | não |
| `private` | administrador do site | não |

Escrita é só do administrador (`site admin manages ...`). A leitura do índice é a view `compendium_index` com `security_invoker`, então herda as mesmas regras e é só uma união das quatro tabelas.

Sonda feita hoje contra o banco local (campanha com um jogador; um pacote `campaigns` ligado a ela, um `dms` e um `private`, cada um com um monstro e uma armadilha):

| Leitura pela API REST | Jogador | Mestre |
|---|---|---|
| monstro do pacote `campaigns` ligado | lê | lê |
| monstro do pacote `dms` | 0 | lê |
| monstro do pacote `private` | 0 | 0 (só o administrador lê) |
| monstros dos pacotes `public` (SRD e `homebrew`) | lê todos (6) | lê |
| armadilha (`trap`) do pacote `campaigns` ligado | lê | lê |
| `compendium_index` | lê monstros, magias, itens, condições, armadilha | idem, mais o pacote `dms` |

Conclusão de RLS: hoje o spoiler não vem de bug, e sim da regra: pacote `public` e pacote `campaigns` são legíveis por jogador. A visibilidade `dms` já existe e fecha a porta para jogador sem tocar em nada, mas depende de o administrador escolher `dms` ao importar um livro. O pacote `homebrew` nasce `public`.

### 2.2. Rotas e componentes

| Rota ou componente | Quem chega | O que mostra | Origem dos dados |
|---|---|---|---|
| `/compendium` (`app/src/app/compendium/page.tsx`, `CompendiumExplorer`) | qualquer usuário com convite; o link está em `/characters` e em `/credits` | 27 categorias. A categoria inicial é `monster` (Bestiary). Lista, busca, filtros e a ficha completa (`MonsterDetail`: CA, PV, atributos, traços, ações, lendárias) | `compendium_monsters`, `_spells`, `_items`, `_entries` e a view, pela RLS acima |
| Aba Compendium no mapa (`CompendiumPanel`, em `MapTable`) | mestre e jogadores; a aba existe sempre (`hasSide = true`) | busca em todas as categorias, `EntryDetail`, "Send to chat". "Add to encounter" só com `isDm` | `searchIndex`, `fetchEntry`, mesma RLS |
| Links `[[kind:slug]]` no chat (`ChatPanel`, `chatLinks`) | todos | qualquer categoria, inclusive `monster`, abre a ficha no painel | mesma RLS |
| `/admin/compendium` | só administrador (redireciona os demais) | importação, pacotes, ligações a campanhas | policies de administrador |
| Ficha de personagem (`SpellPicker`, `ItemPicker`, `useCharacterInventory`, `printLoaders`, `compendiumLookup`) | dono do personagem | magias e itens | `compendium_spells`, `compendium_items` |
| Criador de personagem (`creatorData`, `characterPickLists`, `creator/refs`, `CharacterCreator`) | dono | classes, subclasses, espécies, antecedentes, talentos, opções, idiomas, magias, itens | `compendium_entries` (por categoria), `_spells`, `_items`, `compendium_packs` |
| Tracker e token no mapa (`InitiativeTracker`, `CombatantRow`, `TokenPanel`, `useEncounter`) | jogador vê só o que o token visível mostra | nome, PV em faixa, condições. Nenhuma consulta ao compêndio nem a `encounter_combatant_stats` | `useEncounter` só busca monstros com `isDm`; `encounter_combatant_stats` e `monsterOptions` são só do mestre |
| `EncounterBuilder`, `TokenCreateForm` | só mestre (a página só entrega `monsterOptions` se `isDm`) | busca de monstros | `compendium_monsters` |

### 2.3. Risco de spoiler por categoria

Escala: ALTO (entrega o segredo da cena), MÉDIO (pode entregar conforme o pacote), BAIXO (regra ou escolha de personagem).

| Categoria | Quem lê hoje | Risco | Observação |
|---|---|---|---|
| `monster` (stat block e descrição) | jogador, em pacote `public` ou ligado | ALTO | Nome, CA, PV, resistências, ações e lendárias de um chefe. O jogador abre pelo `/compendium`, pela aba do mapa ou por link no chat. Nenhum fluxo de jogador precisa de monstro |
| `trap`, `hazard`, `object` | jogador, mesmas regras | ALTO | Descrição e CD da armadilha da sala |
| `gift`, `boon`, `cult`, `deity`, `table`, `bastion-facility`, `psionic` (grupo "DM") | jogador | MÉDIO | Recompensas sobrenaturais e tabelas de tesouro; deidades e cultos entregam enredo em livro de aventura |
| `item` | jogador (a ficha e o criador precisam) | MÉDIO | Itens mágicos de pacote de aventura nomeiam o tesouro. Item do SRD não tem spoiler |
| `vehicle`, `deck` | jogador | MÉDIO | Baralhos e veículos de aventura |
| `spell` | jogador (a ficha e o criador precisam) | BAIXO | Lista de magias é regra, não segredo |
| `class`, `subclass`, `species`, `background`, `feat`, `character-option`, `class-option`, `language` | jogador (o criador depende) | BAIXO | Opções de personagem |
| `condition`, `disease`, `action`, `item-property` | jogador | BAIXO | Regras |
| Texto de `summary`, `name`, `name_pt` na busca | jogador | herda a categoria | A lista de resultados já mostra nome e resumo antes de abrir |
| `tokens.monster_slug` e `encounter_combatants.monster_slug` de token visível | jogador | BAIXO | Só de token que o jogador já vê (RLS de névoa e visibilidade). O slug identifica a criatura, mas o nome do token já é visível |
| Rótulo do token criado a partir do compêndio (`applyMonster` usa o nome do monstro) | jogador, se o token é visível | MÉDIO | Escolha do mestre: um chefe visível com o nome real já avisa o que é |

## 3. Correções propostas (nenhuma aplicada)

Ordem de custo e de impacto. As duas primeiras bastam para a regra do dono.

### 3.1. Operacional, sem código: pacotes de livro como `dms`

Importar todo pacote de livro de aventura, bestiário comercial e conteúdo `personal-copy` com visibilidade `dms` ("All game masters"), nunca `campaigns` nem `public`. O banco já impede `public` para `personal-copy`. Sobra o pacote `homebrew`, que nasce `public`: trocar para `dms` se tiver conteúdo de aventura. Não resolve o SRD (`public` por licença CC-BY), que continua legível por jogador.

### 3.2. RLS: monstro só para quem é mestre (1 migração pequena)

Os jogadores não usam monstro em lugar nenhum (seção 2.2). Trocar a policy de leitura de `compendium_monsters`:

```sql
drop policy "members read readable packs" on public.compendium_monsters;
create policy "game masters read readable packs" on public.compendium_monsters for select to authenticated
  using (
    pack_id in (select public.compendium_readable_pack_ids())
    and (public.is_site_admin()
         or exists (select 1 from public.campaign_members cm
                     where cm.user_id = auth.uid() and cm.role = 'dm'))
  );
```

Efeito: um usuário que não é mestre de nenhuma campanha lê 0 monstros, pela API e pela view `compendium_index` (que herda). Limite conhecido: quem é mestre de uma campanha e jogador em outra continua lendo monstros também na campanha em que joga (a policy não conhece a campanha da tela). Para fechar isso seria preciso passar a campanha em cada leitura, o que a RLS atual não faz. Aceitar como residual ou ver 3.4.

Mesma ideia, para as categorias de risco ALTO, na tabela `compendium_entries`:

```sql
-- jogador não lê armadilhas, perigos e objetos
using (pack_id in (select public.compendium_readable_pack_ids())
       and (category not in ('trap', 'hazard', 'object')
            or public.is_site_admin()
            or exists (select 1 from public.campaign_members cm where cm.user_id = auth.uid() and cm.role = 'dm')))
```

Estender a lista a `gift`, `boon`, `cult` se o dono quiser. Itens e magias ficam como estão (a ficha e o criador dependem).

Testes pgTAP a escrever junto: jogador lê 0 monstros e 0 `trap`; mestre lê; administrador lê; `compendium_index` do jogador sem `monster`; e os testes de combate (`open_encounter`, `add_encounter_monsters`) continuam passando, porque rodam como o mestre.

### 3.3. Interface (para jogador, sem tocar no banco)

1. `CompendiumExplorer` e `KindNav`: receber `isDm` (o `page.tsx` hoje só sabe `isAdmin`; calcular "é mestre de alguma campanha" com uma consulta a `campaign_members`). Para quem não é mestre, esconder `monster` e o grupo "DM" e iniciar em `class` (ou `spell`) em vez de `monster` (`useState<CompendiumKind>('monster')`).
2. `CompendiumPanel` (aba do mapa): já recebe `isDm`. Para jogador, passar `kinds` sem `monster`, `trap`, `hazard`, `object` ao `searchIndex` em vez de `null`, e tirar as categorias da lista de filtros.
3. `ChatPanel`/`chatLinks`: para jogador, link `[[monster:...]]` vira texto simples, não abre a ficha.
4. Mostrar ao jogador um aviso curto no lugar do bestiário ("O bestiário é só do mestre").

A interface sozinha não protege contra a API; serve para o jogador não esbarrar no que a RLS (3.2) vai recusar, e para a tela não mostrar categorias vazias.

### 3.4. Opção maior (não recomendada agora)

Ler monstro só dentro de uma campanha, por uma função `SECURITY INVOKER` ou `DEFINER` que recebe `campaign_id` e confere `is_campaign_dm`, em vez de acesso direto à tabela. Fecha o caso "mestre aqui, jogador ali", ao custo de reescrever `searchKind`, `fetchEntry`, `EncounterBuilder` e `useEncounter`. O compêndio fora de campanha (`/compendium`) ficaria sem bestiário para todos, exceto o administrador.

## 4. O que não foi mexido

- Nenhuma policy, migração ou tela do compêndio foi alterada. O criador de personagem e a ficha continuam lendo classes, espécies, antecedentes, magias e itens como antes.
- O Book (A3) é uma superfície nova e já nasceu fechada (seção 1).
- Dado novo a decidir pelo dono: se o SRD (`public`) deve manter o bestiário aberto a jogadores. Pela regra enunciada ("apenas o mestre consulta monstros"), a proposta 3.2 fecha também o SRD.
