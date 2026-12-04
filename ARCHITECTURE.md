# Arquitetura - VTT D&D 5.5e

O repositório tem três partes: o aplicativo da mesa virtual (`app/`), o
parser Markdown para JSON (`parser/`) e o contrato de scraping (`scraper/`).
Este documento descreve como elas se encaixam hoje. O roteiro das próximas
fases está em
[`docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md`](docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md)
o plano do log da mesa (chat e dados) em
[`docs/superpowers/plans/2026-11-12-dice-and-chat.md`](docs/superpowers/plans/2026-11-12-dice-and-chat.md),
e a ficha inteligente na spec
[`docs/superpowers/specs/2026-11-13-smart-sheet-design.md`](docs/superpowers/specs/2026-11-13-smart-sheet-design.md)
e no plano da entrega 2A
[`docs/superpowers/plans/2026-11-13-smart-sheet-2a.md`](docs/superpowers/plans/2026-11-13-smart-sheet-2a.md).

## 1. Visão geral

O aplicativo é Next.js (App Router) mais Supabase. Não existe backend
próprio: o navegador fala direto com o Supabase (Auth, Postgres, Storage e
Realtime), e toda regra que não pode ser burlada vive no próprio banco.

```
┌────────────────────────────┐        ┌─────────────────────────────┐
│  Navegador (Next.js)       │  HTTPS │  Supabase                    │
│  páginas, tabuleiro, chat  │◄──────►│  Auth (Google)               │
│  funções puras em src/lib  │   WS   │  Postgres + RLS + funções    │
└────────────────────────────┘        │  Storage (maps, tokens,      │
                                      │           compendium)        │
                                      │  Realtime (postgres_changes) │
                                      └─────────────────────────────┘
```

Os pacotes `parser/` e `scraper/` são independentes do aplicativo e ainda
não estão ligados a ele (ver seção 6).

## 2. Princípios

Os quatro primeiros princípios da seção 4 do roteiro. Os três primeiros
valem para o código atual, e o quarto também (a ficha já aponta para o compêndio por `slug`):

1. **O banco é a autoridade.** Toda regra que não pode ser burlada (quem vê
   o quê, resultado de dado, tamanho de token) fica em RLS, trigger ou função
   do Postgres. A UI só reflete.
2. **Tempo real via Supabase Realtime.** Um canal por escopo
   (`board:{mapId}`, `campaign:{campaignId}`, `character:{id}`,
   `inventory:{characterId}`). `postgres_changes` para
   estado persistido; `broadcast` e `presence` ficam reservados para o que é
   efêmero (ping, cursor, quem está online), e ainda não são usados.
3. **Regras de D&D como funções puras.** Tudo que é cálculo mora em
   `app/src/lib/`, sem depender de React nem de Supabase, e deve ter
   teste unitário. `dice.ts`, `chat.ts` e as regras da ficha (`sheet.ts`,
   `sheetRolls.ts`, `sheetForm.ts`, `inventory.ts`, `spells.ts`, `creator/`) têm; `dnd.ts` é puro, mas ainda não tem
   testes unitários (só guarda as listas de atributos e perícias e o cálculo
   do modificador).
4. **Compêndio por referência, com cópia do que é estado.** A ficha aponta
   para o compêndio por `slug`: `character_spells.spell_slug` e
   `character_items.item_slug` (ver seção 3). Só se copia o que muda durante
   o jogo (HP atual de um monstro em combate, por exemplo).

## 3. Modelo de dados atual

As migrações em `app/supabase/migrations/` são a fonte da verdade. As
tabelas do schema `public`:

| Tabela | Conteúdo |
|---|---|
| `profiles` | Espelho de `auth.users`, criado por trigger no cadastro. `is_site_admin` marca o dono do site. |
| `campaigns`, `campaign_members` | Uma campanha tem um DM (`role = 'dm'`) e jogadores (`role = 'player'`). |
| `maps` | Mapas de uma campanha: grade, névoa de guerra, imagem no bucket `maps`. |
| `tokens` | Peças no mapa. Tamanho conforme as regras de D&D (trigger), camada oculta do DM (`visible_to_players`), imagem no bucket `tokens`. |
| `characters` | Ficha de personagem em formato D&D, visível só ao dono e ao DM. Guarda os valores digitados (atributos, nível, proficiências) e ajustes manuais de -20 a 20 (`proficiency_bonus_adjust`, `spell_save_dc_adjust`, `spell_attack_adjust`, `roll_adjustments`); o bônus de proficiência, a CD de magia e os modificadores são calculados no navegador. `armor_class_adjust` (-20 a 20) é somado à CA calculada dos itens equipados; a coluna `armor_class` foi removida pela migração `20261115140000_characters_drop_armor_class.sql`. Está na publicação `supabase_realtime`. |
| `character_spells` | Magias da ficha: `spell_slug` (compêndio), `prepared` e `roll_config` (dado de dano e salvaguarda confirmados pelo jogador). |
| `character_items` | Itens da ficha: `item_slug` ou `custom_name`, `quantity`, `equipped`, `attuned`, `proficient`, `bonus`. Existe uma linha por item adicionado (a quantidade é um campo); o botão Add do seletor pode criar outra linha para o mesmo item (limite conhecido de UX). |
| `character_spell_slots` | Espaços de magia por nível (`max`, `used`), uma linha por ficha e nível. |
| `compendium_sources` | Documentos Markdown enviados pelo admin, no bucket privado `compendium`. |
| `compendium_monsters`, `compendium_spells`, `compendium_items` | Compêndio estruturado (SRD 5.2), com upsert por `slug`. |
| `chat_messages` | Log da mesa: mensagens, rolagens, rolagens secretas e sussurros. |

O app usa essas tabelas tipadas próprias. **`db/schema.sql` é uma referência
histórica que nunca foi aplicada**: é o desenho original, com
`rules_entities` em JSONB e projeções tipadas, e não corresponde ao que o
aplicativo usa. Serve como material de consulta para a futura unificação
entre ficha e compêndio.

As três tabelas `character_*` têm uma trigger (`character_child_id_immutable`) que impede trocar o `character_id` de uma linha, e as mesmas regras de acesso da ficha (dono e DM). As funções `spend_spell_slot`, `restore_spell_slots` e `set_spell_slot_max` fazem o gasto, a recuperação e o ajuste do máximo de espaços de forma atômica (ver seção 5.1). `character_items` tem o índice `character_items_character_id_idx` em `character_id`.

Segurança: RLS ligada em todas as tabelas. Membros só veem dados da própria
campanha. As funções `is_campaign_member` e `is_campaign_dm` (security
definer) são usadas pelas políticas.

