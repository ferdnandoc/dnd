# Compêndio: categorias da ficha para jogadores

Data: 2026-12-03 (revisado após a decisão do dono e a revisão Opus). Migração: `20261229120000_compendium_player_categories.sql`. Parte da auditoria `2026-12-03-auditoria-spoilers-compendio.md`.

## Problema

Todas as entradas de `species`, `class`, `subclass`, `background`, `feat` e `spell` (143) estão em um pacote `dms` (cópia pessoal). Os pacotes públicos não têm essas categorias e a RLS só deixa mestres lerem pacotes `dms`. O jogador abre o criador de personagem e não vê raça, classe, antecedente.

## Opções

1. **Liberar para jogadores, em pacotes `dms`, só as categorias que vão para a ficha** (escolhida pelo dono). Sem filtro por livro, pacote ou fonte: a regra é por visibilidade e categoria.
2. Mover essas entradas para um pacote `public`. Rejeitada: o banco proíbe `public` para `personal-copy` (licença) e publicaria conteúdo comercial para todos.
3. Pacote `campaigns` ligado a cada campanha. Rejeitada: exige ligar cada campanha à mão e um jogador novo, sem campanha, continua sem criador.
4. Função `SECURITY DEFINER` por campanha. Rejeitada agora: reescreve a leitura inteira (seção 3.4 da auditoria).
5. Filtrar por livro/pacote/fonte dentro do `dms`. Rejeitada pelo dono.

## Regra implementada

Categorias liberadas ao jogador em pacote `dms` (12): `species`, `class`, `subclass`, `background`, `feat`, `class-option`, `character-option`, `language`, `condition`, `action`, `item-property` (em `compendium_entries`) e `spell` (em `compendium_spells`).

| Tabela | Quem lê |
|---|---|
| `compendium_entries`, as 11 categorias liberadas | pacote legível (como antes) OU pacote `dms` para qualquer membro de campanha com convite |
| `compendium_entries`, `trap`, `hazard`, `object` | só mestre ou administrador, em qualquer pacote (proposta 3.2 da auditoria) |
| `compendium_entries`, `disease`, `deity`, `gift`, `cult`, `boon`, `deck`, `vehicle`, `bastion-facility`, `table`, `psionic` e qualquer categoria futura | como antes: em `dms` só o mestre; em `public` e `campaigns` o jogador ainda lê (não apertei além da auditoria) |
| `compendium_spells` | pacote legível OU pacote `dms` para qualquer membro de campanha com convite |
| `compendium_monsters` | só mestre ou administrador, em qualquer pacote (proposta 3.2) |
| `compendium_items` | sem mudança: em `dms` só o mestre, em `public` e `campaigns` o jogador lê |
| `compendium_packs` | linha legível como antes OU linha `dms` para membro de campanha com convite |

"Mestre" é quem tem papel `dm` em pelo menos uma campanha (ou o administrador). "Membro" é qualquer papel, com convite do site. `compendium_index` é `security_invoker` e herda tudo. `anon` continua sem acesso e sem `execute` nas cinco funções novas (testado). Escritas continuam só do administrador (insert e update de monstro, item, magia, entrada, pacote e `compendium_pack_campaigns` negados a jogador e a mestre, testado).

Funções novas, todas `SECURITY INVOKER`: `compendium_player_category(text)` e `compendium_dm_only_category(text)` (listas puras, `immutable`, sem `SET search_path` de propósito para o planner embutir na policy), `compendium_is_game_master()`, `compendium_is_campaign_member()` e `compendium_player_pack_ids()` (as três com `search_path` fixo). Nenhuma `DEFINER` nova: `campaign_members` mostra a própria linha ao membro, e a policy de `compendium_packs` para `dms` depende só da linha, então não há recursão.

A lista de categorias existe no SQL e em `app/src/lib/compendium/kinds.ts` (`PLAYER_ENTRY_CATEGORIES`, `DM_ONLY_KINDS`). Um teste do vitest lê a migração e confere que as duas listas são iguais e que as funções puras não têm `SET`.

## Interface

- `/compendium`: a página calcula `isDm` (administrador ou papel `dm` em alguma campanha). O jogador só vê as 12 categorias liberadas (Classes, Subclasses, Antecedentes, Espécies, Talentos, Outras opções de criação, Outras opções e características, Idiomas, Condições, Ações, Propriedades de item, Magias) e abre em Classes. Os grupos vazios (Bestiary, DM) somem. O mestre não muda.
- Aba Compendium do mapa: a busca "todas as categorias" e o filtro do jogador usam as mesmas 12; link para um tipo escondido mostra "não encontrado".
- A UI do jogador também esconde `item`, `deity`, `gift` etc., mesmo onde a RLS ainda deixa ler (pacotes `public` e `campaigns`). É só lista de tela; a ficha lê itens e magias por `compendiumLookup`, que não passa por essas telas.
- Criador e lista da ficha: já liam `species`, `class`, `background` e magias e já aceitavam pacotes `dms` (`allowedPackIds`). Passam a funcionar para o jogador sem mudar a consulta; só centralizei as categorias em `CREATOR_PICK_CATEGORIES` (todas dentro das liberadas).
- Links `[[monster:...]]` no chat não foram trocados por texto (proposta 3.3.3): a RLS e o painel respondem "não encontrado".

