# Arquitetura - VTT D&D 5.5e

O repositório tem três partes: o aplicativo da mesa virtual (`app/`), o
parser Markdown para JSON (`parser/`) e o contrato de scraping (`scraper/`).
Este documento descreve como elas se encaixam hoje. O roteiro das próximas
fases está em
[`docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md`](docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md)
e o plano do log da mesa (chat e dados) em
[`docs/superpowers/plans/2026-11-12-dice-and-chat.md`](docs/superpowers/plans/2026-11-12-dice-and-chat.md).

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
valem para o código atual; o quarto é o desenho-alvo, ainda não implementado:

1. **O banco é a autoridade.** Toda regra que não pode ser burlada (quem vê
   o quê, resultado de dado, tamanho de token) fica em RLS, trigger ou função
   do Postgres. A UI só reflete.
2. **Tempo real via Supabase Realtime.** Um canal por escopo
   (`board:{mapId}`, `campaign:{campaignId}`). `postgres_changes` para
   estado persistido; `broadcast` e `presence` ficam reservados para o que é
   efêmero (ping, cursor, quem está online), e ainda não são usados.
3. **Regras de D&D como funções puras.** Tudo que é cálculo mora em
   `app/src/lib/`, sem depender de React nem de Supabase, e deve ter
   teste unitário. `dice.ts` e `chat.ts` têm; `dnd.ts` é puro, mas ainda
   não tem testes unitários.
4. **Compêndio por referência, com cópia do que é estado.** A ficha aponta
   para o compêndio por `slug`. Hoje `characters` ainda não referencia o
   compêndio (ver seção 3); isto é o alvo. Só se copia o que muda durante o jogo (HP
   atual de um monstro em combate, por exemplo).

## 3. Modelo de dados atual

As migrações em `app/supabase/migrations/` são a fonte da verdade. As
tabelas do schema `public`:

| Tabela | Conteúdo |
|---|---|
| `profiles` | Espelho de `auth.users`, criado por trigger no cadastro. `is_site_admin` marca o dono do site. |
| `campaigns`, `campaign_members` | Uma campanha tem um DM (`role = 'dm'`) e jogadores (`role = 'player'`). |
| `maps` | Mapas de uma campanha: grade, névoa de guerra, imagem no bucket `maps`. |
| `tokens` | Peças no mapa. Tamanho conforme as regras de D&D (trigger), camada oculta do DM (`visible_to_players`), imagem no bucket `tokens`. |
| `characters` | Ficha de personagem em formato D&D, visível só ao dono e ao DM. |
| `compendium_sources` | Documentos Markdown enviados pelo admin, no bucket privado `compendium`. |
| `compendium_monsters`, `compendium_spells`, `compendium_items` | Compêndio estruturado (SRD 5.2), com upsert por `slug`. |
| `chat_messages` | Log da mesa: mensagens, rolagens, rolagens secretas e sussurros. |

O app usa essas tabelas tipadas próprias. **`db/schema.sql` é uma referência
histórica que nunca foi aplicada**: é o desenho original, com
`rules_entities` em JSONB e projeções tipadas, e não corresponde ao que o
aplicativo usa. Serve como material de consulta para a futura unificação
entre ficha e compêndio.

Segurança: RLS ligada em todas as tabelas. Membros só veem dados da própria
campanha. As funções `is_campaign_member` e `is_campaign_dm` (security
definer) são usadas pelas políticas.

## 4. Tempo real

Não há servidor WebSocket próprio. São dois canais do Supabase Realtime,
ambos com `postgres_changes`, que respeita as mesmas políticas de RLS do
`select`: o cliente só recebe eventos de linhas que poderia ler.

- **`board:{mapId}`** (`Board.tsx`): `tokens` (filtrado por `map_id`) e
  `maps` (filtrado por `id`). Movimento, trava e exclusão de tokens e
  mudanças de névoa chegam a todos sem recarregar. As tabelas `maps` e
  `tokens` entram na publicação `supabase_realtime` pela migração
  `20260916161500_enable_realtime_maps_tokens.sql`.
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

Testes: os unitários (Vitest) cobrem `dice.ts` e `chat.ts`. Os testes de
banco (pgTAP, `app/supabase/tests/chat_messages.test.sql`, 38 asserções)
cobrem `roll_dice`, a RLS e os privilégios de coluna.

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
