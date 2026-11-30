# Roteiro do VTT - design

Data: 2026-11-12
Estado: aguardando revisão

## 1. Objetivo

Levar o app de "tabuleiro com fichas manuais" para uma ferramenta de mesa
completa, cobrindo o que o grupo usa hoje no Roll20 (tabuleiro, dados, chat,
combate) e no D&D Beyond (ficha calculada, criador de personagem, compêndio
ligado à ficha).

Público: uma mesa só, a do dono do projeto. Não é um produto público.

Critério de sucesso: uma sessão inteira de D&D 5.5e jogada só neste app, sem
abrir Roll20 nem D&D Beyond.

## 2. Decisões já tomadas

| Decisão | Escolha | Consequência |
|---|---|---|
| Público | Mesa própria | Sem cobrança, moderação, onboarding ou limites por usuário |
| Arquitetura | Tudo no Supabase | Sem servidor Node nem WebSocket próprios |
| Modelo de dados | Tabelas tipadas do app | `db/schema.sql` vira referência histórica, não é aplicado |
| Ordem | 1 a 7, como na seção 5 | Dados e chat primeiro |

O `ARCHITECTURE.md` descreve o desenho antigo (API Node, `rules_entities`,
Roll Engine separado). Ele é reescrito no subprojeto 1 para refletir o que
existe de fato.

## 3. Fora do escopo

- Marketplace, planos pagos e moderação.
- Voz e vídeo próprios. O grupo usa Discord.
- App mobile nativo. O site precisa só funcionar em tablet.
- Dados 3D animados. O resultado aparece no log, com os dados individuais.
- Texto de livros comerciais embutido no repositório. Só o SRD 5.2
  (CC-BY-4.0) vem pré-carregado. Conteúdo próprio entra pelo painel admin.
- Sistemas além de D&D 5.5e.

## 4. Princípios de arquitetura

Valem para todos os subprojetos.

1. **O banco é a autoridade.** Toda regra que não pode ser burlada (quem vê
   o quê, resultado de dado, tamanho de token) fica em RLS, trigger ou função
   do Postgres. A UI só reflete.
2. **Tempo real via Supabase Realtime.** Um canal por escopo
   (`board:{mapId}`, `campaign:{campaignId}`). `postgres_changes` para
   estado persistido, `broadcast` e `presence` para o que é efêmero (ping,
   cursor, quem está online).
3. **Regras de D&D como funções puras.** Tudo que é cálculo mora em
   `app/src/lib/` sem depender de React nem de Supabase, e tem teste
   unitário. `lib/dnd.ts` já segue isso.
4. **Compêndio por referência, com cópia do que é estado.** A ficha aponta
   para o compêndio por `slug`. Só se copia o que muda durante o jogo (HP
   atual de um monstro em combate, por exemplo).
5. **Arquivos pequenos.** `Board.tsx` (490 linhas) e `CharacterSheetForm.tsx`
   (594 linhas) são divididos quando o subprojeto que mexe neles começar,
   não antes.
6. **Testes desde o subprojeto 1.** Hoje o `app/` não tem nenhum. O
   subprojeto 1 instala o Vitest e um job de CI (lint, typecheck, testes).

## 5. Subprojetos

Cada um tem seu próprio ciclo: spec detalhada, plano de implementação,
implementação, PR. Este documento define escopo e fronteiras. Só o
subprojeto 1 está detalhado a ponto de virar plano agora (seção 6).

### 5.1. Dados e chat

Motor de rolagem e log da campanha em tempo real. Detalhado na seção 6.

Depende de: nada.

### 5.2. Ficha inteligente

- Valores derivados deixam de ser digitados: modificadores, bônus de
  proficiência por nível, testes de resistência, perícias, percepção
  passiva, iniciativa, CD e bônus de ataque de magia.
- Todo valor rolável vira botão que chama o motor do 5.1 com um rótulo
  ("Furtividade", "Ataque com cimitarra").
