# Roteiro consolidado

Data: 2026-12-03, refeito depois do pedido "comece pelo básico e melhore quando todos os sistemas estiverem online".
Substitui a versão anterior deste arquivo, a ordem de `specs/2026-12-01-ideias-paridade-roll20-dndbeyond.md` e a seção 5 de `specs/2026-11-12-vtt-roadmap-design.md`. Os planos antigos continuam valendo para o que já foi feito.

## 1. Como o plano funciona agora

Duas fases, nesta ordem.

- Fase 1, o básico: cada sistema ganha o mínimo que funciona de ponta a ponta, sem enfeite. O objetivo é todos os sistemas estarem online e usáveis numa mesa real.
- Fase 2, melhorias: só começa quando a porta de saída da fase 1 estiver cumprida. Aí cada sistema é melhorado com os itens de paridade com Roll20 e D&D Beyond.

Porta de saída da fase 1, todos estes sistemas online em produção e testados por uma sessão de jogo de verdade:
1. Acesso: login Google, convite do admin, campanha, jogadores.
2. Compêndio: busca, filtros, livros importados.
3. Personagem: criar, ficha, descanso, magias, ataques, subir de nível.
4. Mesa: tabuleiro, tokens, névoa, régua, ping, presença, mapas em imagem e vídeo.
5. Combate: iniciativa, ataque contra alvo, condições, concentração.
6. Visão: modo manual e modo dinâmico.
7. Mestre: encontros, orçamento, diário, tabelas.

## 2. Regras de trabalho

- Um PR por ferramenta, com teste. Lógica pura em `app/src/lib/`, o banco é a autoridade.
- Nunca fazer merge sem o usuário pedir. Salvar e documentar tudo para os outros bots.
- Repositório privado por causa do conteúdo com direitos autorais. Sem segredos no código.
- Realtime: um canal por escopo. `postgres_changes` para estado salvo, `broadcast` e `presence` para o efêmero.
- Convite: continua só pelo admin do site, decidido pelo dono. Sem link público.
- Sem copiar texto ou arte da Roll20 ou do D&D Beyond, só a ideia do recurso.
- Norma de aventuras (decidida pelo dono em 2026-12-04): toda vez que uma aventura nova for instalada ou atualizada, (1) os tokens de monstro embutidos que ainda não existem no bestiário entram em `app/public/monster-tokens/<slug>.webp` e em `monsterTokenSlugs.json` (arte de 256x256 webp, nome pelo slug sem prefixo do pacote), e (2) o pacote `.dndmod` ou `.zip` é enviado à biblioteca em `/admin/adventures`, para outros mestres poderem instalar. Por enquanto é feito à mão, a cada aventura. A versão automática no instalador (copiar arte e publicar na biblioteca) é item futuro: precisa de migração, regras de armazenamento e autorização do dono.

## 3. Onde estamos

Em produção:
- Dados e chat, ficha inteligente, combate, visão dinâmica, movimento com aprovação.
- Compêndio único com SRD, 5e e 5.5e, 4501 registros de livros, tokens de monstro vinculados (18 ainda sem monstro, lista em `app/supabase/seed-data/books/CORRECOES.md`).
- Acesso por convite com login Google e admin do site.
- Criador de personagem em `/characters/new`, hospedagem na Vercel.

Entregue nesta rodada, nas PRs 62 a 64:
- Mesa ao vivo: régua 5-10-5, gabaritos de área, ping, presença, mapas em vídeo.
- Ficha: descansos e dados de vida, concentração, subir de nível, conjurar com um clique, ataque mais dano em um clique.
- Mestre: orçamento de encontro e diário com handouts, notas e tabelas roláveis.
- Névoa: ferramenta Circle, que revela ou oculta um disco por raio no modo manual.
- Macros: tradutor puro de macros Roll20 (`lib/roll20Macro.ts`).
- Documentos de desenho: magia com alvo, mods e macros, paridade com Roll20 e D&D Beyond.

## 4. Fase 1: o básico

Cada item é o mínimo para o sistema contar como online. Nada de ângulo, efeitos ou automação extra aqui.

### 1.1 Acesso e compêndio
- Rodar os testes pgTAP de visibilidade `dms`, de convite e de admin.
- Confirmar o domínio final de produção e as variáveis de ambiente na Vercel.
- Resolver os 18 tokens sem monstro e os defeitos de texto vindos do 5etools.

### 1.2 Personagem
- Criador: já é um passo a passo completo (`components/creator/CharacterCreator.tsx`: espécie, antecedente, classe, atributos, perícias, magias, equipamento, detalhes, revisão) e já mostra o talento de origem. O formulário simples de `CreateCharacterForm.tsx` é só o atalho da página da campanha. Lacunas em relação ao D&D Beyond: escolha por cartões com descrição curta e atributo principal, botão de sortear em cada passo e nomes sugeridos. Referência: capturas do D&D Beyond.
- Ficha com filtros de ações por tipo (ataque, ação, ação bônus, reação, uso limitado) e tabela única com acerto e dano clicáveis.
- Ficha com defesas, condições e inspiração heroica no topo.
- Espaços de magia e características por nível a partir das tabelas de classe, no lugar do preenchimento manual.
- Conferir se as rolagens da ficha entram no log da mesa.

