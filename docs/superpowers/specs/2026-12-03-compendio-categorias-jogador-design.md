# Compêndio: categorias de criação de personagem para jogadores

Data: 2026-12-03. Migração: `20261228120000_compendium_player_categories.sql`. Parte da auditoria `2026-12-03-auditoria-spoilers-compendio.md`.

## Problema

Todas as entradas de `species`, `class`, `subclass`, `background`, `feat` e `spell` (143) estão em um pacote `dms` (cópia pessoal). Os pacotes públicos não têm essas categorias e a RLS só deixa mestres lerem pacotes `dms`. O jogador abre o criador de personagem e não vê raça, classe, antecedente.

## Opções

1. **Liberar só as categorias de criação para jogadores em pacotes `dms`** (escolhida pelo dono). Monstros, armadilhas, perigos, objetos e itens continuam só do mestre; `private` e `campaigns` não mudam.
2. Mover essas entradas para um pacote `public`. Rejeitada: o banco proíbe `public` para `personal-copy` (licença), e publicaria conteúdo comercial para todos.
3. Pacote `campaigns` ligado a cada campanha. Rejeitada: exige ligar cada campanha à mão e um jogador novo, sem campanha, continua sem criador.
4. Função `SECURITY DEFINER` por campanha. Rejeitada agora: reescreve a leitura inteira (como a seção 3.4 da auditoria).

## Regra implementada

| Tabela | Quem lê |
|---|---|
| `compendium_entries`, categorias `species`, `class`, `subclass`, `background`, `feat` | pacote legível (como antes) OU pacote `dms` para qualquer membro de campanha com convite |
| `compendium_entries`, categorias `trap`, `hazard`, `object` | só mestre ou administrador, em qualquer pacote (proposta 3.2 da auditoria) |
| `compendium_entries`, demais categorias | como antes (o `dms` continua só do mestre) |
| `compendium_spells` | pacote legível OU pacote `dms` para qualquer membro de campanha com convite |
| `compendium_monsters` | só mestre ou administrador, em qualquer pacote (proposta 3.2) |
| `compendium_items` | sem mudança (`dms` só do mestre) |
| `compendium_packs` | linha legível como antes OU linha `dms` para membro de campanha com convite |

"Mestre" é quem tem papel `dm` em pelo menos uma campanha (ou o administrador). "Membro" é qualquer papel, com convite do site. `compendium_index` é `security_invoker` e herda tudo. `anon` continua sem acesso. Escritas continuam só do administrador.

Funções novas, todas `SECURITY INVOKER` com `search_path` fixo: `compendium_player_category(text)` e `compendium_dm_only_category(text)` (listas puras), `compendium_is_game_master()`, `compendium_is_campaign_member()` e `compendium_player_pack_ids()`. Nenhuma `DEFINER` nova: `campaign_members` mostra a própria linha ao membro, e a policy de `compendium_packs` para `dms` depende só da linha, então não há recursão.

A lista de categorias existe no SQL e em `app/src/lib/compendium/kinds.ts` (`PLAYER_ENTRY_CATEGORIES`, `DM_ONLY_KINDS`). Um teste do vitest lê a migração e confere que as duas listas são iguais.

## Interface

- `/compendium`: a página calcula `isDm` (administrador ou papel `dm` em alguma campanha). O jogador não vê a categoria Bestiary, nem Monstros, Armadilhas, Perigos, Objetos; abre em Classes em vez de Monstros. O mestre não muda.
- Aba Compendium do mapa: o filtro de categoria e a busca "todas as categorias" do jogador excluem as quatro. Um link para um tipo escondido mostra "não encontrado".
- Criador e lista da ficha: já liam `species`, `class`, `background` e magias e já aceitavam pacotes `dms` (`allowedPackIds`). Passam a funcionar para o jogador sem mudar a consulta; só centralizei as categorias em `CREATOR_PICK_CATEGORIES`. Subclasse e talento ainda não são lidos pelo criador; a RLS já os libera.
- Não alterado (decisão registrada): `deity`, `cult`, `boon`, `gift`, `table`, `bastion-facility` e `psionic` continuam visíveis na UI e legíveis em pacotes públicos e de campanha, porque a auditoria só propõe fechar monstro, armadilha, perigo e objeto como RLS. O grupo "DM" da lista continua existindo para jogadores. Links `[[monster:...]]` no chat não foram trocados por texto (proposta 3.3.3 da auditoria): a RLS devolve "não encontrado".

## Riscos

- **R1. Residual por usuário, não por campanha.** Quem é mestre em A e jogador em B lê monstros e pacotes `dms` inteiros também em B. Igual ao limite já aceito na auditoria.
- **R2. Pacote `dms` inteiro vira legível para qualquer membro em 5 categorias + magias.** Uma cópia pessoal de livro de aventura com `class` ou `feat` de conteúdo de aventura (não de criação de personagem) apareceria para jogadores. O administrador deve manter conteúdo de aventura em outro pacote `dms`/`private` ou nas demais categorias.
- **R3. A linha do pacote `dms` vira legível para membros**: nome, edição, licença, atribuição, notas e `created_by`. Necessário porque o criador usa a linha para montar as listas por regra (SRD, 5e, 5.5e). Se `notes` tiver segredo, mover para outro lugar. Não restringi colunas para não quebrar a tela do administrador.
- **R4. Nome de pacote revela o livro.** Consequência de R3.
- **R5. Monstros e `trap/hazard/object` deixam de ser lidos por jogador em pacotes públicos e de campanha.** É a intenção da auditoria; os testes antigos de `compendium_entries.test.sql` foram ajustados (monstro some para o jogador). Rotas que o jogador usava para ler monstro: nenhuma (a página do mapa só entrega monstros ao mestre; `open_encounter` e `add_encounter_monsters` rodam como mestre).
- **R6. Convite revogado**: `has_site_invite()` é exigido nas funções novas, então o membro sem convite lê 0 linhas (testado).
- **R7. Desempenho**: as funções entram em `(select ...)` para virarem initPlan; a verificação por linha é só a comparação de `category`.

## Reversão

Cabeçalho da migração: recria as quatro policies originais e apaga as cinco funções.

## Testes

pgTAP `compendium_player_categories.test.sql` (49 asserções): jogador lê cada categoria liberada e a magia do pacote `dms`; não lê monstro, armadilha, perigo, objeto, item nem divindade do `dms`; não lê `private`; não lê monstro nem `trap/hazard/object` de pacote público ou de campanha, mas lê o resto; mutações negadas; mestre lê tudo; não-membro e membro sem convite não leem o `dms`; `anon` nada; administrador lê e escreve. Vitest cobre `visibleKinds`, `isKindVisible`, `defaultKind` e a igualdade das listas com o SQL.
