# VTT App (protótipo)

Next.js (App Router) full-stack: login real (Google via Supabase Auth),
Postgres real (Supabase, RLS habilitado), upload persistente de mapas/tokens
(Supabase Storage) e **sincronização em tempo real** (Supabase Realtime) —
Mestre e jogadores veem posição de token, lock e névoa mudarem ao vivo, sem
recarregar.

Projeto Supabase: `dnd-vtt` (`xmmuneqqylatynfogids`, região `sa-east-1`).

## Rodando localmente

```bash
npm install
cp .env.local.example .env.local   # preencha NEXT_PUBLIC_SUPABASE_ANON_KEY (Project Settings -> API)
npm run dev
```

## Configurar o login com Google (passo manual, fora do meu alcance)

Autenticação real via Google exige credenciais OAuth que só você pode criar
(não existe API para isso). Sem isso, o botão "Entrar com Google" da tela de
login não vai funcionar.

1. **Google Cloud Console** → [APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials)
   → *Create Credentials* → *OAuth client ID* → tipo **Web application**.
   - *Authorized redirect URIs*: `https://xmmuneqqylatynfogids.supabase.co/auth/v1/callback`
   - *Authorized JavaScript origins*: `http://localhost:3000` (e depois o domínio de produção)
   - Copie o **Client ID** e o **Client Secret** gerados.
2. **Supabase Dashboard** → projeto `dnd-vtt` → *Authentication* → *Providers*
   → **Google** → habilite e cole o Client ID/Secret do passo 1 → *Save*.
3. Ainda em *Authentication* → *URL Configuration*: adicione
   `http://localhost:3000/auth/callback` (e depois a URL de produção) em
   *Redirect URLs*.
4. Pronto — `npm run dev` e o login com Google deve funcionar.

## Modelo de dados (Supabase)

Aplicado diretamente no projeto Supabase e espelhado em `supabase/migrations/`
neste diretório (para reaplicar: `supabase link --project-ref xmmuneqqylatynfogids && supabase db push`).
Tabelas:

- `profiles` — espelho de `auth.users`, criado automaticamente no signup via trigger.
- `campaigns` / `campaign_members` — uma campanha tem um Mestre (`role = 'dm'`)
  e jogadores (`role = 'player'`). Convite nesta etapa = o próprio UUID da
  campanha (colar em "Entrar").
- `maps` — um mapa por campanha: grid (`grid_cols`/`grid_rows`/`grid_cell_size_px`),
  névoa (`fog_enabled`, `fog_revealed_cells: [[col,row], ...]`), imagem em
  `image_path` (bucket `maps`).
- `tokens` — por mapa: `kind` (player/monster/npc/custom), posição
  (`grid_col`/`grid_row`, sempre inteiros = "lock" no grid), `locked` (só o
  Mestre destrava), `owner_user_id` (jogador dono, pode arrastar enquanto não
  travado), `visible_to_players` (camada oculta do Mestre — ver abaixo),
  imagem em `image_path` (bucket `tokens`) ou `color` como fallback.
- `characters` — uma ficha por linha, com `owner_user_id` **opcional** (o
  Mestre pode criar uma ficha sem dono ainda e atribuir depois). RLS
  restringe leitura/edição ao dono e ao Mestre da campanha — nenhum outro
  jogador enxerga a ficha de ninguém, nem via API. Campos no formato D&D:
  atributos + salvaguardas com proficiência, as 18 perícias (com
  proficiência/especialista), CA/iniciativa/PV(atual, máximo, temporário)/
  dados de vida, salvaguardas contra a morte, ataques, conjuração
  (atributo/CD/bônus/feitiços), proficiências e idiomas, equipamento,
  características e talentos, e os 4 campos de personalidade (traços,
  ideais, vínculos, fraquezas).

RLS habilitado em tudo: membros só veem dados da própria campanha; só o
Mestre cria/edita mapas e tokens; o dono de um token pode movê-lo/editá-lo
enquanto não estiver travado; uma ficha só é visível para seu dono e o
Mestre; um token oculto (`visible_to_players = false`) só é visível para o
Mestre (ou para o dono do token, se tiver um). Ver `mcp__Supabase__get_advisors`
para o resultado do linter de segurança (limpo, exceto 2 avisos aceitos
intencionalmente — as funções `is_campaign_member`/`is_campaign_dm`
precisam ser chamáveis por `authenticated` para as políticas de RLS
funcionarem).

- `profiles.is_site_admin` — flag de dono do site (`true` só para
  `fernandocardoso1009@gmail.com`, setado à mão na migração; não há
  self-service, promover outro admin é outra migração/UPDATE manual).
- `compendium_sources` — documentos Markdown (livros/aventuras/outros) que
  o admin sobe pelo painel `/admin`, com o conteúdo no bucket privado
  `compendium` (não público como `maps`/`tokens` — podem ser cópias
  pessoais de livros comerciais do admin). RLS: só quem tem
  `is_site_admin = true` lê/escreve, tabela e bucket.

**Nota:** o `db/schema.sql` na raiz do repo é o schema completo do
compêndio (monstros/feitiços/classes) e ainda não foi aplicado neste
projeto Supabase — `characters` aqui é uma versão simplificada e
independente (campos soltos: raça/classe/atributos/PV/anotações em texto
livre), não ligada ao compêndio ainda. Unificar os dois é o próximo passo
natural quando o Character Builder guiado entrar em cena.

## O que tem no protótipo