- Vantagem e desvantagem por modificador de clique (Shift, Ctrl).
- Magias e equipamento deixam de ser texto livre: tabelas
  `character_spells` e `character_items` com `slug` do compêndio, mais
  espaços de magia e itens equipados.
- CA calculada a partir da armadura e do escudo equipados, com campo de
  ajuste manual.
- Realtime na ficha (o DM vê o HP mudar).
- `CharacterSheetForm.tsx` é dividido por seção da ficha.

Depende de: 5.1.

### 5.3. Combate

- Tabelas `encounters` e `encounter_combatants`. Um encontro ativo por mapa.
- Tracker de iniciativa: rolar para todos, ordenar, avançar turno, contador
  de rodada, destaque do token da vez.
- HP, HP temporário e condições no token. O DM vê tudo. Jogadores veem só
  uma faixa de saúde nos monstros (ileso, ferido, muito ferido).
- Montador de encontro: escolher monstros do compêndio, definir quantidade,
  soltar no mapa já com token, tamanho e HP.
- Statblock do monstro com ações clicáveis que rolam ataque e dano.
- O token ganha `monster_slug` (referência ao compêndio). O HP fica no
  combatente, não na ficha. Isso também prepara os módulos (5.8).

Depende de: 5.1. Fica melhor com 5.2, mas não exige.

### 5.4. Tabuleiro v2

- Apagar token, e jogador criar o próprio token.
- Várias cenas por campanha, com o DM escolhendo qual cena os jogadores
  veem.
- Régua (distância em pés e células), ping no mapa e presença (quem está
  online, quem está arrastando o quê).
- Camada de desenho à mão livre e formas, com modelos de área de magia
  (cone, esfera, linha, cubo).
- Névoa poligonal além da névoa por célula.
- Duplicar cena e exportar cena como JSON. É o mesmo código que o módulo
  (5.8) usará para importar e exportar.
- `Board.tsx` é dividido: estado e sincronização em hooks, cada ferramenta
  em seu componente.

Depende de: nada. Pode trocar de lugar com 5.3 se a mesa preferir.

### 5.5. Criador de personagem guiado

- Novos dados do SRD 5.2 no compêndio: classes, subclasses, espécies,
  antecedentes e talentos, em tabelas tipadas com as escolhas de cada nível
  em JSONB.
- Assistente passo a passo: classe, antecedente, espécie, atributos (padrão,
  compra por pontos, rolagem), equipamento inicial, magias.
- Subir de nível com as escolhas daquele nível.
- A ficha criada pelo assistente continua editável à mão.

Depende de: 5.2.

### 5.6. Ferramentas do mestre

- Convite por link, substituindo o UUID colado à mão.
- Diário e handouts: páginas Markdown por campanha, privadas do DM ou
  compartilhadas com jogadores específicos, com links `[[Nome]]` para o
  compêndio.
- Tabelas roláveis usando o motor do 5.1.
- Notas de sessão com data.

Depende de: 5.1 para as tabelas roláveis.

### 5.7. Avançado

- Iluminação dinâmica: paredes desenhadas pelo DM, visão por token e fontes
  de luz. Exige decidir se o tabuleiro migra de DOM para canvas. A decisão
  é tomada na spec deste subprojeto, com um protótipo de desempenho.
- Macros de rolagem salvas por jogador.
- Trilha sonora compartilhada.
- Homebrew pela interface (criar monstro, magia ou item sem JSON).

Depende de: 5.4.

### 5.8. Módulos de aventura

Decisão: **não fazer agora**. Só começa depois de 5.3 (combate) e 5.4
(cenas), com 5.6 (diário) para os handouts. Antes disso, o monstro importado
seria só um círculo com nome, e o formato teria de ser refeito quando
combate e cenas chegassem.

Escopo previsto, a detalhar em spec própria:

