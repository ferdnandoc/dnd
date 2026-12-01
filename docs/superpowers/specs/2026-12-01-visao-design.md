# Visão do D&D 5.5e no tabuleiro (subprojeto 5.7, parte 1) - design

Data: 2026-12-01
Estado: aguardando revisão
Antecedentes: o roteiro `docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md` (seções 4, 5.4 e 5.7), o combate (`docs/superpowers/specs/2026-11-30-combate-design.md`, em especial as seções 4.6 e 9), a lista de ideias `docs/superpowers/specs/2026-12-01-ideias-paridade-roll20-dndbeyond.md` (item "Visão") e o modelo de espécie `docs/compendium-templates/species.json`.

## 1. Por quê e para quem

Pedido do dono: "implementar de forma correta os tipos de visão do DnD 5.5e: Normal, Darkvision e Truesight de acordo com a ficha de cada personagem".

Hoje o tabuleiro só tem a névoa manual por célula: o mestre revela e esconde células, e o banco esconde do jogador os tokens sob a névoa (fase D do combate). Não existe luz, nem sentido especial, nem diferença entre o anão com Darkvision 120 e o humano sem visão no escuro. O mestre narra "vocês não enxergam além da tocha" e cada jogador vê o mapa inteiro revelado do mesmo jeito.