Acesso por convite (migração `20261215120000_invite_only_access.sql`): o site é
fechado. A tabela `site_invites` (email em minúsculas, só o admin lê e escreve)
é a lista de quem pode entrar. Um trigger BEFORE INSERT em `auth.users` recusa
cadastro de email sem convite (o Supabase devolve "Database error saving new
user" e o callback leva a `/login?error=not-invited`). `has_site_invite()` diz se
o usuário logado ainda tem convite; `is_campaign_member`, `is_campaign_dm`,
`compendium_readable_pack_ids` e a leitura de `profiles` exigem esse convite, então
remover o convite corta o acesso aos dados, e o `proxy.ts` encerra a sessão
(`/login?error=revoked`). Só o admin (`is_site_admin`) cria campanha; convidados
entram em campanhas como player. O trigger de cadastro só aceita
`provider = 'google'` (Email e Phone devem ficar desligados no dashboard, passo
manual do dono). O admin sempre passa em `has_site_invite()` e o convite dele não
pode ser removido (trigger). Usuários não editam `profiles` direto (ver Nomes de usuário) e leem só o próprio perfil, o do admin e o de quem divide campanha com eles
(`shares_campaign_with`). As políticas de dono em `characters`, `tokens` e filhas
também exigem convite, para um convite revogado não editar os próprios objetos.

Nomes de usuário (migração `20261216120000_usernames.sql`): `profiles.display_name`
é o nome de usuário mostrado em todo o site no lugar do email, único sem diferenciar
caixa nem espaços das pontas (índice único em `lower(btrim(display_name))`; acentos
NÃO são dobrados; alternativa futura: chave única `username_fold(display_name)`). Regras:
3 a 24 caracteres, só A-Z, a-z, números, espaço, hífen, underscore e as letras Latin-1
U+00C0 a U+00FF (sem × e ÷; sem homóglifos como cirílico), sem `@`, sem espaços nas pontas ou duplos, reservados
(`admin`, `dm`, `gm`, `system`, `moderator`, `mestre`, `narrador`, `everyone`, `all`),
comparados após `username_fold()` (minúsculas + acentos para ASCII, tabela explícita
idêntica em SQL e TS). `handle_new_user()` nunca usa o email: gera um nome provisório livre de colisão
(`full_name` saneado, com sufixo do id se já existir, ou `player-<id>`) com
`username_set = false`. A RPC `choose_username(p_name)` (SECURITY DEFINER, exige
convite) é o único caminho de escrita (o UPDATE direto de `display_name` foi
revogado) e devolve erros estáveis `invalid_username`, `username_reserved`,
`username_taken`. `is_username_available(p_name)` só devolve boolean (sem
email, só para convidados) para a validação ao vivo. `session_state()` devolve
`{invited, username_set}` numa chamada só, usada pelo `proxy.ts`, que manda quem
ainda não escolheu para `/welcome` (com `next` validado contra open redirect). A
troca depois da primeira entrada fica em `/profile`, que também mostra o email do
próprio usuário (só ele). `repair_usernames()` (só a migração chama) conserta perfis
antigos; a corrida de dois cadastros com o mesmo nome foi validada à mão. Ordem de
deploy: migrações primeiro, app depois; rollback ao contrário.

Emails na API (migração `20261216130000_hide_profile_emails.sql`): `authenticated`
só tem SELECT por coluna em `profiles` (`id, display_name, username_set,
is_site_admin, created_at`); o `email` não é legível nem pelo admin. O admin lista
emails por `admin_list_profiles()` (SECURITY DEFINER). Coluna nova em `profiles`
precisa de GRANT explícito e `select *` falha para clientes.

## 4. Tempo real

Não há servidor WebSocket próprio. São quatro canais do Supabase Realtime,
todos com `postgres_changes`, que respeita as mesmas políticas de RLS do
`select`: o cliente só recebe eventos de linhas que poderia ler. A exceção são os
eventos DELETE: carregam apenas a chave primária, não são filtrados pela RLS e
chegam a todos os inscritos na tabela.

- **`board:{mapId}`** (`Board.tsx`): `tokens` (filtrado por `map_id`) e
  `maps` (filtrado por `id`). Movimento, trava e exclusão de tokens e
  mudanças de névoa chegam a todos sem recarregar. As tabelas `maps` e
  `tokens` entram na publicação `supabase_realtime` pela migração
  `20260916161500_enable_realtime_maps_tokens.sql`.
  Regra de névoa (migração `20261201140000_tokens_fog_rls.sql`): a RLS de
  leitura de `tokens` esconde do jogador o token cuja célula (canto superior
  esquerdo) está sob a névoa. Revelar névoa não gera evento de token, e um
  token que entra na névoa deixa de ser legível, então o `UPDATE` não chega
  ao jogador. Por isso `useBoardSync`, para quem não é mestre, agenda
  `reloadTokens` (`select *` de `tokens` do mapa, por `created_at`, que
  substitui o estado; o token em arraste mantém a posição local) ao receber
  `UPDATE` de `maps` e ao receber o `broadcast` `tokens-changed`, com espera
  de 300 ms (uma recarga por rajada, `lib/coalesce.ts`). Quem move um token
  chama `notifyTokensChanged()`, que envia esse `broadcast` no mesmo canal
  depois de gravar com sucesso. O `broadcast` não carrega dados: só avisa que
  é hora de reler, e a RLS decide o que cada um vê.
  Desenho da névoa: o `Board` não desenha mais uma `div` por célula. A névoa
  é uma única camada `<svg>` (`components/vtt/VisionLayer.tsx`), abaixo dos
  tokens, em que cada camada de pintura é uma `<path>` montada por `runsPath`
  (`lib/visionRender.ts`): cada sequência de células escondidas consecutivas
  na mesma linha vira um retângulo. A névoa cobre a grade inteira
  (`gridDimsFor`); o jogador vê preto opaco e o mestre vê o mesmo desenho a
  0,55 de opacidade. A camada já tem os níveis da visão dinâmica (memória,
  cinza, penumbra, prévia de luz), usados nas próximas fases; o banco e a RLS
  não mudaram. Medida na F0 (Chromium, CPU 4x mais lenta, mapas 55x37 e
  60x60): montar os caminhos leva menos de 4 ms (mediana) e pan, zoom e
  arraste de token ficam em 60 quadros por segundo, então a decisão é SVG no
  DOM, sem canvas.
- **`campaign:{campaignId}:{sufixo aleatório}`** (`useCampaignChat`): o
  tópico leva um sufixo aleatório (`crypto.randomUUID()`) por instância do
  hook, porque o cliente Supabase do navegador é um singleton e
  `channel(topic)` devolve o canal existente de mesmo tópico; ao navegar
  entre a página da campanha e a do mapa, o canal antigo ainda está em
  `leaving` e o novo painel herdaria um canal que nunca assina. O filtro
  `postgres_changes` não depende do nome do tópico. INSERT em `chat_messages`
  filtrado por `campaign_id`, e DELETE (que só traz a chave primária e por
  isso não pode ser filtrado por campanha; o cliente ignora ids que não
  conhece). A tabela entra na publicação pela migração
  `20261112120000_chat_messages.sql`. Ao conectar pela primeira vez, o hook mescla por id as
  últimas mensagens; ao reconectar, substitui a lista pela página mais recente
  (um log limpo durante a queda some e não fica lacuna). O painel mostra "Connecting...", "Live"
  ou "Reconnecting...".
- **`inventory:{characterId}:{sufixo aleatório}`** (`useCharacterInventory`):
  `postgres_changes` em `character_spells`, `character_items` e
  `character_spell_slots`. INSERT e UPDATE são filtrados por `character_id`;
  os DELETE não podem ser filtrados por coluna, então chegam sem filtro e o
  hook os confere contra as linhas em memória. O tópico leva o mesmo sufixo
  aleatório dos outros canais. Ao reconectar, o hook busca as três
  listas de novo. As tabelas entram na publicação pela migração
  `20261115130000_character_spells_items_slots.sql`. Como nos outros canais,
  os eventos DELETE expõem só a chave primária das linhas apagadas a qualquer
  inscrito autenticado, sem passar pela RLS (limite conhecido do Supabase).
- **`character:{id}:{sufixo aleatório}`** (`useCharacter`): mesmo motivo do
  sufixo do canal da campanha. UPDATE em `characters` filtrado por `id` (a
  linha nova é mesclada sobre o estado local) e DELETE (sem filtro, pelo
  mesmo motivo do chat; o cliente só reage ao próprio id). Ao reconectar, o
  hook busca a linha de novo. A tabela entra na publicação pela migração
  `20261113120000_characters_smart_sheet.sql`. A ficha mostra "Connecting...",
  "Live" ou "Reconnecting...".

## 5. Log da mesa: fluxo de uma rolagem

O painel `ChatPanel` (em `app/src/components/chat/`) aparece na página da
campanha e na do tabuleiro. Aceita mensagem comum, `/r` e `/roll`, `/gr`
(rolagem secreta, só autor e DM veem), `/w` (sussurro) e botões de d4 a d100.

1. O jogador digita `/r 2d20kh1+5 # Ataque`.
2. `parseChatInput` (`src/lib/chat.ts`) identifica a rolagem pública e chama
   `parseDiceExpression` (`src/lib/dice.ts`), que valida a gramática e os
   limites e devolve a lista de termos e o rótulo. Se for inválida, o erro
   aparece abaixo do campo e nada é enviado.
3. `useCampaignChat.send` chama a função `roll_dice` por RPC. **Ela recebe
   só os termos** (campanha, termos, rótulo, visibilidade), nunca o texto da
   expressão.
4. No Postgres, `roll_dice` (security definer) confere que quem chama é
   membro, valida os limites de novo, sorteia cada dado com
   `gen_random_bytes` do `pgcrypto`, aplica manter maiores/menores, soma o
   total, **monta ela mesma a expressão canônica** (por exemplo `2d20kh1+5`)
   e insere a linha em `chat_messages` com `kind = 'roll'`. Devolve a linha.
5. O cliente mostra a rolagem assim que a chamada retorna. A cópia que chega
   depois pelo Realtime é descartada como duplicada, pelo id
   (`mergeMessages`). Os demais clientes que podem ler a linha a recebem pelo
   canal.

Regras de escrita em `chat_messages`:

- O cliente só insere `kind = 'message'`, com visibilidade `public` ou
  `whisper`, como o próprio usuário. Os únicos campos que ele pode informar
  são `campaign_id`, `author_user_id`, `kind`, `body`, `visibility` e
  `recipient_user_id`. Ele não define `id`, `created_at` nem `roll`, e não
  pode atualizar nem apagar linhas (não há política de UPDATE nem de DELETE;
  também não há nenhum GRANT de UPDATE, e o GRANT de INSERT se limita a
  essas seis colunas). Por isso não dá para forjar um
  20 natural pela API.
- Leitura: `public` para todo membro; `gm` para o autor e o DM; `whisper`
  para o autor e o destinatário. O DM não lê sussurros entre jogadores.
- O DM limpa o log inteiro pela função `clear_chat_log` (security definer,
  só o DM da campanha). Como a função ignora a RLS, ela também apaga os
  sussurros que o DM não consegue ler.

Testes: os unitários (Vitest) cobrem `dice.ts`, `chat.ts` e as regras da
ficha, inventário e magias. Os testes de banco (pgTAP) são quatro arquivos:
`app/supabase/tests/chat_messages.test.sql` (38 asserções) cobre
`roll_dice`, a RLS e os privilégios de coluna,
`app/supabase/tests/characters_smart_sheet.test.sql` (30 asserções) cobre as
colunas, as restrições e a RLS de `characters`,
`app/supabase/tests/characters_campaign_immutable.test.sql` (6) cobre o
`campaign_id` imutável e `app/supabase/tests/characters_inventory.test.sql`
(89) cobre as tabelas de magias, itens e espaços, `armor_class_adjust` e as
funções de espaços.

## 5.1. Ficha de personagem

A ficha (`app/src/components/character/`) tem dois modos. O **modo jogo** é o
padrão: valores roláveis (atributos, salvaguardas, perícias, iniciativa,
ataques, magias, teste de morte) são botões que chamam `roll_dice` e a
rolagem aparece no log da mesa. Um seletor Normal/Advantage/Disadvantage
volta para Normal depois de uma rolagem de d20 (Shift-clique rola com
vantagem e Alt-clique com desvantagem), a caixa `Secret` torna a rolagem
secreta e a chave `Show math` mostra a conta de cada valor. Os controles
rápidos (Damage, Heal, Temp HP e testes de morte) gravam só as colunas que
mudaram. O **modo edição** (botão `Edit`) é um formulário em seções que
grava só os campos que o usuário alterou, então não desfaz mudanças feitas
em paralelo no modo jogo.

As regras ficam em funções puras e testadas: `sheet.ts` (valores
calculados, PV, validações), `sheetRolls.ts` (termos de d20 e dano, rótulo,
vantagem por clique) e `sheetForm.ts` (diferença entre o formulário e a
linha base). Os hooks `useCharacter.ts` (estado, Realtime e gravação) e
`useSheetRoller.ts` (rolagens pelo RPC) ligam essas regras ao Supabase.

**Inventário, magias e CA.** A CA mostrada no modo jogo é calculada
(`computeArmorClass` em `app/src/lib/inventory.ts`): armadura e escudo
equipados, Destreza conforme o tipo de armadura, `bonus` da armadura e do
escudo e, no fim, `armor_class_adjust`. Só esses efeitos de item são
calculados (armadura, escudo e bônus); qualquer outro (anel de proteção, cajado,
estilo de luta, magia) entra em `armor_class_adjust`. Enquanto os itens
carregam ou a busca no compêndio falha, a CA aparece como "..." em vez de um
valor que ainda pode mudar. Também em `inventory.ts`: `weaponAttack` (ataque e dano
de arma a partir do item equipado), `canAttune` (no máximo `MAX_ATTUNED` itens
sintonizados), `planEquip` (equipar uma armadura ou escudo desequipa o
anterior) e `clampSlotMax`. As regras de magia ficam em
`app/src/lib/spells.ts`: `suggestSpellRolls` (sugere dano e salvaguarda a
partir do texto), `castDamageDice` (dano por nível do espaço),
`validateRollConfig` e `parseRollConfig`. Todas são funções puras com teste. O
hook `useCharacterInventory.ts` (com `inventoryActions.ts`) liga isso ao
Supabase. O botão `Cast` escolhe o nível do espaço, gasta o espaço e anuncia a
conjuração no log da mesa.

**Gasto atômico de espaços.** Gastar um espaço com "ler, somar, gravar" no
cliente perderia gastos quando duas abas agem juntas. Por isso o gasto é a
função `spend_spell_slot(p_character_id, p_level)`, um único `update` com
`used < max` que falha com `no spell slot available`, e a recuperação é
`restore_spell_slots(p_character_id)`. O máximo é ajustado por
`set_spell_slot_max(p_character_id, p_level, p_max)`, um único upsert que
limita `used` ao valor guardado no banco (nunca uma cópia velha do cliente) e
valida nível 1 a 9 e máximo 0 a 9. As três são `security invoker`, então a
RLS continua valendo, e só `authenticated` pode executá-las.

**Limpeza do compêndio.** O compêndio tinha 107 itens duplicados (cada
registro simples tinha um gêmeo `srd_*` com o mesmo nome), o que faria o
seletor de itens da ficha mostrar tudo em dobro. A migração
`20261115120000_compendium_items_dedupe.sql` apaga o registro simples quando o
`srd_*` existe, e `app/supabase/seed-data/items.json` foi limpo da mesma forma.

**Limites conhecidos.** Armadura e sintonização são conferidas só no cliente
(o banco não impede duas armaduras equipadas por dois clientes ao mesmo
tempo; a ficha avisa). Magias de projéteis e curas não têm sugestão de dano
automática. Não há tabela de espaços por classe: o jogador informa o máximo de
cada nível (`Edit slots`). Efeitos de CA de itens que não são armadura nem
escudo entram em `armor_class_adjust`.

**Limite conhecido
(seção 8.2 da spec):** o modificador da rolagem é calculado no navegador, então
um jogador mal-intencionado pode rolar com um bônus maior que o real, como
já pode digitar `/r 1d20+15`. O log sempre mostra a expressão inteira, e o
mestre vê o bônus usado. Validar o bônus no servidor está fora do escopo.

### 5.2. Sentidos para a visão (fase F1a)

Os sentidos de um personagem (`darkvision`, `blindsight`, `tremorsense`,
`truesight`, `devils_sight`, inteiros de 0 a 1000 pés) ficam em
`characters.senses`, o valor final digitado na ficha. Cada token tem a sua
cópia em `tokens.senses`, mantida por dois gatilhos SECURITY DEFINER:
`tokens_senses_from_source` (ao inserir ou trocar `character_id` ou
`monster_slug`, copia da ficha da mesma campanha ou do compêndio) e
`characters_sync_token_senses` (ao mudar a ficha, atualiza os tokens dela).
Copiar é necessário porque a RLS de `characters` só mostra a ficha ao dono e ao
mestre: o cliente de um aliado não leria a ficha, e o `useBoardSync` já escuta
`tokens`, então uma mudança na ficha chega a todos como um UPDATE de token. O
jogador nunca escreve `tokens.senses` (o gatilho `tokens_a_guard_owner_columns`
bloqueia); o mestre pode digitar sentidos num token sem fonte. `maps` ganhou
`ambient_light` (`bright`, `dim`, `dark`) e `vision_mode` (`manual`,
`dynamic`), com padrões que não mudam os mapas existentes. Nesta fase os dados
só são gravados e exibidos: o tabuleiro ainda não muda (visão dinâmica na F1b).
A névoa manual continua a única fonte da RLS de tokens.

### 5.3. Visão dinâmica no tabuleiro (fase F1b)

Sem migração. A regra mora em funções puras de `src/lib`, todas com Vitest:
`senses.ts` (formato dos sentidos), `vision.ts` (grade de luz com ambiente e
fontes, percepção por observador, alvos vistos, `tint` e Tremorsense),
`visionInputs.ts` (linhas de `tokens` e `maps` para a regra, emulação da RLS
em `tokensVisibleAsPlayer`, como cada token é desenhado, contador e opções do
"View as") e `visionPaint.ts` (as máscaras da `VisionLayer` por papel: manual,
jogador, mestre e prévia). `MapTable` calcula tudo num `useMemo` quando
`maps.vision_mode = 'dynamic'` e passa as máscaras e o modo de cada token ao
`Board`; em `manual` o resultado é o de antes (`paintManual`).

- **Jogador:** névoa manual primeiro (célula não revelada é preta), depois o que
  o personagem percebe: memória (80% escuro) onde não percebe, cinza, penumbra.
  Só os tokens vistos aparecem, mais os próprios e os aliados (tracejados, sem
  escurecer). Tremorsense desenha só um anel.
- **Mestre:** vê tudo, sem camada opaca. "View as" mostra o mapa como um
  jogador o vê (mesma função, com a RLS emulada, então token escondido nunca
  entra e o PV exato some). "Preview vision" mostra o que um token qualquer
  percebe. "Show lighting" desenha os níveis de luz. O contador mostra quantos
  tokens têm dono e quantos tokens de jogador estão sem ficha.
- **Limite de segurança (D1):** a visão dinâmica é só visual e calculada no
  navegador. O que está em célula revelada pela névoa chega ao navegador do
  jogador: o tabuleiro esconde, o console não. Segredo forte para um monstro é
  `visible_to_players = false` até a hora de aparecer. Nada da visão dinâmica
  entra em política, função de RLS ou filtro do banco.
- **Decisão do dono (2026-12-04):** um jogador tecnicamente hábil consegue ler
  tokens no escuro dentro de células reveladas, porque a visão dinâmica é só do
  cliente (D1). Aceito. O mestre usa a camada oculta (`visible_to_players =
  false`) para o que for surpresa.
- **Paredes livres do grid (2026-12-04):** `map_walls` já aceita coordenadas
  fracionárias (0 a 1000, em células). A ferramenta de paredes grava o ponto
  exatamente onde o mestre clicou (2 casas decimais, preso a 0..1000), para
  seguir o desenho do mapa com ângulos livres e curvas aproximadas por
  segmentos. Segurar Shift, ou o botão "Snap to grid" (`aria-pressed`), liga o
  encaixe em cantos e meios das células. Sempre há um ímã de 10 px nas pontas de
  outras paredes, para fechar cantos sem frestas. Segmento de comprimento menor
  que 0,01 é descartado. Lógica pura em `lib/wallPlacement.ts`; a interseção
  (`lib/walls.ts`), o bloqueio de movimento (`lib/moveWalls.ts`) e a visão não
  assumem grade. Sem migração e sem mudança de RLS.

### 5.3b. Luzes, marcas do token e cegueira (fase F2)

Migração `20261225120000_vision_lights.sql` (rollback no cabeçalho; **pede
autorização do dono e revisão do Opus antes de ir à produção**: cria RLS,
gatilho e substitui a função de proteção do token). O que ela faz:

- **Colunas em `tokens`:** `light_bright_ft`, `light_dim_ft` (0 a 1000; a
  penumbra é adicional além da plena, como no SRD), `invisible`, `ethereal`,
  `flying`. Aditivas, padrão sem luz e sem marcas.
- **Tabela `map_lights`:** `col`/`row` (0 a 999), `kind` (`light` ou
  `darkness`), `bright_ft` (em `darkness`, o raio), `dim_ft` (em `darkness`,
  sempre 0), sem rótulo, no máximo 200 por mapa (o gatilho toma um
  `pg_advisory_xact_lock` por mapa antes de contar, então inserções
  concorrentes não passam do teto). `campaign_id` vem do mapa por gatilho
  **SECURITY INVOKER** (nenhuma função DEFINER nova) e, junto de `map_id`, não
  muda depois. Está em `supabase_realtime`.
- **Tabela `map_light_notes`:** o rótulo (até 60) que o mestre digita, em
  tabela à parte, só do mestre (`FOR ALL` com `is_campaign_dm`, sem acesso para
  `anon`), porque `map_lights` chega ao jogador e o texto não pode ir junto. FK
  composta `(light_id, campaign_id)` garante a mesma campanha da luz, com
  `on delete cascade`; fora do realtime.
- **RLS.** Escrita: só o mestre da campanha (`is_campaign_dm`). Leitura: o
  mestre lê todas; o membro lê só a luz que **alcança uma célula já revelada**
  (névoa desligada: todas; névoa ligada: alguma célula revelada dentro de uma
  caixa de `ceil(alcance / 5)` quadrados em torno da luz, com alcance
  `plena + penumbra` ft, ou `plena` ft na escuridão mágica). **O cliente
  desenha o alcance como círculo (euclidiano); a caixa contém o círculo, então
  o banco nunca entrega menos luz do que o cliente desenha, só um pouco mais
  (os cantos), o lado conservador.** Isso reutiliza a névoa manual como única fonte da
  RLS, como em `token_cell_revealed`, e evita que uma tocha numa sala lacrada
  entregue a posição da sala. A subconsulta em `maps` usa a política do próprio
  chamador, então mapa escondido não mostra luz ao jogador. O cliente do jogador
  recarrega as luzes quando a névoa muda (já recarrega os tokens). Desvio do
  plano, que deixava todo membro ler todas as luzes.
- **Proteção do token revista** (`tokens_guard_owner_columns`, mesma função,
  mesmo gatilho): o dono de um token destravado pode gravar também
  `light_bright_ft`, `light_dim_ft` e `flying` (D6 b); `invisible`, `ethereal`,
  `senses`, `label`, visibilidade e `character_id` continuam do mestre. Uma luz
  gravada por quem não é mestre passa de no máximo 120 ft (`light too large`,
  só quando o valor muda). Alterar `visible_to_players`/`locked` junto com
  `light_*` falha a instrução inteira.
- **Alcance em círculo (euclidiano).** Em `vision.ts`, a distância é euclidiana
  em ft, medida dos centros das células de borda da pegada (no eixo, 60 ft
  ainda são 12 quadrados). Vale para luz, Darkvision, Devil's Sight, Truesight,
  Blindsight e Tremorsense; a mesma tabela de ft por quadrado, o melhor sentido
  por célula, sem somar. A pintura amostra a grade em `sub` = 4 por quadrado
  (`computePerceptionFine`) e as camadas de visão têm borda suave (blur
  gaussiano); a névoa do mestre continua nítida. Só a pintura é fina:
  visibilidade de token, tom e tremor continuam na grade do mapa. Segue D1:
  tudo visual e só no cliente.
- **Cliente.** `useMapLights` (carga, rótulos do mestre, mescla por id, `add`,
  `move`, `remove`; o mestre chama `notifyTokensChanged` depois de cada
  mudança para os jogadores recarregarem) e o
  evento `onLightEvent` do `useBoardSync`. `lightSourcesFrom` junta as luzes do
  mapa e as dos tokens (pegada do portador); para jogador e "View as", token
  escondido (`visible_to_players = false`) de outro dono não ilumina (N10, a luz
  de monstro escondido nunca entrega a sala). "View as" emula a leitura das
  luzes (`lightsVisibleAsPlayer`). A cegueira vem da condição `blinded` do
  combatente no encontro ativo. `invisible`, `ethereal` e `flying` alimentam
  `targetsFrom` e `observerOf`.
- **Interface.** Grupo `Vision` da barra: `Lights` (mestre, só em `Dynamic`).
  Num mapa `Manual` o grupo aparece com `Lights` apagado e a frase que manda
  ligar `Dynamic` nas configurações do mapa (clicar abre `Map settings`).
  `LightsPanel` na coluna lateral: presets `Candle` 5/5, `Torch` 20/20,
  `Lantern` 30/30, `Light spell` 20/20, `Daylight` 60/60, `Darkness` raio 15 e
  `Custom`; `Place light` (um clique numa célula, inclusive sob um token),
  `Move`, `Remove`. Ícone de cada luz só na visão do próprio mestre (nunca no
  "View as" nem na prévia). No token: `Light` (`Off` e presets), `Flying`
  (mestre e dono) e `Invisible`/`Ethereal` (só mestre, bloco ember).
- **Sol e luz do dia.** Luz do sol sobre o mapa inteiro é a luz ambiente
  `Bright` do mapa (`maps.ambient_light`), sem fonte. O preset `Daylight` é a
  magia (60/60) e a luz local de uma fonte; não há "luz global".
- **Limite (D10).** `invisible` e `ethereal` viajam na linha do token que a RLS
  já entrega; para segredo forte, mantenha a criatura escondida. O painel do
  token avisa: "Players' browsers still receive this token. Hide it from
  players to keep it secret." quando `Invisible` está ligado num token visível.
- **Rollback idempotente** no cabeçalho da migração (`drop table` da
  publicação só se existir).

### 5.3c. Movimento com aprovação do mestre

Migração `20261228150000_token_move_requests.sql` (design em `docs/superpowers/specs/2026-12-03-movimento-aprovado-design.md`; **muda uma regra de permissão**, aplicar à mão depois da revisão). `maps.require_move_approval` (padrão `true`, por mapa) liga a regra. Ligada, o gatilho `tokens_z_require_move_approval` recusa a mudança de posição do token feita pelo jogador (a política `owner can move their unlocked token` e a edição de luz e voo do dono ficam como estão): o jogador pede o movimento em `token_move_requests` (um pedido pendente por token, vence em 30 minutos) e o mestre aprova com `approve_token_move` (transação única, compare-and-swap na célula de origem) ou recusa com `decline_token_move`. As três funções são `SECURITY INVOKER`; a segurança está nas políticas e nas colunas concedidas. Só o mestre e o solicitante leem um pedido (Realtime filtrado pela RLS; o `DELETE` leva só o `id`). O banco recusa destino sob névoa não revelada (`token_cell_revealed`); a visão dinâmica e os limites da grade são só do cliente (D1). Cliente: `lib/moveRequests.ts` (regras puras), `useMoveRequests.ts`, `components/vtt/useMoveApproval.tsx`, `MoveApprovalBar`, `MoveGhosts`; o `Board` só ganhou a prop `moveApproval`.

### 5.4. Instalador de aventuras e armazenamento privado (fase A2)

Tudo vem em uma migração aditiva, `20261221120000_adventures_install.sql`, com
o rollback no cabeçalho. Ela só deve ir à produção **à mão, como arquivo único,
depois da revisão do Opus**; nada é aplicado automaticamente.

- **Bucket privado `adventure-assets`** (png, jpeg, webp, 20 MB). Caminho
  `{campanha}/{slug}/{area}/{sha256}.{ext}`, `area` = `table` (mapas e tokens) ou
  `gm` (handouts e imagens do Book). Só o mestre da campanha escreve. Um membro
  lê pela URL assinada (1 hora, renovada a cada 50 minutos com `router.refresh`),
  e só quando a função `adventure_asset_readable` (a única SECURITY DEFINER nova,
  espelho de `token_cell_revealed`) diz que o mapa está visível e, para arte de
  token, que o token está visível e numa célula revelada. Os assets de `gm` são
  legíveis só pelo mestre.
- **`maps.visible_to_players`** (padrão `true`). Um mapa oculto some da RLS para
  jogadores, junto com os tokens dele (`token_cell_revealed` foi recriada com
  `m.visible_to_players and ...`) e as imagens. Cenas instaladas nascem ocultas,
  exceto a inicial. `maps.image_bucket` e `tokens.image_bucket` distinguem
  `maps` (público, legado) de `adventure-assets`; um CHECK impede caminho de
  outra campanha.
- **Tabelas só do mestre** (uma política "for all" cada, anon revogado):
  `adventure_installs`, `adventure_objects` (anotações, pins, iluminação e
  `gm_note` ficam em `gm_data`), `adventure_encounters`, `books` e
  `book_sections` (com `tsvector` para busca). Um gatilho garante que as filhas
  pertençam à mesma campanha.
- **`install_adventure(campanha, aventura, book, assets)`** é SECURITY INVOKER
  (D11): roda com a RLS do chamador e exige `is_campaign_dm`. O banco repete a
  validação (`adventure_validate`: formato, campos desconhecidos, limites,
  unicidade, referências, caminho de storage, fórmula da grade); ele **não**
  confere links Markdown, isso é do validador do navegador (A1).
- **Idempotência.** Cada objeto criado é registrado em `adventure_objects` por
  `(install_id, tipo, key)`; tokens usam `cena/token#n`. Reinstalar o mesmo slug
  só cria as chaves novas e **nunca apaga, move, reoculta ou refaz névoa**.
  Cena apagada pelo mestre não volta (aviso `scene_deleted_by_dm`). O Book só é
  trocado inteiro quando a versão muda. Um `pg_advisory_xact_lock` serializa
  instalações concorrentes. Token cujo monstro não está no pacote vinculado à
  campanha é criado sem o slug, com aviso.
- **Versão e Book.** A versão é comparada como semver em inteiros (1.10.0 é maior
  que 1.9.0). Um pacote mais antigo que o instalado ainda adiciona chaves novas,
  mas não troca o Book nem os metadados e devolve o aviso `version_downgrade`. Um
  slug de Book que já pertence a outra instalação da campanha é recusado
  (`book.slug: belongs to another installed adventure`).
- **Limites e acesso.** `adventure_validate` só roda para o mestre (42501 para os
  demais), recusa `adventure.json` acima de 2 MB e `book.json` acima de 8 MB antes
  de qualquer laço, e limita a soma das áreas dos retângulos de névoa a `cols *
  rows` por cena. Os helpers `adventure_chk_*` só executam dentro dessa função
  (configuração local `adventure.validating`), então não viram endpoint de CPU
  para jogadores. `campaign_id` de `adventure_installs` e `books` é imutável
  (gatilho), e os CHECKs de caminho exigem
  `{campanha}/{slug}/table/{sha256}.{ext}` com índices parciais por `image_path`.
- **Esconder um mapa não é retroativo.** Quem já abriu o mapa o mantém na tela; o
  cliente do jogador consulta o mapa de novo ao voltar o foco da aba e, se a RLS
  não o devolve mais, troca o tabuleiro por uma mensagem amigável.
- **Apagar `adventure_installs` apaga a memória de idempotência**: a próxima
  instalação do slug recria tudo. Não faça isso para "zerar" uma aventura.
- **Fluxo no navegador** (`/campaigns/{id}/adventures/install`, só mestre): lê o
  `.dndmod` com o validador A1, mostra a prévia (cenas, monstros achados ou
  ausentes, links do Book, diff da reinstalação), calcula o SHA-256, envia as
  imagens e chama o RPC. O monstro nunca tem PV no arquivo.
- **Relatório de faltantes no compêndio.** Na prévia, o navegador consulta o compêndio com a sessão
  do mestre (a RLS define o que existe para ele) para todo slug que o pacote cita: `monster_slug` e
  `[[tipo:slug]]` em qualquer texto. O resultado é agrupado por categoria, com o local de uso e botão
  de copiar. É só aviso: `install_adventure` nunca recusa por monstro, magia ou item ausente (só avisa
  `monster_missing` e `monster_pack_not_in_campaign`). Sem migração.
- **Risco R3**: "Montar combate" num mapa instalado adiciona todos os monstros,
  inclusive os ocultos; o rastreador mostra um aviso em âmbar.

- **Aba Book (fase A3).** Só leitura e só do mestre, sem migração. A página do mapa consulta
  `books` e `adventure_objects` apenas quando o usuário é mestre e entrega o resultado ao
  `MapTable`; para jogador não há consulta nem aba (as cinco tabelas já são `dm manages ...` na
  RLS). "View as player" desmonta a aba. O painel lê `book_sections` por seção, busca no `tsvector`
  gerado, assina imagens do bucket privado e publica texto de leitura em voz alta no chat pela
  ponte do compêndio (limite de 2000 caracteres do chat). Compartilhar com jogadores e
  encontros preparados continuam na A4.
- **Aba Sheet (mapa).** Sem migração e sem mudança de RLS. A coluna lateral do mapa ganha a aba
  `Sheet` (entre Table e Compendium) para o jogador: a página do mapa lê só `id, name, owner_user_id`
  dos personagens que a RLS deixa ver (jogador: os próprios; mestre: todos) e a aba lê a ficha completa
  com a sessão do usuário. `CompactSheet` reaproveita `useCharacter` (Realtime e gravação) e `PlayView`
  (com `compact`, uma coluna), então rolagens, PV, espaços, itens e magias são os da página da ficha; a
  edição completa abre a página da ficha em outra aba. Mais de um personagem: seletor (a escolha fica no
  `localStorage`). Sem personagem: convite para criar ou importar da biblioteca. O mestre só vê a aba se
  tiver ficha própria ou ao usar "View as" (mostra as fichas do jogador emulado). Atalho `Alt+S`. A coluna
  lateral alarga (22rem em lg, 28rem em xl) enquanto a aba está aberta. Regras puras em
  `app/src/lib/sheetTab.ts` (com Vitest).

### 5.5. Biblioteca de aventuras

O administrador do site envia um pacote (`.dndmod` ou `.zip`) **uma vez**; ele
fica guardado e, em qualquer campanha, o mestre escolhe da lista e instala sem
reenviar arquivo, inclusive em campanha já em andamento (a instalação continua
aditiva e idempotente, seção 5.4). Migração aditiva própria,
`20261222120000_adventure_library.sql`, com rollback no cabeçalho; só vai à
produção à mão, como arquivo único, depois da revisão do Opus. Ela **não toca**
em `install_adventure`, em `adventure_validate`, nas tabelas `adventure_*` nem
no bucket `adventure-assets`.

- **Tabela `adventure_library`** (uma linha por `slug`; versão nova substitui a
  linha e o arquivo): título, versão, edição, fonte, licença, atribuição,
  resumo, níveis, contagem de cenas, de monstros distintos e de seções do Book,
  `outline` (só títulos: nomes de cenas, slugs de monstros, títulos de seções;
  nunca imagem nem texto do Book), `package_path`, `package_sha256`,
  `package_bytes`. CHECKs fecham o formato (slug com prefixo, semver, níveis) e
  `package_path = slug/sha256.dndmod`.
- **Bucket próprio `adventure-library`** (privado, 300 MB, só `application/zip`)
  em vez de uma pasta de `adventure-assets`: todas as políticas daquele bucket
  derivam a campanha do primeiro segmento do caminho e a função DEFINER
  `adventure_asset_readable` conhece só `maps`/`tokens`; uma pasta de biblioteca
  exigiria um caso especial dentro de políticas já revisadas. Bucket separado
  também tem limite de tamanho e lista de MIME próprios e não vaza para o bucket
  da campanha. O limite de upload global do projeto Supabase (50 MB no plano
  gratuito) precisa ser maior ou igual ao pacote.
- **Quem lê e quem escreve.** Só `is_site_admin()` insere, altera e apaga linha e
  objeto. Lê quem é admin ou **mestre de alguma campanha** (função
  `adventure_library_reader()`, SECURITY **INVOKER**: o `exists` sobre
  `campaign_members` roda com a RLS de quem chama). Jogador que não é mestre em
  lugar nenhum, quem não tem campanha e `anon` leem zero linhas e nenhum objeto.
  O objeto só é legível para mestre se **uma linha da biblioteca aponta para ele**
  (um upload sem linha ainda é só do admin). Nunca é público. O gate de convite é
  explícito: `is_site_admin() or (has_site_invite() and mestre de alguma
  campanha)`. Consequência a aceitar: **qualquer mestre baixa todos os pacotes da
  biblioteca**, inclusive um `personal-copy` (não há restrição por licença). Hoje
  só o admin cria campanha (migração `20261215120000`), então os mestres são o
  admin e os mestres de campanhas antigas; se a criação de campanha for reaberta,
  o público se amplia para todo convidado que criar uma. A tela de envio avisa o
  admin antes. Opção futura, **não implementada**: coluna
  `adventure_library.shared_with_gms` (ou tabela de vínculo por campanha, como
  `compendium_pack_campaigns`) checada por `adventure_library_reader()` e pela
  policy de storage. Nenhuma função SECURITY DEFINER nova. Um trigger BEFORE UPDATE
  carimba `updated_at` e `uploaded_by`; INSERT e UPDATE exigem
  `uploaded_by = auth.uid()`.
- **Instalar não usa função nova.** `install_adventure` já serve como está: recebe
  `adventure`, `book` e `assets` em JSON e imagens já enviadas ao bucket
  `adventure-assets` **da campanha**, com `is_campaign_dm` e validação própria. O
  fluxo é: o navegador do mestre baixa o pacote da biblioteca (com a sessão dele,
  `storage.download`, sem expor URL), confere o SHA-256 e o slug/versão contra a
  linha, valida com o validador A1 e segue exatamente o caminho de upload mais RPC
  do instalador por arquivo. Assim a RLS e a função já revisadas não mudam e nada
  fora da campanha é gravado. Custo: o pacote passa pelo navegador do mestre uma
  vez por campanha (reenviar uma imagem de mesmo hash é pulado).
- **Telas.** `/admin/adventures` (só admin, estilo de `/admin/invites`): enviar
  com validação e prévia no navegador, listar, detalhes (cenas, monstros, Book) e
  remover com confirmação inline (apagar não mexe em campanha que já instalou).
  `/campaigns/{id}/adventures/install`: lista da biblioteca primeiro, com botão
  Install (mesma prévia do arquivo) e estado por campanha (não instalada,
  instalada na versão X, versão nova disponível, instalada mais nova que a
  biblioteca, comparando semver em inteiros); "Upload a file" fica como
  alternativa.
- **Lógica pura** em `app/src/lib/adventures/library.ts` (linha da biblioteca,
  outline, estado por campanha, plano de substituição, checagem do arquivo
  baixado), testada com Vitest. RLS testada em
  `app/supabase/tests/adventure_library.test.sql` (admin, mestre, outro mestre,
  jogador, quem não tem campanha, anon).

### 5.6. Ataque mirando em um alvo (combate)

Spec: `docs/superpowers/specs/2026-12-03-combate-ataque-alvo-design.md`. Do statblock (mestre) ou do
tracker (jogador, com o proprio personagem), o ataque escolhe um alvo e rola no servidor.
Duas tabelas com publicos diferentes: `combat_attacks` (cartao que a mesa le: atacante, alvo, rolagem,
acerto ou erro, critico, dano ROLADO, e a linha de resultado so se o mestre mandar mostrar) e
`combat_attack_resolutions` (so do mestre, tabela e Realtime: inteiro, metade ou nada, a conta de
resistencias, PV depois). A CA do alvo nunca e gravada. `combat_declare_attack` e a unica funcao
SECURITY DEFINER nova (o jogador precisa de acerto ou erro contra uma CA que nao pode ler);
`combat_resolve_attack` e `combat_attack_show_result` sao SECURITY INVOKER, so do mestre, e o dano passa por
`combat_apply_damage`. Regras puras (vantagem e desvantagem por condicao, sugestao de dano) em
`app/src/lib/attackRules.ts`.

## 6. Ingestão do compêndio

Duas fontes, **um único formato de saída**. Esta parte ainda não grava no
banco do aplicativo: o aplicativo importa JSON pela tela `/admin/compendium`.

- `parser/src/monsterParser.js` e `spellParser.js` convertem Markdown em
  JSON, por regex sobre um documento dividido em seções `## Nome` /
  `### Subseção` (`parser/src/utils/markdown.js`). Ver `parser/README.md`
  para o porquê de regex em vez de AST: o formato `**Rótulo** valor` é
  regular o bastante. Se uma fonte futura tiver prosa mais livre, o ponto de
  extensão é trocar `splitTopLevelSections` por um parser AST via
  `remark`/`unified` e manter os extratores de campo.
- `scraper/src/adapter.js` define o contrato `SourceAdapter` para sites
  licenciados, com `scraper/src/sources/example-licensed-source.js` como
  implementação de referência (Cheerio). **Não aponta para Roll20, D&D
  Beyond ou 5etools**: ver `scraper/README.md` para o motivo (termos de uso e
  copyright da WotC) e para como plugar uma fonte licenciada.

Ambos emitem o mesmo shape (`{ kind: 'monster', ... }` e
`{ kind: 'spell', ... }`), então quem grava no banco não precisa saber se a
entidade veio de um `.md` ou de um scrape.

### Modelo híbrido do compêndio (em andamento)

O compêndio completo segue o modelo híbrido da spec `docs/superpowers/specs/2026-12-01-compendio-completo-design.md` (seção 4.2): `compendium_monsters`, `compendium_spells` e `compendium_items` continuam e ganham colunas comuns, e as demais 24 categorias vão para uma tabela genérica `compendium_entries` com `data jsonb`. Origem, licença, atribuição e visibilidade moram em pacotes (`compendium_packs`), e a validação de cada categoria mora em schemas Zod em `app/src/lib/compendium/schemas/`. A fase A (validação, sem migração) já existe no código; a fase B (banco) está nas migrações `20261210120000` e `20261210130000`; o importador com prévia vem na fase C.

**Pacotes.** `compendium_packs` guarda origem, edição, licença (`cc-by-4.0`, `own`, `personal-copy`, `other`), atribuição, `slug_prefix` e visibilidade (`public`, `campaigns`, `private`). Há dois pacotes fixos, que não podem ser apagados nem trocar de id: `srd-5-2-1` (CC-BY-4.0, público) e `homebrew` (público, sem prefixo obrigatório, padrão de `pack_id` nas três tabelas tipadas). Livro pessoal (`personal-copy` ou `other`) nunca é público, nunca vai ao repositório e exige prefixo de slug: o banco recusa as combinações inválidas por `check`. A ligação a campanhas fica em `compendium_pack_campaigns`. O backfill da migração põe no pacote do SRD as linhas cujo `source` começa com `SRD` e deixa o resto em `homebrew`.

**Regra de leitura.** As três tabelas tipadas e `compendium_entries` só deixam ler linhas de pacotes que `compendium_readable_pack_ids()` devolve para o usuário: o admin do site lê tudo; os demais leem pacotes `public` e pacotes `campaigns` ligados a uma campanha de que são membros. Pacote `private` é só do admin. Só o admin do site escreve (tabelas, pacotes e ligações); o jogador recebe recusa de RLS na REST. A view `compendium_index` usa `security_invoker`, então a busca unificada obedece à mesma regra.

**Gatilho do token.** A leitura é por usuário e o token é por campanha: um mestre de duas campanhas lê o pacote ligado só à campanha A e poderia pôr o monstro no mapa da campanha C. O gatilho `tokens_monster_pack_visible` (antes de `insert` ou de `update` de `monster_slug`/`campaign_id`) consulta o pacote do monstro e recusa com `monster not available in this campaign` quando o pacote não é visível na campanha do token. Cobre o construtor de encontro (`add_encounter_monsters`), o formulário de token e qualquer função futura. Slug desconhecido segue como antes (o fluxo trata como `unknown monster`).

**Limite aceito (D11).** O `monster_slug` do token é visível ao jogador da campanha, então o slug de um monstro de pacote privado que o mestre pôs no mapa revela o nome dele; o texto do monstro não chega. O erro do gatilho também revela ao mestre que o slug existe (slug desconhecido passa em silêncio, slug de pacote invisível erra), o que só confirma um nome que ele já precisaria saber. Compatível com a decisão D11 da spec.

**Limitação até a fase C.** O importador antigo (`/admin/compendium`, `CompendiumBulkImportForm`) não conhece pacotes: faz upsert por slug sem `pack_id`, então linhas novas caem no pacote `homebrew` (as existentes mantêm o pacote). Criar um pacote e ligá-lo a uma campanha é SQL do admin até a fase C (passo a passo em `app/README.md`).

**Busca e navegador (fase F).** A busca de texto usa a coluna gerada `search` (tsvector `simple`, sem acento) das quatro tabelas. O cliente monta a consulta com `buildPrefixQuery` (`app/src/lib/compendium/search.ts`: tokens `[a-z0-9]+` como prefixos ligados por `&`) e chama `.textSearch('search', q, { config: 'simple' })`, que vira `to_tsquery`. As facetas de cada tipo são dados em `lib/compendium/facets.ts` e viram filtros do PostgREST por `facetsToFilters`; `lib/compendium/query.ts` tem `searchKind` (por tipo, 50 por página, `count: 'exact'` só na primeira página), `searchIndex` (view `compendium_index`, busca geral), `fetchEntry`, `fetchEntriesBySlugs`, `fetchSubclasses`, `findEntryByName` e `fetchPacks`. A RLS dos pacotes vale em tudo, inclusive na view (`security_invoker`). `/compendium` (`components/compendium/CompendiumExplorer.tsx`) tem navegação por 27 tipos, facetas, lista e detalhe; `lib/compendium/detail.ts` transforma o `data` de cada categoria em campos rotulados e seções (e monta a tabela de 20 níveis da classe), sem mostrar JSON; dados que não passam no schema mostram `This entry has invalid data.` (o JSON bruto só para o admin). `/credits` mostra a atribuição do SRD.

**Painel no mapa.** A aba `Compendium` da coluna lateral do `MapTable` (`CompendiumPanel`) usa `searchIndex` e o detalhe compacto. `CompendiumBridge` (contexto no `MapPageShell`) liga o chat e o painel, que são irmãos: `Send to chat` manda `[[kind:slug|Nome]]` pela conexão do chat (mensagem pública comum) e um clique no link, no chat de outro jogador, abre a entrada no painel dele (`splitChatLinks`); a leitura passa pela RLS, então quem não lê o pacote vê "not found". Para o mestre, `Add to encounter` abre o montador de encontros com o monstro na lista (prop `addRequest`; a lógica do montador não mudou).

### Nota sobre licenciamento

Os livros 2024/2025 enviados originalmente (`Monster Manual 2025`,
`Dungeon Master's Guide 2024`, `Player's Handbook 2024`) eram exports de um
renderizador estilo 5etools, com monstros e feitiços só como placeholders, e
o conteúdo por trás deles é o texto comercial integral da WotC, não o SRD
gratuito. Por isso o parser e o scraper foram construídos e testados contra o
**SRD 5.2** (licença CC-BY-4.0). O catálogo completo do SRD está em
`app/supabase/seed-data/*.json`. O parser é genérico o bastante para rodar
contra livros reais quando houver uma versão com o texto presente no arquivo.

## 7. Próximos passos

O roteiro completo (ficha inteligente, tabuleiro, combate e o restante) está
em `docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md`. Em relação à
ingestão: se houver uma fonte real e licenciada, basta implementar um novo
`SourceAdapter` em `scraper/src/sources/`; nenhuma outra peça muda.

## Criador de personagem (funções)

`app/src/lib/creator/` guarda as regras do criador guiado (5.5, regras 5.5e de 2024), todas puras e testadas. A tela existe em `/characters/new` (`components/creator/`, dados por `lib/creatorData.ts`) e reflete estas funções. `booksSmoke.test.ts` roda o criador contra as 13 classes, as espécies e os antecedentes importados dos livros e confere que todo item inicial existe.

- `abilities.ts`: array padrão, compra de pontos (27 pontos, de 8 a 15, com `canRaise` e `canLower`), 4d6 descartando o menor (recebe um `Rng`), validação do conjunto de valores e o bônus do antecedente (+2/+1 ou +1/+1/+1, teto 20).
- `build.ts`: `buildCharacter` junta o rascunho e as entradas do compêndio (classe, antecedente, espécie) e devolve a linha de `characters`, os itens iniciais (`character_items`) e o ouro, ou a lista de todos os erros. Também valida as perícias (as da classe não repetem as do antecedente) e calcula os PV do nível 1.
- `steps.ts`: os sete passos (espécie, antecedente, classe, atributos, perícias, equipamento, nome), quando um passo está bloqueado, qual é o próximo e `applyChoice`, que limpa o que dependia de uma escolha trocada.

Pendência: as ilustrações do criador.

## Compêndio único (2026-12-03)

Há um só lugar para tudo que o admin sobe: `/admin/compendium`. A seção "Documents" (Markdown cru, tabela `compendium_sources`) saiu de `/admin` e mora ali ao lado dos pacotes.

- **Categoria de regras (ruleset).** Cada pacote é SRD, 5e ou 5.5e. Não é coluna: é derivada por `rulesetOf({license, edition})` em `app/src/lib/compendium/kinds.ts` (licença `cc-by-4.0` é SRD; senão edição 2014 é 5e e 2024 é 5.5e).
- **Visibilidade `dms`.** Nova opção de pacote: legível por qualquer usuário que seja mestre de alguma campanha, sem ligar campanha por campanha. Migração `20261224120000_compendium_dm_visibility.sql`, aplicada em produção; o teste pgTAP em `app/supabase/tests/compendium_dm_visibility.test.sql` ainda não foi rodado. Cópia pessoal continua sem poder ser pública, mas agora pode ser lida por todos os mestres: é uma escolha do dono que afrouxa o desenho anterior.
- **Filtro de ruleset.** Faceta derivada `ruleset` no explorador (`facets.ts`, operação `in` sobre `pack_id`; `packsByRuleset` monta o mapa) e no criador de personagem (`CreatorData.views`, `RulesetFilter.tsx`). O filtro só aparece quando há dois ou mais rulesets legíveis.
- **Tokens de monstro** (PR separado): arte em `app/public/monster-tokens/<slug>.webp`, ligada pelo slug do monstro.

## Acesso e administração (2026-12-03)

O site é só por convite (`site_invites`) e o login é só com Google. Quem é admin tem `profiles.is_site_admin`. Para adicionar um admin que ainda não tem conta: convidar o e-mail e promover o perfil na criação. A migração `20261225120000_admin_carlapari.sql` faz isso com um gatilho `promote_pending_site_admin`, que fixa o e-mail no código; para outro e-mail, repita o padrão em uma nova migração.

## Livros importados (2026-12-03)

O pack `meus-livros` (visibilidade `dms`) tem os 34 livros: 4501 registros, importados por SQL em partes. Fonte e correções em `app/supabase/seed-data/books/` (`RESUMO_IMPORTACAO.md`, `CORRECOES.md`). Os arquivos de seed guardam os campos de classe no topo do registro; o importador os junta em `data`.