### 1.3 Mesa
- Teste de uso real das ferramentas novas: régua, gabaritos, ping, presença, vídeo e Circle.
- Rotação do token, com atalho e alça, só o giro visual.
- Seleção múltipla, copiar e colar, desfazer de movimento.
- Paredes e portas simples, sem luz ainda, só bloqueando movimento e visão no modo dinâmico. Lógica em `lib/walls.ts`.

### 1.4 Combate
- Magia com alvo, versão mínima: magia de ataque e magia de salvaguarda contra um alvo escolhido, dano aplicado pelo mestre. Desenho em `specs/2026-12-03-combate-magia-alvo-design.md`, aguardando as cinco decisões do dono antes da migração.
- Condições aplicadas ao alvo e removidas pelo mestre.

### 1.5 Visão
- Regra decidida pelo dono: o mestre pode revelar a névoa em células (cubo ou círculo), mas o personagem só enxerga em raio. O modo dinâmico já faz isso: células rereveladas viram memória escurecida e a área vista agora é um círculo de luz ou sentido. Falta só conferir em mapa real com a névoa ligada.
- Decidir se mapas novos nascem no modo dinâmico. Hoje o padrão é manual, onde não existe raio de visão do personagem.

### 1.6 Mestre
- Teste pgTAP das tabelas `campaign_journal` e `campaign_roll_tables`.
- Conferir a tabela de XP de encontro contra o SRD 5.2.

### 1.7 Macros
- Tela de importar e salvar macros, usando o tradutor já pronto. Nada de executar código de terceiros.

## 5. Fase 2: melhorias, depois da porta de saída

Ordem proposta, ajustável com o dono. Detalhes de cada recurso em `specs/2026-12-03-paridade-roll20-vtt.md`.

### 2.1 Visão avançada
- Campo de visão em graus, direção da visão (0 cima, 90 direita, 180 baixo, 270 esquerda), cor de tom da visão noturna e nitidez.
- Luz direcional, portas com luz, paredes de janela.
- Janela (pedido do dono, 2026-12-04): parede que os dois lados enxergam através, mas que não pode ser atravessada pelo movimento. Tapa o movimento e o alcance de Blindsight (cobertura total), não tapa visão nem luz. Estende `map_walls` com um tipo `window` se o PR de paredes ainda não o tiver; sem mudança de permissão. Ordem decidida pelo dono em 2026-12-04: estes dois itens ficam para o final da implementação, depois que tudo estiver funcionando.
- Diferença de altura (pedido do dono, 2026-12-04): quem está em cima enxerga quem está embaixo, mas quem está embaixo não enxerga quem está em cima. Desenho a decidir: altura por token e por região do mapa (ex.: plataforma, penhasco, telhado) e regra de visão assimétrica no cálculo do cliente (`vision.ts`), mantendo a névoa manual como única fonte da RLS (decisão D1). Perguntas abertas: altura em níveis inteiros ou em pés; se o token voador conta como em cima; se quem está embaixo ainda enxerga a borda da região. Ordem decidida pelo dono em 2026-12-04: estes dois itens ficam para o final da implementação, depois que tudo estiver funcionando.
- Colunas novas em tokens: `vision_angle`, `vision_dir`, `night_tint`.

### 2.2 Automação de magia e combate
- Áreas escolhendo alvos pelos gabaritos da régua.
- Salvaguarda de cada alvo contra a CD, metade do dano no sucesso.
- Duração de condição em rodadas, concentração de monstros e alvos.

### 2.3 Mods e macros da Roll20
- Mods viram recursos nativos, um por vez, sem rodar JavaScript de terceiros: TokenMod, GroupInitiative, HealthColors, GroupCheck e TokenNameNumber. A ordem final depende de quais mods o dono usa.
- Macros com execução guiada, `?{}` como formulário e `@{target|...}` como escolha de alvo.
- Desenho em `specs/2026-12-03-mods-e-macros-roll20-design.md`.

### 2.4 Criador e ficha melhores
- QuickBuilder com padrões por classe e criação sem conta para salvar depois.
- Copiar personagem para outra campanha, ligado ou desligado do original.
- Ilustrações do criador.

### 2.5 Encontros prontos
- Encontros prontos no `EncounterBuilder`, no estilo dos drops semanais, ligados direto ao mapa.

### 2.6 Mapas e efeitos
- Pastas de mapas, faixa de mapa ativo, primeiro plano, efeitos, névoa em polígono, desenho livre e trilha sonora.
- Kit de segurança da mesa.
- Vídeo grande: se os mapas animados crescerem, avaliar bucket próprio ou R2.

## 6. Perguntas abertas para o dono

1. Mapas novos devem nascer no modo dinâmico, para o personagem sempre ver em raio?
2. Quais mods da Roll20 vocês usam de fato.
3. As cinco decisões do desenho de magia com alvo.
4. Texto da wiki de macros da Roll20, que bloqueou o leitor automático com 403.
5. Criador: aceitar cartões com descrição, sorteio por passo e nomes sugeridos como a primeira entrega.

## 7. Ordem de execução

1. Fase 1, itens 1.1 a 1.7, um PR por ferramenta.
2. Sessão de jogo de teste com todos os sistemas, para cumprir a porta de saída.
3. Fase 2, começando por 2.1 e 2.2, que dependem da base de paredes e de magia com alvo.
