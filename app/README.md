# VTT App (protótipo)

Next.js (App Router) full-stack: login real (Google via Supabase Auth),
Postgres real (Supabase, RLS habilitado) e upload persistente de mapas/tokens
(Supabase Storage). Sem WebSocket/tempo real ainda — GM e Player veem
atualizações ao recarregar a página.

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
  travado), imagem em `image_path` (bucket `tokens`) ou `color` como fallback.

RLS habilitado em tudo: membros só veem dados da própria campanha; só o
Mestre cria/edita mapas e tokens; o dono de um token pode movê-lo/editá-lo
enquanto não estiver travado. Ver `mcp__Supabase__get_advisors` para o
resultado do linter de segurança (limpo, exceto 2 avisos aceitos
intencionalmente — as funções `is_campaign_member`/`is_campaign_dm`
precisam ser chamáveis por `authenticated` para as políticas de RLS
funcionarem).

**Nota:** o `db/schema.sql` na raiz do repo é o schema completo do
compêndio/fichas de personagem (`ARCHITECTURE.md`) e ainda não foi aplicado
neste projeto Supabase — só o subconjunto `profiles`/`campaigns`/
`campaign_members`/`maps`/`tokens` necessário para o VTT canvas está no ar.
Unificar os dois é o próximo passo natural quando o Character Builder entrar
em cena.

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

## Limitações conhecidas (próximos passos)

- Sem tempo real: um jogador só vê a posição/névoa atualizada da GM ao
  recarregar a página. Supabase Realtime resolveria isso sem precisar de um
  servidor WebSocket próprio — fica para quando decidirmos entrar nessa fase.
- Convite de campanha é só o UUID colado à mão (sem link/e-mail).
- Token só GM cria (jogador pode mover/editar o que é seu, não criar um novo).