- Arquivo `.dndmod` (zip) com `manifest.json` (versão do esquema, licença,
  atribuição, hash dos arquivos), `scenes/*.json` (grade, névoa, tokens),
  `monsters/*.json` (só homebrew; os do SRD vão por slug), `handouts/*.md` e
  `images/*`.
- Importação pelo DM da campanha: validação estrita no navegador e de novo
  numa função do Postgres, que insere tudo numa transação e é idempotente.
  Exportação remove IDs de usuário.
- Só conteúdo próprio ou SRD 5.2 (CC-BY-4.0) é distribuído. Aventura
  comercial só para uso privado, e os buckets de mapas e tokens hoje são
  públicos, o que precisa de decisão antes.
- Versão mínima (mapa, tokens, névoa) é tamanho M. A completa é G.

Depende de: 5.3, 5.4 e 5.6.

Independente dos módulos: a névoa esconde tokens só no cliente, e o RLS
entrega a posição de todo token visível. Corrigir isso no banco quando o
combate chegar, porque módulos com monstros escondidos agravam o problema.

## 6. Subprojeto 1 em detalhe: dados e chat

### 6.1. O que entrega

Um painel lateral na campanha e no tabuleiro com o log da mesa. Qualquer
membro digita uma mensagem ou uma rolagem e todos veem na hora.

- Mensagem de texto comum.
- `/r <expressão>` ou `/roll <expressão>` rola e publica.
- `/gr <expressão>` rola em segredo: só quem rolou e o DM veem.
- `/w <nome> <texto>` sussurra para um membro. O DM não vê sussurros entre
  jogadores.
- Botões de atalho para d4, d6, d8, d10, d12, d20 e d100.
- Histórico persistido, carregado em páginas de 50 mensagens.

### 6.2. Expressões de dado

Gramática suportada:

| Forma | Exemplo | Significado |
|---|---|---|
| Dado | `2d6`, `d20` | N dados de X lados, N padrão 1 |
| Constante | `+5`, `-1` | Soma ou subtração |
| Soma de termos | `1d20+2d4+3` | Qualquer combinação de dados e constantes |
| Manter maiores | `2d20kh1`, `4d6kh3` | Vantagem, geração de atributo |
| Manter menores | `2d20kl1` | Desvantagem |
| Rótulo | `1d20+5 # Furtividade` | Texto livre depois de `#` |

Limites: no máximo 100 dados por termo, lados entre 2 e 1000, expressão de
até 200 caracteres. Fora disso a rolagem é recusada com mensagem de erro.

Não entra agora: dados explosivos, rerrolagem, contagem de sucessos,
parênteses e multiplicação.

### 6.3. Componentes

| Unidade | Onde | Responsabilidade | Depende de |
|---|---|---|---|
| `parseDiceExpression` | `app/src/lib/dice.ts` | Texto para uma lista de termos validada, ou erro. Função pura. | Nada |
| `parseChatInput` | `app/src/lib/chat.ts` | Texto digitado para um comando: mensagem, rolagem, rolagem secreta ou sussurro. Função pura. | `dice.ts` |
| `roll_dice` | Função do Postgres | Recebe campanha, termos, rótulo e visibilidade. Sorteia, grava a mensagem e devolve a linha. | Tabela `chat_messages` |
| `chat_messages` | Tabela | Histórico da campanha. | `campaigns`, `profiles` |
| `useCampaignChat` | `app/src/lib/useCampaignChat.ts` | Carrega o histórico, assina o canal Realtime e expõe `send`. | Cliente Supabase |
| `ChatPanel` | `app/src/components/chat/` | Lista de mensagens, campo de entrada e botões de dado. | `useCampaignChat` |
| `RollResult` | `app/src/components/chat/` | Mostra uma rolagem: total, cada dado, dados descartados riscados, 1 e 20 naturais destacados. | Nada |

### 6.4. Dados