Este subprojeto faz cada jogador ver o tabuleiro como o personagem dele veria: luz plena, penumbra e escuridão no mapa, fontes de luz, escuridão mágica, e os sentidos da ficha (Darkvision, Truesight, Blindsight, Tremorsense e Devil's Sight) aplicados a partir do token do personagem.

Sucesso: numa masmorra escura, o humano com tocha vê o raio da tocha colorido e a penumbra mais escura; o anão ao lado vê também até 120 pés em cinza; dentro de uma magia Darkness nenhum dos dois vê, mas o bruxo com Devil's Sight vê; um monstro invisível só aparece para quem tem Truesight ou Blindsight no alcance. O mestre confere tudo isso com "ver como jogador X" sem trocar de conta.

## 2. Objetivos, não objetivos e antiobjetivos

Objetivos
- Sentidos na ficha: `characters.senses` com Darkvision, Blindsight, Tremorsense, Truesight e Devil's Sight, em pés, valor final editável, no formulário de edição e visível no modo de jogo.
- O token ligado a uma ficha usa os sentidos da ficha; o token de monstro usa os sentidos do compêndio; os dois chegam ao tabuleiro sem consulta extra.
- Luz ambiente por mapa (plena, penumbra, escuridão) e modo de visão por mapa (manual, como hoje, ou dinâmico).
- Fontes de luz no mapa e em tokens (tocha, lanterna, magia Light, Daylight) e áreas de escuridão mágica (magia Darkness).
- Regras do SRD 5.2 em funções puras com teste: nível de luz por célula, percepção por célula para cada observador, quais tokens o jogador vê, marcadores de Tremorsense.
- Invisível, etéreo e voando como marcas do token.
- Desenho numa única camada SVG, sem trocar o tabuleiro de DOM para canvas.
- "Ver como jogador X" para o mestre.
- Fase final: paredes e portas com linha de visão, e memória do que o grupo já explorou.

Não objetivos (ficam para depois ou fora)
- Efeito automático em rolagens (desvantagem em Percepção na penumbra, vantagem contra quem não vê). O tabuleiro mostra; o mestre aplica.
- Ilusões transparentes e forma verdadeira do Truesight. São narrativas; o tabuleiro não tem ilusões.
- Cone de luz (Bullseye Lantern), cor da luz, luz piscando, sombras suaves.
- Altura e voo em três dimensões. `flying` é só uma marca, usada pelo Tremorsense.
- Direção do olhar e campo de visão limitado.
- Audição, Hide e Search automáticos. Um personagem escondido vira `invisible` pelo mestre (o 5.5e dá a condição Invisible a quem se esconde).
- Dissipar luz por magia Darkness e vice-versa (o SRD 5.2 dissipa a magia de nível mais baixo). O mestre apaga a fonte.
- See Invisibility, Detect Magic e afins. O mestre ajusta os sentidos ou as marcas.
- Névoa separada por jogador.
- Regra diagonal 5-10-5. O app usa a contagem do SRD 5.2 (seção 5.1).

Antiobjetivos (seria um fracasso mesmo que funcionasse)
- Um mapa existente mudar de aparência sem o mestre pedir. Tudo novo nasce em `manual` e `bright`.
- O jogador ver o mapa inteiro em cinza porque "Darkvision" foi aplicado sem alcance, ou ver tokens em escuridão mágica com Darkvision.
- Somar alcances (Darkvision 60 e Truesight 30 viram 90). O resultado é o melhor sentido em cada célula.
- Duplicar a regra de visão em SQL e em TypeScript.
- Prometer segurança que não existe: a visão dinâmica é calculada no cliente. O que o banco garante e o que não garante fica escrito (seção 6).

## 3. Estado atual conferido no código

| O quê | Onde | Observação para a visão |
|---|---|---|
| `tokens` | `20260916144119_vtt_maps_tokens.sql` e seguintes | `grid_col`, `grid_row`, `size_cells` numérico (Tiny 0,5, Large 2), `creature_size`, `owner_user_id`, `visible_to_players`, `locked`. Desde `20261201120000_combat_encounters.sql`: `monster_slug` e `character_id` (FK com `on delete set null`, gatilho de mesma campanha). Sem luz nem sentidos. |
| Proteção de token | `tokens_guard_owner_columns` (mesma migração) | SECURITY INVOKER: o jogador que não é mestre só muda `grid_col` e `grid_row` (comparação de `to_jsonb` sem essas chaves e sem `updated_at`), e só quando `current_user = 'authenticated'`. Uma função SECURITY DEFINER que escreva em `tokens` passa, porque roda como dono. |
| Leitura de tokens | `20261201140000_tokens_fog_rls.sql` | Política `members can see revealed campaign tokens`: mestre, dono, ou membro com `visible_to_players` e `token_cell_revealed(map_id, grid_col, grid_row)` (par exato, célula do canto superior esquerdo). |
| `maps` | idem | `fog_enabled`, `fog_revealed_cells` (`[[col,row],...]`), `grid_cell_size_px`, `grid_offset_x_px`, `grid_offset_y_px`. Sem luz ambiente nem modo de visão. Só o mestre escreve. |
| `characters` | várias migrações | Sem campo de sentidos. RLS: só dono e mestre leem; o aliado não consegue ler a ficha de outro jogador. |
| `compendium_monsters.senses` | `20260916190000_compendium_monsters_spells_items.sql` | jsonb `{darkvision: 60, passive_perception: 9, ...}`. No seed (331 monstros, conferido): `darkvision` em 202, `blindsight` em 80, `truesight` em 16, `tremorsense` em 6, `passive_perception` em todos; todos os valores são inteiros. Nenhum tem `devils_sight`. Monstros só com Blindsight (oozes, grimlock) são cegos além dele; o seed não marca isso. |
| `species.json` | `docs/compendium-templates/` | Traços com `effects: [{type: 'sense', sense: 'darkvision', range_ft: 120}]`: o criador 5.5 já tem o formato para preencher sentidos. |
| `sheet.ts` | `app/src/lib/` | `computeSheet` calcula percepção passiva e o resto; não sabe de sentidos. |
| Formulário da ficha | `app/src/components/character/edit/` | Seções `IdentitySection`, `AbilitiesSection`, `CombatSection` (velocidade, PV, ajustes), `AttacksSection`; estado em `formState.ts` (`toFormState`, `toPatch`, `JSON_KEYS`). |
| Modo de jogo | `app/src/components/character/play/PlayView.tsx`, `CombatBlock.tsx` | `CombatBlock` mostra CA, velocidade, proficiência, iniciativa. |
| `fogArea.ts` | `app/src/lib/` | Funções puras da névoa por área (retângulo, revelar tudo, esconder tudo); lista de pares sem repetição em ordem estável. |
| `boardView.ts` | `app/src/lib/` | Zoom e pan: o elemento do tabuleiro é desenhado no tamanho nativo e recebe `translate` e `scale`. |
| `Board.tsx` | `app/src/components/vtt/` (961 linhas) | Névoa desenhada com uma `div` por célula escondida (até 2035 num mapa 55x37), abaixo dos tokens. Filtro de tokens no cliente pela célula do canto. `fogUndo` de um nível. Prop `placement` (clique numa célula) e `onGridDims`. |
| `MapTable.tsx` | idem | Dono do estado de mapa, tokens, seleção e encontro; chama `useBoardSync`, `useEncounter`; coluna lateral com tracker, montador e painel. |
| `TokenView.tsx` | idem | Círculo, imagem, botões, sobreposição de combate. |
| `useBoardSync.ts` | `app/src/lib/` | Canal `board:${mapId}:<uuid>` com `tokens`, `maps` e tabelas de encontro; recarrega tokens do jogador ao mudar a névoa ou ao receber o `broadcast` `tokens-changed`. |

## 4. Regras do SRD 5.2

Conferido no texto do SRD 5.2 (CC-BY-4.0), seções "Vision and Light", "Playing on a Grid", "Rules Glossary", espécies, equipamento e magias. Marcado [V] o que foi conferido; [I] o que é interpretação nossa ou ficou incerto.

### 4.1. Luz e área obscurecida

- [V] Luz plena (Bright Light): visão normal. Tochas, lanternas e fogueiras dão luz plena num raio.
- [V] Penumbra (Dim Light): área Levemente Obscurecida, desvantagem em Sabedoria (Percepção) baseada em visão. Crepúsculo, aurora e lua cheia.
- [V] Escuridão (Darkness): área Fortemente Obscurecida; quem tenta ver algo ali tem a condição Blinded. Inclui a noite ao ar livre, masmorra sem luz e escuridão mágica.
- [V] Visão normal: o que vale é a luz no alvo. Não há alcance máximo; um alvo iluminado é visto de longe por quem está no escuro.
- [I] O texto chama a área fortemente obscurecida de "opaca". Lido ao pé da letra, uma faixa de escuridão impediria ver uma sala acesa do outro lado. Todo VTT trata a escuridão comum como transparente para a linha de visão, e nós também. Para escuridão mágica, ver decisão D8.

### 4.2. Sentidos

- [V] Darkvision X: dentro do alcance, penumbra vista como luz plena e escuridão vista como penumbra; as cores na escuridão aparecem só em tons de cinza. Consequência para o desenho: penumbra vira plena com cor; escuridão vira penumbra em cinza.
- [V] Escuridão mágica (magia Darkness, nível 2): esfera de 15 pés de raio; Darkvision não enxerga através dela e luz não mágica não a ilumina. Se a área encosta em luz criada por magia de nível 2 ou menor, essa magia é dissipada (fica com o mestre).
- [V] Truesight X: dentro do alcance, vê na escuridão normal e mágica, vê criaturas e objetos invisíveis, ilusões visuais aparecem transparentes, discerne a forma verdadeira e vê o Plano Etéreo.
- [I] O SRD diz que o Truesight "vê na escuridão" mas não diz como (plena ou penumbra) e não fala da penumbra. Decisão D4.
- [V] Blindsight X: dentro do alcance, percebe tudo que não está atrás de cobertura total, mesmo cego ou no escuro, e vê o que tem a condição Invisible. Não diz nada sobre o Plano Etéreo; tratamos como não vendo etéreos [I].
- [I] Como desenhar o Blindsight (é percepção sem os olhos, sem cor). Decisão D5.
- [V] Tremorsense X: localiza criaturas e objetos em movimento no alcance, se quem sente e o alvo tocam a mesma superfície ou o mesmo líquido; não detecta no ar e não é visão. No tabuleiro vira só um marcador de posição, sem revelar a célula nem a identidade.
- [V] Devil's Sight (invocação de Bruxo nível 2): vê normalmente em penumbra e escuridão, mágica ou não, até 120 pés.
- [V] Os sentidos não se somam: cada um dá um benefício próprio; o resultado em cada célula é o melhor deles.

### 4.3. Valores de referência (para os presets e para o criador futuro)

| Fonte | Valor [V] |
|---|---|
| Anão, Orc | Darkvision 120 |
| Elfo, Gnomo, Tiefling, Draconato | Darkvision 60 |
| Elfo Drow (linhagem) | Darkvision passa a 120 |
| Humano, Halfling, Golias | sem Darkvision |
| Magia Darkvision | Darkvision 150 por 8 horas |
| Goggles of Night | Darkvision 60; quem já tem soma 60 |
| Ranger nível 18 (Feral Senses) | Blindsight 30 |
| Witch Sight (Bruxo 15) | Truesight 30 |
| Boon of Truesight | Truesight 60 |
| Vela | plena 5, penumbra mais 5 |
| Tocha, magia Light, Produce Flame | plena 20, penumbra mais 20 |
| Lanterna com capuz | plena 30, penumbra mais 30 (abaixada: penumbra 5) |
| Daylight | plena 60, penumbra mais 60 |
| Darkness | escuridão mágica, raio 15 |

### 4.4. Distância

[V] "Playing on a Grid" do SRD 5.2: cada quadrado vale 5 pés, entrar num quadrado adjacente custa 1 quadrado também na diagonal, e o alcance é contado a partir de um quadrado adjacente a um até entrar no espaço do outro. Em fórmula: a distância em quadrados entre a pegada do observador e a célula alvo é a distância de Chebyshev até a célula mais próxima da pegada (0 dentro dela, 1 na vizinha). Pés = quadrados x 5. Um alcance de X pés cobre a célula quando `quadrados * 5 <= X`. É a mesma métrica do `placeTokens` do combate. Token grande mede da borda; Tiny ocupa uma célula.

## 5. Dados

### 5.1. Formato dos sentidos

`senses` é um objeto jsonb com até cinco chaves, inteiros de 1 a 1000 (pés): `darkvision`, `blindsight`, `tremorsense`, `truesight`, `devils_sight`. Chave ausente ou 0 = não tem. É o mesmo formato de `compendium_monsters.senses`, sem `passive_perception` (que a ficha calcula).

Função `public.senses_is_valid(p jsonb) returns boolean`, `language sql immutable`: verdadeiro se `p` é objeto, toda chave está entre as cinco e todo valor é número inteiro de 0 a 1000. Usada em `check` nas colunas novas. Executável por `authenticated` (a checagem roda com o papel de quem grava).

Função `public.senses_from_monster(p jsonb) returns jsonb`, `language sql immutable`: copia só as cinco chaves com valor inteiro de 1 a 1000 e descarta o resto (`passive_perception`, valores estranhos).

### 5.2. Ficha

`characters.senses jsonb not null default '{}'` com `check (public.senses_is_valid(senses))`.

É o valor final, editável à mão: o jogador ou o mestre digita "Darkvision 120" e pronto. Quando o criador 5.5 (subprojeto 5.5) existir, ele preenche o campo a partir dos efeitos `{type: 'sense', sense, range_ft}` da espécie, classe, talento e itens: cada sentido fica com o maior alcance entre as fontes, e um efeito futuro `{type: 'sense_bonus', sense, range_ft}` (Goggles of Night) soma quando o personagem já tem o sentido. Essa composição será uma função pura `deriveSenses(effects)` em `app/src/lib/senses.ts`, fora desta entrega. Enquanto não houver criador, o valor digitado vale.

Quem edita: dono e mestre, pela RLS que já existe. O jogador pode digitar "Truesight 1000" na própria ficha; é o mesmo nível de confiança da ficha toda (ele já edita os próprios PV).

### 5.3. Token

Em `tokens`:
- `senses jsonb not null default '{}'` com `check (public.senses_is_valid(senses))`.
- Fase F2: `light_bright_ft int not null default 0 check (between 0 and 1000)`, `light_dim_ft int not null default 0 check (between 0 and 1000)` (penumbra adicional além da plena, como o SRD escreve), `invisible boolean not null default false`, `ethereal boolean not null default false`, `flying boolean not null default false`.

Por que copiar os sentidos para o token em vez de ler a ficha:
1. O RLS de `characters` só mostra a ficha ao dono e ao mestre. O cliente do mestre lê todas, mas a visão compartilhada (D2 b) e a memória automática (seção 6, F3) precisam dos sentidos de vários tokens, e o cliente de um aliado não consegue fazer esse join.
2. O `useBoardSync` já escuta `tokens`. Com a cópia, mudar o Darkvision na ficha chega ao tabuleiro de todos como um `UPDATE` de token, sem canal novo em `characters`.
3. Token de monstro e token sem ficha usam a mesma coluna.

Custo aceito: os sentidos de um monstro visível chegam ao jogador pela linha do token (D11), como o `monster_slug` já chega.

Gatilhos (migração F1):
- `public.tokens_senses_from_source()`, SECURITY DEFINER (lê `characters`, que o RLS esconderia), `before insert or update of character_id, monster_slug on tokens`:
  - `character_id` não nulo: `new.senses := c.senses` da ficha (mesma campanha, garantido pelo gatilho existente).
  - senão, `monster_slug` não nulo: `new.senses := senses_from_monster(m.senses)`; slug desconhecido dá `'{}'`.
  - senão (insert sem fonte): mantém o valor enviado (token avulso com sentidos digitados pelo mestre). Num update que tira a ligação, mantém o último valor.
  - Nome escolhido para rodar depois de `tokens_a_guard_owner_columns` e de `tokens_character_same_campaign` (ordem alfabética dos gatilhos `before`).
- `public.characters_sync_token_senses()`, SECURITY DEFINER, `after update of senses on characters`: `update public.tokens set senses = new.senses where character_id = new.id and campaign_id = new.campaign_id and senses is distinct from new.senses`. Precisa ser DEFINER porque o jogador que edita a própria ficha não pode escrever no token. Dentro dela `current_user` é o dono da função, então o gatilho de proteção de token não bloqueia. Corpo mínimo, só a coluna `senses`.
- As duas sem `execute` para `public`, `anon` e `authenticated` (só rodam como gatilho), como as do combate.

O mestre pode gravar `tokens.senses` à mão em qualquer token (por exemplo, um monstro homebrew). Num token ligado, a próxima mudança na ficha sobrescreve: a ficha é a fonte. Reimportar o compêndio não atualiza tokens existentes (aceito; religar o slug recalcula).

### 5.4. Mapa

Em `maps` (F1):
- `ambient_light text not null default 'bright' check (in ('bright','dim','dark'))`.
- `vision_mode text not null default 'manual' check (in ('manual','dynamic'))`.

Em `maps` (F3): `fog_auto_reveal boolean not null default false` (seção 6).

Mapas existentes ficam `manual` e `bright`, e nada muda para eles. Novos mapas também nascem `manual` (D7).

### 5.5. Fontes de luz (F2)

Tabela `map_lights`:

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid | chave primária |
| `map_id` | uuid | FK `maps`, cascata, imutável |
| `campaign_id` | uuid | copiada do mapa pelo gatilho, imutável |
| `col`, `row` | int | 0 a 999, célula da fonte |
| `kind` | text | `light` ou `darkness` |
| `bright_ft` | int | 0 a 1000; em `darkness`, o raio da escuridão mágica |
| `dim_ft` | int | 0 a 1000, penumbra adicional; em `darkness`, obrigatoriamente 0 |
| `label` | text | 0 a 60 caracteres, por exemplo `Torch`, `Darkness` |
| `created_at` | timestamptz | |

Toda área `darkness` é escuridão mágica. Escuridão natural vem da luz ambiente; uma "sala escura num mapa claro" fica para depois (zonas de luz ambiente). Não há coluna `magical` para luz: como a escuridão mágica vence qualquer luz que nela encosta (luz comum não ilumina, luz de magia de nível baixo é dissipada), a marca não muda nenhum cálculo nesta entrega.

RLS: membros leem (`is_campaign_member(campaign_id)`), mestre faz tudo. O jogador saber onde está uma luz não revela nada que a própria luz não mostre. Entra em `supabase_realtime`.

Luz no token: `light_bright_ft` e `light_dim_ft`, medidas da borda da pegada do token (o portador).

### 5.6. Paredes (F3)

Tabela `map_walls`: `id`, `map_id`, `campaign_id` (como em `map_lights`), `x1`, `y1`, `x2`, `y2` int de 0 a 1000 em coordenadas de vértice da grade (cantos de célula), `kind` (`wall` ou `door`), `door_open boolean not null default false`, com `check` de segmento não degenerado e horizontal, vertical ou diagonal a 45 graus (o desenho é por cantos de célula). Mesma RLS e publicação de `map_lights`. Só o mestre abre e fecha portas nesta entrega.

## 6. Névoa manual no banco e visão dinâmica no cliente

O problema: a fase D do combate fez o banco esconder do jogador todo token visível cuja célula do canto não está em `fog_revealed_cells`. A visão dinâmica depende de luz, sentidos e paredes, e é calculada no navegador. Como convivem?

### 6.1. Opções

| | Como funciona | Segurança | Custo | Simplicidade |
|---|---|---|---|---|
| (a) Visão só visual | O RLS continua usando só a névoa manual. No modo dinâmico o cliente do jogador mostra a célula quando ela está revelada pela névoa E percebida pela visão. O mestre revela as salas à medida que o grupo chega (as ferramentas de área tornam isso rápido) ou desliga a névoa | Linhas de tokens em células reveladas chegam ao jogador mesmo quando estão no escuro, invisíveis ou fora da visão. Quem abre o console vê. Com a névoa desligada, todos os tokens visíveis chegam | Nenhuma migração de RLS; zero escrita extra | Máxima |
| (b) O cliente do mestre grava a memória | O navegador do mestre já tem todos os tokens, sentidos, luzes e paredes. Ele calcula a visão de todos os tokens de jogador e acrescenta a `fog_revealed_cells` as células percebidas que ainda não estão lá (só acrescenta, com espera de 1 s). O RLS continua igual e passa a esconder tudo que o grupo nunca viu | Igual a (a) dentro do que já foi visto; nada vaza de área nunca vista. Depende do mestre estar com o mapa aberto (sempre está na mesa) | Uma escrita em `maps` por exploração, um `UPDATE` de mapa para todos e uma recarga de tokens do jogador (já existe) | Média: um hook no cliente do mestre, sem SQL novo além de uma coluna |
| (c) Visão no servidor | Função SECURITY DEFINER recalcula as células visíveis por jogador a cada movimento, luz ou parede, numa tabela que o RLS consulta | A melhor: o jogador só recebe o que o personagem percebe | Regra duplicada em plpgsql e TypeScript com testes espelhados; linha de visão com paredes em SQL; recálculo a cada arraste; RLS mais pesado em cada evento de tempo real | Baixa |
| (d) Névoa por jogador | Como (b), mas uma lista revelada por jogador numa tabela nova | Cada jogador só recebe a área que o próprio personagem viu | Tabela, RLS e política de tokens novas; o mestre passa a ter N névoas para editar | Baixa |

Jogador não pode gravar em `maps` (só o mestre), então "a visão dinâmica de cada jogador grava as células" só funciona com o mestre como escritor (b) ou com o servidor calculando (c).

### 6.2. Recomendação

(a) nas fases F1 e F2, e (b) como opção ligável na F3 (`maps.fog_auto_reveal`, desligada por padrão). (c) e (d) ficam descartadas para uma mesa de amigos: o ganho (esconder tokens já vistos que saíram da luz) não paga duplicar a regra no banco.

Limite aceito e documentado no `ARCHITECTURE.md` e no `app/README.md`: na visão dinâmica, o que está em célula revelada pela névoa chega ao navegador do jogador; o tabuleiro esconde, o console não. Quem quer segredo forte para um monstro usa o que já existe: `visible_to_players = false` até a hora de aparecer (D10).

### 6.3. Como as camadas se combinam para o jogador (modo `dynamic`)

Para cada célula, em ordem:
1. `fog_enabled` e célula não revelada: preto, como hoje (nunca vista).
2. Percepção nenhuma (seção 7.3): com `fog_enabled`, memória (mapa escurecido a 80%, sem tokens dos outros; D12); com a névoa desligada, preto.
3. Percepção `gray`: mapa em tons de cinza e escurecido a 35%.
4. Percepção `dim`: mapa escurecido a 35%, com cor.
5. Percepção `bright`: mapa como está.

Tokens: o RLS entrega o que entrega hoje; o cliente ainda filtra pela névoa como hoje e, no modo dinâmico, mostra só os tokens que a visão vê (seção 7.4), os do próprio jogador e os aliados (D3). Token em célula `dim` aparece escurecido; em `gray`, em cinza.

No modo `manual` nada muda: a névoa é desenhada como hoje (com a nova camada SVG da F0, mesma aparência) e a luz e os sentidos não são calculados.

### 6.4. Compatibilidade com a névoa por área e o Undo

- `fogArea.ts` não muda. As ferramentas de pincel, retângulo, revelar tudo, esconder tudo e o Undo continuam editando `fog_revealed_cells`. No modo dinâmico elas definem até onde o jogador pode ver.
- Memória automática (F3, opção b): o hook do mestre só acrescenta células (função pura `revealCells` nova em `fogArea.ts`, mesma ordem estável), não grava enquanto o mestre pinta (`paintingRef`) ou arrasta um retângulo, e não mexe em `fogUndo`. Se o mestre desfizer, as células que o grupo vê agora voltam no próximo cálculo (é o esperado); as que ele escondeu e o grupo não vê ficam escondidas.
- Dois navegadores do mestre no mesmo mapa: a última gravação vence (já é assim hoje). Documentado.

### 6.5. Recarga de tokens

Nenhuma mudança: revelar névoa já gera `UPDATE` em `maps` e o jogador já recarrega os tokens (300 ms). Mudanças em luz e sentidos não mexem no RLS, então não recarregam.

## 7. Regras em funções puras

Todas em `app/src/lib/`, sem React nem Supabase, com Vitest.

### 7.1. `senses.ts`

```ts
export const SENSE_KEYS = ['darkvision', 'blindsight', 'tremorsense', 'truesight', 'devils_sight'] as const;
export type SenseKey = (typeof SENSE_KEYS)[number];
export type Senses = Record<SenseKey, number>; // pés; 0 = não tem
export const SENSE_MAX_FT = 1000;
export const SENSE_LABEL: Record<SenseKey, string>; // 'Darkvision', 'Blindsight', 'Tremorsense', 'Truesight', "Devil's Sight"
export const NO_SENSES: Senses;
export function parseSenses(raw: unknown): Senses;          // tolerante: ignora chaves desconhecidas e valores inválidos
export function sensesToJson(s: Senses): Partial<Senses>;   // só chaves > 0, na ordem de SENSE_KEYS
export function formatSenses(s: Senses): string;            // 'Darkvision 60 ft, Truesight 30 ft' ou ''
```

### 7.2. `vision.ts`: luz

```ts
export type AmbientLight = 'bright' | 'dim' | 'dark';
export type Footprint = { col: number; row: number; size: number }; // size inteiro >= 1
export type LightSource = Footprint & { kind: 'light' | 'darkness'; brightFt: number; dimFt: number };
export type LightGrid = { cols: number; rows: number; light: Uint8Array; magicalDark: Uint8Array }; // light: 0 escuro, 1 penumbra, 2 plena
export function rangeSquares(fp: Footprint, col: number, row: number): number;
export function computeLightGrid(a: { cols: number; rows: number; ambient: AmbientLight; sources: LightSource[];
  blocks?: (from: Footprint, col: number, row: number) => boolean }): LightGrid;
```

- Índice da célula: `row * cols + col`.
- Base: `bright` 2, `dim` 1, `dark` 0 em todas as células.
- Cada `light`: célula com `rangeSquares * 5 <= brightFt` sobe para 2; com `<= brightFt + dimFt` sobe para pelo menos 1. O maior vence.
- Cada `darkness`: célula com `rangeSquares * 5 <= brightFt` ganha `magicalDark = 1`. A luz da célula continua anotada, mas a escuridão mágica vence na visão (7.3).
- `blocks` (F3): a fonte não ilumina célula atrás de parede.

### 7.3. `vision.ts`: percepção

```ts
export const PERCEPTION = { none: 0, gray: 1, dim: 2, bright: 3 } as const;
export type Observer = Footprint & { senses: Senses; blinded: boolean; flying: boolean };
export type VisionTarget = Footprint & { id: string; invisible: boolean; ethereal: boolean; flying: boolean };
export type VisionResult = {
  cols: number; rows: number;
  perception: Uint8Array;            // melhor percepção de qualquer observador
  visibleIds: Set<string>;
  tint: Map<string, 1 | 2 | 3>;      // percepção com que cada alvo visto aparece
  tremorIds: Set<string>;            // localizados só por Tremorsense
};
export function perceptionAt(o: Observer, grid: LightGrid, col: number, row: number,
  sight?: (o: Observer, col: number, row: number) => boolean): number;
export function computeVision(a: { grid: LightGrid; observers: Observer[]; targets: VisionTarget[];
  sight?: (o: Observer, col: number, row: number) => boolean }): VisionResult;
```

`perceptionAt(o, c)`, com `d = rangeSquares(o, c) * 5`, `L = light[c]`, `M = magicalDark[c]`:
1. Se `sight` existe e devolve falso (parede no caminho, F3): 0. Nem Blindsight atravessa cobertura total. Exceção: células da própria pegada, sempre pelo menos `gray`.
2. `p = 0`.
3. Se não `o.blinded`:
   - Visão normal: se não `M`: `L = 2` dá 3, `L = 1` dá 2.
   - Darkvision: se não `M` e `d <= darkvision`: `L >= 1` dá 3, `L = 0` dá 1 (cinza).
   - Devil's Sight: se `d <= devils_sight`: 3.
   - Truesight: se `d <= truesight`: 3 (D4, opção a).
4. Blindsight (vale mesmo cego): se `d <= blindsight`: `max(p, 1)` (D5, opção a).
5. Células da própria pegada: `max(p, 1)` (a criatura sabe onde está).
6. Resultado: o maior valor. Sentido com alcance 0 não conta.

`computeVision`:
- `perception[c]` = maior `perceptionAt` entre os observadores. Sem observadores, tudo 0.
- Alvo visto por `o` se alguma célula `c` da pegada tem `perceptionAt(o, c) >= 1` e:
  - se `invisible`: `o` não cego com `d(c) <= truesight`, ou `d(c) <= blindsight`;
  - se `ethereal`: `o` não cego com `d(c) <= truesight`.
- `tint[id]` = maior `perceptionAt` entre as células e observadores que veem o alvo.
- Tremorsense: alvo não visto, não `flying`, não `ethereal`, observador não `flying`, com a menor `d` da pegada `<= tremorsense` entra em `tremorIds`. Não depende de luz, de cegueira nem de paredes [I].
- Alvos que são os próprios observadores não entram no cálculo de alvo (o chamador sempre os mostra).

### 7.4. `visionInputs.ts`: da linha do banco para a regra

```ts
export function footprintOf(t: { grid_col: number; grid_row: number; size_cells: number }): Footprint; // size = max(1, ceil(size_cells))
export function observersFor(tokens: TokenRow[], viewerUserId: string, blindedTokenIds: ReadonlySet<string>): Observer[];
export function targetsFrom(tokens: TokenRow[]): VisionTarget[];
export function lightSourcesFrom(tokens: TokenRow[], lights: MapLightRow[]): LightSource[];
export function tokensVisibleAsPlayer(map: MapRow, tokens: TokenRow[], viewerUserId: string): TokenRow[]; // emula o RLS: dono, ou visível e célula do canto revelada
export function playerTokenView(a: { map: MapRow; tokens: TokenRow[]; viewerUserId: string; vision: VisionResult | null }):
  { id: string; mode: 'normal' | 'dim' | 'gray' | 'ally-unseen' | 'tremor' }[];
```

- Observadores: tokens com `owner_user_id === viewerUserId` (D2, opção a). `blinded` vem da condição `blinded` do combatente desse token no encontro ativo (F2); sem encontro, falso.
- Aliados: tokens com `owner_user_id` não nulo e diferente do viewer aparecem sempre; fora da visão, em modo `ally-unseen` (contorno tracejado, sem escurecer) (D3, opção a).
- `tremor`: desenhado como um anel pulsante sem rótulo nem imagem, porque o Tremorsense localiza, não identifica.

### 7.5. `visionRender.ts`: desenho

```ts
export function runsPath(levels: Uint8Array, cols: number, rows: number, match: (v: number, i: number) => boolean,
  cell: { size: number; offsetX: number; offsetY: number }): string;
```

Junta células vizinhas da mesma linha que casam em retângulos (`M x y h w v s h -w Z`). Um mapa 55x37 vira no pior caso alguns milhares de comandos numa única `path`, em vez de 2035 elementos.

## 8. Desenho e desempenho

Uma camada só, `VisionLayer.tsx`, um `<svg>` absoluto do tamanho nativo do mapa dentro do elemento que já recebe `translate` e `scale` (zoom e pan não recalculam nada). Ordem no `Board`: imagem, grade, `VisionLayer`, tokens, sobreposições de ferramenta. Ficar abaixo dos tokens mantém os botões dos tokens intactos; o tom do token na penumbra e no cinza vem de um filtro CSS no próprio `TokenView` (`brightness(0.65)` e `grayscale(1) brightness(0.65)`).

Dentro do `svg`, cada nível é uma `path` gerada por `runsPath`:
- `black`: `fill="black"` (nunca vista ou sem percepção sem névoa).
- `memory`: `fill="black" fill-opacity="0.8"`.
- `gray`: uma `path` com `fill="#808080"` e `style="mix-blend-mode: saturation"` (tira a cor do mapa por baixo) e outra com `fill-opacity="0.35"`.
- `dim`: `fill="black" fill-opacity="0.35"`.
- Mestre no modo dinâmico, com `Show lighting` ligado: escuro a 0,5, penumbra a 0,25, escuridão mágica em roxo a 0,35; sem a camada do jogador.
- Névoa no modo manual: a mesma camada com `black` (jogador) ou `black` a 0,55 (mestre), substituindo as `div` por célula.

O elemento do tabuleiro já cria um contexto de empilhamento (`transform`), então o `mix-blend-mode` mistura só com a imagem e a grade do mapa.

Cálculo: `computeLightGrid` e `computeVision` rodam num `useMemo` do `MapTable` sobre tokens, luzes, mapa e grade. Sem paredes, o custo é células x (fontes + observadores): num 55x37 com 40 tokens, 20 luzes e 5 observadores, cerca de 100 mil operações, menos de 2 ms. Com paredes (F3), a linha de visão por observador é guardada por posição do observador e só refeita quando ele se move. Metas, medidas na F0 e repetidas na F3: montar a camada em menos de 4 ms (mediana) e arrastar um token a 60 quadros por segundo no Chrome com CPU 4x mais lenta. Se a F0 falhar nas metas, a entrega para e o coordenador decide canvas (é a decisão do roteiro 5.7, tomada aqui por SVG no DOM).

## 9. Interface

Textos em inglês, como o resto do app.

Ficha, edição: seção nova `Senses` depois de `Combat` (`SensesSection.tsx`), com cinco campos numéricos `Darkvision (ft)`, `Blindsight (ft)`, `Tremorsense (ft)`, `Truesight (ft)`, `Devil's Sight (ft)` (0 a 1000, passo 5) e a dica `Final values. Use the largest range from species, class, feats, spells and items.`

Ficha, modo de jogo: no `CombatBlock`, ao lado de `Speed`, `Senses <formatSenses>` quando houver algum.

Mapa, configurações do mestre (`MapSettingsForm`): `Vision: Manual | Dynamic` e `Ambient light: Bright | Dim | Dark`.

Tabuleiro, mestre:
- Barra: `View as: DM | <rótulo do token de cada jogador>` (só no modo dinâmico; opções a partir dos donos de tokens do mapa, sem consulta nova) e `Show lighting`.
- `Lights` (F2) abre o `LightsPanel` na coluna lateral: presets `Candle`, `Torch`, `Lantern`, `Light spell`, `Daylight`, `Darkness`, e `Custom` com plena, penumbra e raio; `Place light` usa o mesmo `placement` do montador; lista das luzes do mapa com `Remove`. No tabuleiro, um ícone pequeno em cada fonte, só para o mestre.
- `TokenVisionPanel` (coluna lateral, token selecionado): `Character` (ligar ou trocar a ficha do token, só mestre; F1), sentidos mostrados com a origem (`From sheet`, `From compendium`, `Custom`), edição dos sentidos só para token sem ficha; F2: luz (presets e `Off`), `Invisible`, `Ethereal`, `Flying`.
- Paredes (F3): ferramenta `Walls` desenha segmentos entre cantos de célula, `Door` alterna aberta e fechada com clique, `Undo` do último segmento.

Tabuleiro, jogador (modo dinâmico): a camada da seção 6.3, tokens conforme a visão, anel de Tremorsense, e no próprio token uma dica no `title` com os sentidos (`Darkvision 60 ft`). F2: o dono liga e desliga a luz e o `Flying` do próprio token destravado pelo `TokenVisionPanel` (D6).

## 10. Componentes

| Unidade | Onde | Responsabilidade |
|---|---|---|
| `SENSE_KEYS`, `parseSenses`, `sensesToJson`, `formatSenses` | `app/src/lib/senses.ts` | Formato dos sentidos. Puras |
| `rangeSquares`, `computeLightGrid`, `perceptionAt`, `computeVision` | `app/src/lib/vision.ts` | Seção 7.2 e 7.3. Puras |
| `footprintOf`, `observersFor`, `targetsFrom`, `lightSourcesFrom`, `tokensVisibleAsPlayer`, `playerTokenView` | `app/src/lib/visionInputs.ts` | Seção 7.4. Puras |
| `runsPath` | `app/src/lib/visionRender.ts` | Seção 7.5. Pura |
| `segmentBlocks`, `makeSightTest` | `app/src/lib/visionWalls.ts` (F3) | Linha de visão por paredes. Puras |
| `revealCells` | `app/src/lib/fogArea.ts` (F3) | Acrescenta células na ordem estável |
| `VisionLayer` | `app/src/components/vtt/VisionLayer.tsx` | A camada SVG |
| `useMapLights`, `useMapWalls` | `app/src/lib/` (F2, F3) | Carga e tempo real de luzes e paredes |
| `useAutoReveal` | `app/src/lib/useAutoReveal.ts` (F3) | Memória automática no cliente do mestre |
| `LightsPanel`, `TokenVisionPanel` | `app/src/components/vtt/vision/` | Ferramentas do mestre e do dono |
| `SensesSection` | `app/src/components/character/edit/` | Edição dos sentidos |
| `Board`, `MapTable`, `TokenView`, `MapSettingsForm`, `CombatBlock`, `useBoardSync` | existentes | Ligação |

`Board.tsx` tem 961 linhas. Pelo princípio 5 do roteiro, a visão entra em componentes novos (`VisionLayer`, painéis) e o `Board` só recebe props; o cálculo fica no `MapTable`.

## 11. Fases entregáveis

Cada fase é um PR que vai para produção sozinho.

| Fase | Entrega | Migração | Depende de |
|---|---|---|---|
| F0. Protótipo de desempenho | `visionRender.ts`, `VisionLayer` desenhando a névoa manual (mesma aparência, sem `div` por célula), medida no navegador; decisão SVG ou canvas | nenhuma | nada |
| F1. MVP | `characters.senses`, `tokens.senses` com gatilhos, `maps.ambient_light` e `vision_mode`; `senses.ts`, `vision.ts` (luz ambiente, todos os sentidos sem fontes de luz), `visionInputs.ts`; seção `Senses` na ficha e no modo de jogo; ligar token existente a ficha; modo dinâmico com raio dos sentidos e luz ambiente; `View as` | F1 | F0 |
| F2. Luz, escuridão mágica, invisível | `map_lights`, luz no token, `invisible`, `ethereal`, `flying`, proteção do token revista (D6); presets; Tremorsense; cego pelo combate; `Show lighting` | F2 | F1 |
| F3. Paredes e memória | `map_walls`, portas, linha de visão para visão, luz e Blindsight; `fog_auto_reveal` e `useAutoReveal`; D8 se aprovada | F3 | F2 |

## 12. Erros e testes

Erros, junto do controle:
- Gravar sentidos, luz ou paredes falha: valor volta e `Could not save. Try again.`
- Sentido fora de 0 a 1000 no formulário: `Senses must be between 0 and 1000 ft.` e nada é gravado.
- Imagem do mapa ainda sem tamanho: a camada não desenha (como a névoa hoje).

Testes unitários (Vitest):
- `vision.test.ts`, casos obrigatórios:
  - Darkvision 60, ambiente escuro, observador em (0,0): célula a 55 pés (11,0) cinza; a 60 pés (12,0) cinza; a 65 pés (13,0) nenhuma.
  - Penumbra dentro do alcance do Darkvision vira plena com cor (3); fora do alcance continua penumbra (2).
  - Escuridão mágica: Darkvision não vê (0); Truesight no alcance vê (3); Blindsight no alcance percebe (1); Devil's Sight vê (3); luz de tocha não a ilumina.
  - Invisível: não visto com visão normal em luz plena; visto por Truesight no alcance e por Blindsight no alcance; não visto por Truesight fora do alcance; Truesight não vale se o observador está cego, Blindsight vale.
  - Etéreo: só Truesight no alcance.
  - Tremorsense: alvo no chão no alcance vira `tremor` sem ser visto; voador fora; observador voando não sente; fora do alcance nada.
  - Alvo iluminado por tocha a 300 pés visto por observador sem sentidos no escuro (sem alcance máximo).
  - União de dois observadores: cada um vê um lado, a percepção final tem os dois; o maior vence numa célula comum; os alcances não se somam (Darkvision 60 e Truesight 30 não dão 90).
  - Token Large (size 2) mede da borda: Darkvision 60 em (0,0) vê cinza em (13,0) e nada em (14,0).
  - Alvo grande visto por qualquer célula da pegada; Tiny conta como uma célula.
  - Luz: tocha (20/20) em (5,5): (5,5) e (9,5) plenas, (10,5) e (13,5) penumbra, (14,5) escura; duas fontes, a maior vence; ambiente `dim` com tocha.
  - Cego: só Blindsight e Tremorsense; a própria pegada sempre ao menos cinza.
- `senses.test.ts`, `visionInputs.test.ts`, `visionRender.test.ts`, `visionWalls.test.ts` (F3), `fogArea.test.ts` (`revealCells`).
- Teste de tempo (`vision.bench.ts`, `npx vitest bench`, fora do CI): 55x37, 40 tokens, 20 luzes, 5 observadores, com e sem 100 paredes.

Banco (pgTAP, detalhado no plano): `senses_is_valid` e os `check`; cópia dos sentidos no insert e no update de `character_id` e `monster_slug`; propagação da ficha para todos os tokens ligados quando o dono muda a ficha; jogador não grava `tokens.senses` direto; aliado lê `tokens.senses` mas não a ficha; mestre sobrescreve; padrões `manual` e `bright`; `map_lights` e `map_walls` com RLS, `check`, campanha copiada e publicação; proteção do token revista (dono muda luz e voo, não `invisible`, `ethereal`, `senses`); funções de gatilho sem `execute` para clientes.

Navegador: mestre e dois jogadores (humano e anão) num mapa escuro, conferindo as linhas de aceite do plano.

## 13. Riscos

| Risco | Mitigação |
|---|---|
| Achar que a visão dinâmica protege dados | Seção 6 e texto no `ARCHITECTURE.md`; segredo forte continua sendo `visible_to_players` |
| Gatilho SECURITY DEFINER em `characters` escrevendo em `tokens` | Corpo mínimo (só `senses`), mesma campanha, `search_path` fixo, sem parâmetro do cliente, pgTAP; revisão do Opus |
| Gatilho de cópia quebra o arraste do jogador ou é bloqueado pela proteção | Só dispara em `character_id` e `monster_slug`, que o jogador não pode mudar; pgTAP de arraste depois da migração |
| Desempenho no tablet | F0 antes de tudo, com metas e decisão de parada |
| `mix-blend-mode` diferente entre navegadores | Verificado no Chrome e no Safari do iPad na F0; se falhar, o cinza vira só escurecimento e o resto continua |
| `Board.tsx` crescendo | Camada e painéis em arquivos novos; `Board` só recebe props |
| Interpretações [I] do SRD | Cada uma é decisão explícita (D4, D5, D8) e fica num só lugar (`perceptionAt`) |
| Mestre esquecer de ligar token a ficha | `TokenVisionPanel` mostra `No character linked` em token de jogador sem ficha; o modo dinâmico desenha esse token com visão normal |
| Migração aplicada direto em produção | Stack local; produção só pelo coordenador, com autorização do dono, uma migração por vez |

## 14. Decisões que dependem do dono do projeto

**Resolvido em 2026-12-01: o dono aceitou todas as recomendações (D1 a D13).** A coluna Recomendação vale como decisão. A F1 pode começar depois da F0.

| # | Decisão | Opções | Recomendação |
|---|---|---|---|
| D1 | Névoa no banco e visão no cliente | (a) visão só visual; (b) cliente do mestre grava a memória; (c) visão no servidor; (d) névoa por jogador | (a) em F1 e F2, (b) opcional na F3 |
| D2 | Visão do grupo | (a) cada jogador vê só pelos próprios tokens; (b) visão compartilhada do grupo | (a), é o que a ficha de cada um permite |
| D3 | Aliados fora da visão | (a) sempre aparecem, com contorno tracejado; (b) seguem a regra e somem no escuro | (a) |
| D4 | Truesight no escuro | (a) tudo no alcance como luz plena; (b) escuridão como plena e penumbra continua penumbra | (a): o SRD não diz, e (b) mostra a escuridão melhor que a penumbra |
| D5 | Desenho do Blindsight | (a) cinza (percebe sem cor); (b) como luz plena | (a) |
| D6 | Quem liga a luz e o voo do próprio token | (a) só o mestre; (b) o dono do token destravado também (proteção do token revista) | (b) |
| D7 | Padrão de mapas novos | (a) `manual` e `bright`, o mestre liga; (b) `dynamic` e `dark` | (a) |
| D8 | Escuridão mágica tapa a visão do que está atrás | (a) não, só a área dentro; (b) sim, como parede para quem não tem Truesight, Devil's Sight ou Blindsight (F3) | (a) em F2; decidir (b) na F3 |
| D9 | Medida de distância | (a) quadrados do SRD 5.2 (diagonal 1, Chebyshev); (b) 5-10-5 | (a), igual ao resto do app |
| D10 | Monstro invisível e a API | (a) aceitar que a linha chega ao cliente; (b) usar `visible_to_players = false` sempre que for invisível | (a), com (b) quando o segredo importar |
| D11 | Sentidos do monstro na linha do token | (a) aceitar (como o `monster_slug`); (b) só o mestre lê | (a) |
| D12 | Área revelada e fora da visão | (a) memória: mapa escurecido sem tokens; (b) preto | (a) |
| D13 | Quem abre portas (F3) | (a) só o mestre; (b) jogador adjacente também | (a) |

## 15. Produção

- Três migrações (F1, F2, F3), cada uma num arquivo, aplicadas pelo coordenador com autorização do dono, só depois de passar na stack local. Todas aditivas: o site antigo continua funcionando com elas, e os mapas existentes ficam em `manual`.
- Depois de cada uma, rodar o linter de segurança e conferir `search_path` nas funções novas.
- Tokens existentes de monstro e de personagem ficam com `senses = '{}'`. A migração F1 preenche uma vez, por `update`, os tokens com `character_id` ou `monster_slug` (o gatilho faz a cópia), e as fichas começam vazias: cada jogador preenche os sentidos.

## 16. Fica para quem constrói

- Cores e opacidades exatas, desde que legíveis no tema escuro e com o cinza distinguível da penumbra.
- Ícones das luzes e do anel de Tremorsense.
- Divisão fina dos painéis.