## Perdas aceitas

- **Fichas de bestas (druida, Forma Selvagem, familiares)**: monstros ficam só do mestre em qualquer pacote. Um jogador não consulta o stat block de uma besta. Decisão padrão do dono; o mestre pode enviar a ficha por outro meio.
- **Itens iniciais do criador**: `compendium_items` continua só do mestre em pacote `dms`. Um jogador que usa o criador com os livros em `dms` não vê os itens e o equipamento inicial desses livros nas listas de itens (só os de pacote `public`, como o SRD, e de `campaigns`). Lacuna conhecida, a tratar à parte se o dono quiser liberar `item`.
- `disease` não é liberada (decisão do dono).

## Riscos

- **R1. A regra é por usuário, não por campanha.** Quem é mestre em A e jogador em B lê monstros e pacotes `dms` inteiros também em B (testado, documenta o resíduo). Conclusão: hoje só existe um mestre, o administrador; criar campanha exige administrador; não existe `UPDATE` em `campaign_members`, então não há caminho para um jogador virar `dm`. Não vale endurecer agora.
- **R2. Um pacote `dms` inteiro vira legível nas 12 categorias.** Sem filtro por livro, conteúdo de aventura guardado sob `class`, `feat`, `condition` etc. aparece para jogadores. O administrador mantém conteúdo de aventura em outras categorias ou em pacote `private`.
- **R3. A linha do pacote `dms` vira legível para membros**: `name`, `edition`, `license`, `attribution`, `notes`, `created_by` e o resto das colunas. É necessário porque o criador usa a linha para montar as listas por regra (SRD, 5e, 5.5e). Limitar colunas por view ou `grant` por coluna quebraria a tela do administrador, que lê a mesma tabela com o mesmo papel, e exigiria trocar as leituras do app. Documentado, não restringido. Regra para o administrador: nada sigiloso em `notes` ou `attribution` de pacote `dms`. O nome do pacote revela o livro (R4).
- **R4. Nome de pacote revela o livro.** Consequência de R3.
- **R5. Lacuna de "membro = qualquer convidado".** Quem tem convite e conhece o uuid de uma campanha pode se inserir como `player` (policy "invited users can join a campaign as player") e passa a ler as categorias liberadas dos pacotes `dms`. Risco baixo aceito: precisa de convite e do uuid, e nunca vira `dm` (testado). Os monstros continuam fechados para ele.
- **R6. Monstros e `trap/hazard/object` deixam de ser lidos por jogador em pacotes públicos e de campanha.** É a intenção da auditoria; os testes de `compendium_entries.test.sql` foram ajustados (monstro some para o jogador). Nenhuma rota de jogador lê monstro (a página do mapa só entrega monstros ao mestre; `open_encounter` e `add_encounter_monsters` rodam como mestre; o guard de token e os gatilhos de sentido são `DEFINER`).
- **R7. Convite revogado**: `has_site_invite()` é exigido nas funções novas, então um membro sem convite lê 0 linhas de entradas, magias, pacotes e monstros (testado).
- **R8. Desempenho**: as funções entram em `(select ...)` para virarem initPlan; as funções puras são inlináveis. Não rodei EXPLAIN.

## Reversão

Cabeçalho da migração: é uma nova migração (nunca editar a aplicada) que recria as quatro policies originais e apaga as cinco funções. Depois dela, `compendium_entries.test.sql` e `compendium_dm_visibility.test.sql` precisam voltar ao que eram (dependem desta mudança).

## Testes

pgTAP `compendium_player_categories.test.sql` (96 asserções): as 5 funções sem `execute` para `anon`; jogador lê cada uma das 11 categorias liberadas e a magia do pacote `dms`, a linha do pacote e a view; não lê monstro, item, `trap`, `hazard`, `object`, `deity`, `gift`, `cult`, `deck`, `vehicle`, `bastion-facility` nem `disease` do `dms` (lê exatamente 11 entradas); não lê `private`; não lê monstro nem `trap/hazard/object` de pacote público ou de campanha, mas lê o resto (18 entradas); jogador de campanha não ligada ao pacote `campaigns` não o lê; mestre em B e jogador em A lê monstros (R1); mutações negadas a jogador e a mestre em entradas, magias, monstros, itens, pacotes e ligações; mestre lê tudo; não-membro lê nada do `dms`; convidado que se insere como `player` passa a ler (R5) mas não vira `dm`; membro sem convite sem leitura de entradas, magias, pacotes e monstros; `anon` nada; administrador lê tudo e escreve. Vitest cobre `visibleKinds`, `isKindVisible`, `defaultKind`, a igualdade das listas com o SQL e a ausência de `SET` nas funções puras.