Tabela `chat_messages`:

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid | Chave primária |
| `campaign_id` | uuid | FK para `campaigns`, apaga em cascata |
| `author_user_id` | uuid | FK para `profiles` |
| `kind` | text | `message` ou `roll` |
| `body` | text | Texto da mensagem, ou rótulo da rolagem |
| `roll` | jsonb | Nulo em mensagem. Em rolagem: expressão, termos, dados sorteados, descartados e total |
| `visibility` | text | `public`, `gm` ou `whisper` |
| `recipient_user_id` | uuid | Só em `whisper` |
| `created_at` | timestamptz | Índice composto com `campaign_id` |

Regras de leitura (RLS), sempre exigindo ser membro da campanha:

- `public`: todo membro lê.
- `gm`: leem o autor e o DM.
- `whisper`: leem o autor e o destinatário.

Regras de escrita:

- Mensagem de texto: `insert` direto pelo cliente, com `author_user_id`
  igual ao usuário logado e `kind = 'message'`.
- Rolagem: o cliente **não** pode inserir linha com `kind = 'roll'`. Só a
  função `roll_dice` (security definer) insere. É isso que impede alguém de
  forjar um 20 natural pela API.
- Ninguém edita nem apaga mensagem. O DM pode limpar o log inteiro.

A tabela entra na publicação `supabase_realtime`. O Realtime respeita as
mesmas regras de leitura, então rolagem secreta e sussurro não chegam a
quem não pode ver.

### 6.5. Fluxo de uma rolagem

1. O jogador digita `/r 2d20kh1+5 # Ataque` e envia.
2. `parseChatInput` identifica rolagem pública. `parseDiceExpression`
   valida e devolve os termos. Se a expressão for inválida, o erro aparece
   abaixo do campo e nada é enviado.
3. O cliente chama `roll_dice` com os termos.
4. A função confere que quem chama é membro, valida os limites de novo,
   sorteia cada dado, calcula o total e insere em `chat_messages`.
5. O Realtime entrega a linha nova a todos que podem lê-la, inclusive ao
   autor. O painel mostra a rolagem quando ela chega pelo canal.

O sorteio usa `gen_random_bytes` do `pgcrypto`, não `random()`, para o
resultado não ser previsível.

### 6.6. Erros

| Situação | Comportamento |
|---|---|
| Expressão inválida | Erro abaixo do campo, texto preservado, nada enviado |
| Limite excedido | Mesmo tratamento, com o limite na mensagem |
| Destinatário de sussurro não encontrado | Erro abaixo do campo, nada enviado |
| Falha ao chamar o banco | Erro abaixo do campo, texto preservado para tentar de novo |
| Canal Realtime caiu | Indicador "Reconectando..." e recarga das últimas mensagens ao voltar |

### 6.7. Testes

- Unitários (Vitest) para `parseDiceExpression` e `parseChatInput`: cada
  forma da gramática, cada limite e cada entrada inválida.
- Teste de banco para `roll_dice` e para as políticas de RLS: rolagem
  dentro da faixa esperada, não-membro recusado, cliente não insere
  `kind = 'roll'`, rolagem secreta invisível para outro jogador, sussurro
  invisível para o DM.
- Verificação manual com dois navegadores (DM e jogador) antes do PR.

### 6.8. Trabalho de base incluído

- Vitest configurado em `app/` com script `npm test`.
- Workflow do GitHub Actions rodando lint, typecheck e testes.
- `ARCHITECTURE.md` reescrito para o desenho real.
- Tipos em `database.types.ts` regenerados após a migração.

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Next.js 16 difere do que é conhecido | Consultar `node_modules/next/dist/docs/` antes de escrever, como o `app/AGENTS.md` exige |
| Iluminação dinâmica pode exigir reescrever o tabuleiro | Fica por último, com protótipo antes de decidir |
| Dados de classes do SRD são bem mais complexos que monstros | Subprojeto 5.5 começa por um estudo do formato antes do schema |
| Migrações aplicadas direto em produção | Usar branch do Supabase para testar cada migração antes do merge |