- Login com Google, campanhas com papel Mestre/Jogador.
- Mestre sobe um mapa (imagem) e **calibra o grid arrastando um retângulo
  sobre 3×3 quadrados já impressos no mapa** (botão "Calibrar grid (3×3)").
  O app divide a largura/altura arrastada por 3 para achar o tamanho da
  célula em pixels (padrão D&D 5.5e = grid quadrado, 1 célula = 5 pés) e usa
  o canto do arraste para calcular o deslocamento (offset) do grid — assim
  as linhas caem exatamente sobre a grade desenhada na arte do mapa, mesmo
  que ela não comece no canto (0,0) da imagem. Colunas/linhas totais são
  derivadas do tamanho real da imagem, não digitadas à mão.
- Névoa de guerra: Mestre pinta células reveladas/escondidas; jogadores só
  veem mapa e tokens dentro de células reveladas.
- Tokens customizáveis (cor ou imagem própria) para jogadores/monstros/NPCs,
  arrastáveis com **snap-to-grid** automático (sempre alinham à célula mais
  próxima, respeitando a calibração acima) e um **lock** que o Mestre
  liga/desliga por token — travado, só o Mestre move; destravado, o dono
  também pode.
- **Camada oculta do Mestre**: ao criar um token (ou depois, pelo ícone 👁/🙈
  que aparece ao passar o mouse), o Mestre pode marcá-lo como não visível
  para os jogadores — útil para armadilhas, monstros escondidos ou notas no
  mapa. É restrição de verdade (RLS), não só visual: os jogadores nem
  recebem a linha do token pela API/Realtime, não só "escondida na tela".
- **Fichas de personagem no formato D&D**: qualquer membro cria a sua
  própria; o Mestre também pode criar (com ou sem dono ainda — dá pra
  atribuir depois, direto na ficha). Cada ficha só é visível e editável
  pelo seu dono e pelo Mestre — os outros jogadores da campanha não a veem,
  nem na listagem nem acessando o link direto.
- **Painel de admin** (`/admin`, link só aparece pra quem é site admin):
  sobe arquivo `.md` (livro, aventura ou outro), lista os documentos e edita
  o conteúdo direto num textarea (salva de volta no Storage), renomeia,
  reclassifica ou apaga.
- **Compêndio estruturado** (`/compendium` para qualquer membro navegar e
  buscar; `/admin/compendium` para o site admin importar): monstros,
  feitiços e itens em tabelas próprias (`compendium_monsters`,
  `compendium_spells`, `compendium_items`), não mais só o Markdown cru. O
  admin cola (ou sobe um arquivo) um array JSON por vez — upsert por `slug`,
  então reimportar não duplica. O banco já vem com um subconjunto amplo do
  **SRD 5.2 (CC-BY-4.0)** pré-carregado; `app/supabase/seed-data/*.json` tem
  o catálogo completo (331 monstros, 339 feitiços, 440 itens) pronto pra
  colar nessa tela quando quiser completar o resto.
- **Tokens seguem as regras de tamanho de D&D**: ao criar um token
  monstro/NPC, o Mestre escolhe o tamanho da criatura (ou vincula a um
  monstro do compêndio, que preenche automaticamente) e o token ocupa
  0,5×0,5 (Miúdo), 1×1 (Pequeno/Médio), 2×2 (Grande), 3×3 (Enorme) ou 4×4
  (Descomunal) células — a regra é reforçada por um trigger no banco, não só
  na UI. Todo token é redondo (já era). Miúdo fica centralizado na sua
  célula em vez de colado no canto.
- **Mapas de qualquer tamanho**: o grid nunca foi travado em 20×20 — sempre
  foi derivado do tamanho real da imagem. O que mudou é que agora o mapa já
  nasce com colunas/linhas calculadas a partir da imagem enviada (em vez do
  valor de fallback da coluna do banco), então a tela de configurações não
  mostra mais um "20×20" incorreto antes da primeira calibração.

## Tempo real (Supabase Realtime)

`Board.tsx` abre um canal por mapa (`board:{mapId}`) via `postgres_changes` nas
tabelas `tokens` (filtro `map_id=eq.{mapId}`) e `maps` (filtro `id=eq.{mapId}`).
Sem servidor WebSocket próprio — é o Realtime do Supabase, respeitando as
mesmas policies de RLS já existentes (um cliente só recebe eventos de linhas
que ele teria permissão de `select`). As duas tabelas precisaram entrar na
publicação `supabase_realtime` (migração `20260916161500_enable_realtime_maps_tokens.sql`).

- Criar/mover/travar/destravar/apagar um token propaga pro resto da mesa na hora.
- Pintar névoa propaga (com debounce de 600ms para não floodar a cada pixel arrastado).
- Um indicador "● Ao vivo"/"Conectando..." no topo do tabuleiro mostra o
  estado da conexão.
- Enquanto você está arrastando um token, um eco de UPDATE do seu próprio
  movimento anterior nesse mesmo token é ignorado para não brigar com o
  arraste em andamento (`draggingIdRef`).

## Limitações conhecidas (próximos passos)

- Convite de campanha é só o UUID colado à mão (sem link/e-mail).
- Token só GM cria (jogador pode mover/editar o que é seu, não criar um novo);
  não há botão de apagar token ainda (o realtime já trata DELETE, só falta a UI).
- Sem cursores/presença ("quem está online agora") nem indicação de quem está
  arrastando o quê.
- Ficha de personagem não tem Realtime ainda (só o board tem) — dá para
  adicionar do mesmo jeito (canal por `character:{id}`) quando fizer sentido.
- Ficha ainda não está ligada ao compêndio (ver nota acima) — raça/classe/
  antecedente/perícias/feitiços são digitados à mão, não escolhidos de uma
  lista.
