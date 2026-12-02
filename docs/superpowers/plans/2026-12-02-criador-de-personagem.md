# Criador de personagem: plano e passagem de bastão

Data: 2026-12-02. Estado: em andamento. Este arquivo é a referência para quem assumir o trabalho. Atualize a seção 2 (estado) a cada PR mesclado ou aberto.

Roteiro de origem: subprojeto 5.5 em `docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md`. Depende da ficha inteligente (5.2), que já existe.

## 1. Pedido do dono e regras de trabalho

Pedido: um criador de personagens muito intuitivo, passo a passo, com **ilustrações e ícones desenhados por nós, em estilo próprio** (SVG, sem arte de livros comerciais). O dono pediu foco na implementação das funções antes da parte visual.

Regras que o dono deu para esta fase:

- Trabalhar sem parar e sem pedir autorização. Só parar se o dono pedir.
- Salvar o progresso em commits e pushes pequenos, para não perder trabalho por limite de uso.
- Pode abrir vários PRs. Cada PR deve ser pequeno e ter um assunto só.
- Não executar nada depois das 8:15 da manhã no horário do dono (UTC-3), ou seja, depois de 11:15 UTC de 2026-12-02. Conferir `date -u` antes de agir.
- Preferências de texto do dono: nunca usar travessão longo (usar "-"), e evitar muita informação entre parênteses, preferindo conectores.

Convenções do projeto (valem sempre, estão em `app/README.md` e `ARCHITECTURE.md`):

- Textos da interface em inglês. Documentação em português, exceto `app/README.md`.
- Regras de D&D são funções puras em `app/src/lib/`, com teste Vitest escrito antes do código.
- O banco é a autoridade (RLS). Nunca editar migração existente. Nenhuma migração vai à produção por bot; criar arquivo novo e deixar para o dono.
- Cores: `ember` só para o que é exclusivo do mestre. `teal` para o que todos veem e a ação primária. Usar só tokens (`ink`, `slate`, `bone`, `mist`, `line`, `teal`, `fog`, `glow`).
- Painéis usam `.panel` e `.panel-bar` (nunca a receita `rounded-md border border-line bg-slate` à mão). Entradas de lista clicáveis usam `.row-link`.
- Antes de escrever código React ou Next, ler o guia em `app/node_modules/next/dist/docs/` (exigência do `app/AGENTS.md`). Rodar `npm ci` em `app/` antes de tudo.
- Verificação mínima antes de cada push: `npm run typecheck` e `npx vitest run` em `app/`.

Armadilhas do ambiente (aprendidas):

- `gh pr ...` e GraphQL são bloqueados. Abrir PR com `gh api repos/ferdnandoc/dnd/pulls -f title=... -f head=... -f base=main -f body=...`.
- Force-push é negado. Se a branch remota tiver histórico antigo já mesclado, fazer `git fetch` da branch, `git merge` e resolver pegando a versão da `main`.
- Depois de abrir um PR, assinar com `subscribe_pr_activity`. O CI roda `test` e o preview da Vercel.
- Screenshots: Playwright já vem instalado. Páginas autenticadas não renderizam sem Supabase, então conferir o CSS numa maquete HTML estática com o CSS real do dev server.

## 2. Estado

| Item | PR | Estado |
|---|---|---|
| Identidade "luz na névoa" nas páginas de entrada (login, welcome, campanhas, campanha) | #34 | Mesclado |
| Painéis refeitos como `.panel` e `.panel-bar` em 33 arquivos | #35 | Mesclado |
| Regras do criador como funções puras (`app/src/lib/creator/`, 52 testes) | #37 | Aberto, CI verde |
| Dados do SRD 5.2 de classes, subclasses, espécies, antecedentes e talentos (`seed-data/*.json` e conversor) | #39 | Aberto |
| Ilustrações e ícones em SVG (`app/src/components/brand/art/`), empilhado sobre #39 | #41 | Aberto |
| Tela do criador e gravação da ficha e dos itens (`/campaigns/[id]/characters/new`), empilhado sobre #41 e #37 | #42 | Aberto, falta teste visual com Supabase real |
| Este documento | #38 | Aberto |
| Magias e espaços iniciais, subida de nível | - | Não iniciado |

Ordem de merge: #37, #39, #41, #42 (cada um depende do anterior). Os dados do SRD só chegam ao banco quando alguém roda o seed; sem isso a tela mostra um aviso de compendium vazio.

### 2.1. O que o PR #37 entrega

`app/src/lib/creator/`, regras 5.5e (2024), tudo puro:

- `abilities.ts`: array padrão (15, 14, 13, 12, 10, 8), compra de pontos (27 pontos, 8 a 15, `canRaise`, `canLower`, `pointBuyCost`), 4d6 descartando o menor (`rollAbilityScore(rng)`, usa o `Rng` de `lib/combat.ts`), `validatePool` para array padrão e rolagem, bônus do antecedente (`BonusPlan`: `two-one` ou `one-each`, teto 20).
- `build.ts`: tipos `ClassRef`, `BackgroundRef`, `SpeciesRef`, `CreatorDraft`. `buildCharacter(draft, {cls, bg, species})` devolve `{ok, character, items, goldGp}` ou `{ok:false, errors}`. `character` usa só colunas já existentes de `characters`. `validateSkillChoices` (perícias da classe não repetem as do antecedente) e `hitPointsAtFirstLevel`.
- `steps.ts`: `CREATOR_STEPS` (species, background, class, abilities, skills, equipment, name), `isStepAvailable`, `isStepComplete`, `getStepStates`, `nextStep`, `canFinish`, `applyChoice` (limpa o que dependia de uma escolha trocada) e `emptyDraft`.

## 3. Dados do SRD 5.2 (próximo passo)

O compêndio já tem os esquemas de `class`, `subclass`, `species`, `background` e `feat` (`app/src/lib/compendium/schemas/`), mas o seed (`app/supabase/seed-data/`) só tem monstros, magias e itens. O teste `app/src/lib/compendium/seed.test.ts` já valida qualquer arquivo `<categoria>.json` colocado ali, incluindo as referências (slug de item em equipamento inicial precisa existir em `items.json`, talento de origem precisa existir em `feat.json`).

Fonte: API pública do Open5e, documento `srd-2024` (SRD 5.2, CC-BY-4.0). Endpoints, todos com `?document__key=srd-2024&limit=100`:

- `https://api.open5e.com/v2/classes/` devolve 12 classes e 12 subclasses misturadas (`subclass_of` não nulo marca a subclasse). Cada classe tem `features` com `feature_type`. A característica `CORE_TRAITS_TABLE` ("Core Fighter Traits") traz uma tabela em Markdown com atributo principal, dado de vida, salvaguardas, perícias, armas, armaduras e equipamento inicial. É dela que sai quase tudo. `gained_at` dá os níveis de cada característica. `caster_type` indica conjuração.
- `https://api.open5e.com/v2/species/` (9 espécies), `/v2/backgrounds/` (4) e `/v2/feats/` (17).

Decisões:

- O conversor é um script Python que lê a API e escreve os arquivos de seed. Ele fica em `app/supabase/seed-data/tools/` junto com a explicação de como rodar, para ser reproduzível.
- Nomes de item do equipamento são mapeados para slugs de `items.json` (ex.: "Chain Mail" vira `srd_chain-mail`, "8 Javelins" vira `srd_javelin` com quantidade 8). O que não existir em `items.json` é listado no relatório do script e deixado de fora do equipamento estruturado, nunca inventado.
- Só conteúdo SRD entra no repositório. O pacote é `srd-5-2-1` (ver `ALLOWED_PACKS` no teste de seed).
- Importar para o banco é passo do dono, pelo painel `/admin/compendium`. Bots não aplicam nada em produção.

## 4. Tela do criador

Rota nova dentro da campanha, por exemplo `app/src/app/campaigns/[id]/characters/new/page.tsx`, substituindo o formulário de uma linha de `CreateCharacterForm` como caminho principal (o formulário simples continua existindo para o mestre criar uma ficha vazia).

- Um assistente com os sete passos de `CREATOR_STEPS`. A tela só reflete `lib/creator/steps.ts`: nada de regra dentro de componente.
- Cada escolha é um cartão grande com ilustração, nome e uma frase de resumo (`summary` do compêndio). Detalhes completos abrem ao lado, em Markdown seguro (`CompendiumMarkdown`).
- Atributos: três modos (compra de pontos, array padrão, rolagem). Mostrar o modificador e o custo ao vivo, e o resultado final com o bônus do antecedente.
- Última etapa: revisão com a ficha pronta e o botão que grava. Erros vêm da lista de `buildCharacter`, nunca de `error.message`.
- Estilo: a identidade "luz na névoa" (grade, células acesas, `TokenMark`, `.panel`). Um único momento marcante, o resto quieto.
- Acessibilidade: alvo de toque de 44 px, foco visível, `prefers-reduced-motion` respeitado.

## 5. Gravação

Cliente do navegador, como `CreateCharacterForm` faz hoje: gerar o `id` no cliente (`crypto.randomUUID()`), inserir em `characters` (a RLS bloqueia `RETURNING`), depois inserir as linhas de `character_items`. `owner_user_id` é o próprio jogador, ou nulo quando o mestre cria sem dono. Depois abrir a ficha em `?edit=1`. Se o segundo insert falhar, avisar com `describeFailureNow` e deixar a ficha criada editável, sem apagar nada.

Espaços de magia e magias iniciais ficam para depois (tabelas `character_spell_slots` e `character_spells`, funções `set_spell_slot_max`).

## 6. Ilustrações e ícones

Estilo próprio, em SVG, desenhados no código, sem imagem raster e sem arte de terceiros. Direção: formas geométricas sobre a grade, a mesma linguagem do logo (d20 com uma face acesa), cores só dos tokens, um tom `glow` para a parte "iluminada". Um componente por conjunto em `app/src/components/brand/art/`, com um mapa slug para ilustração e um desenho padrão quando o slug não tiver arte (importações do dono). Cobrir as 12 classes, as 9 espécies e os 4 antecedentes do SRD, mais os ícones dos seis atributos e dos passos.

## 7. Ordem sugerida dos PRs

1. Regras do criador (#37).
2. Conversor e seed das classes, subclasses, espécies, antecedentes e talentos.
3. Ícones e ilustrações em SVG.
4. Tela do criador com gravação.
5. Magias e espaços iniciais, subida de nível (próximo subprojeto).

## 8. Perguntas em aberto

Nenhuma bloqueia. Escolhas feitas por conta do bot e que o dono pode corrigir: regras 2024 em vez de 2014, equipamento inicial pelas opções A/B/C do SRD, ouro como texto em `characters.equipment` (não há coluna de ouro).
