# Para conferir quando você voltar

Lista mantida pelo Claude. Cada linha é uma PR ou decisão que ficou para você olhar, porque deixei de parar para perguntar. Quando conferir, apague a linha ou marque como feita. Nada aqui foi mergeado sem você pedir, exceto o que está em "Já mergeado".

## PRs abertas, aguardando você

| PR | O que é | O que conferir |
|---|---|---|
| [70](https://github.com/ferdnandoc/dnd/pull/70) | Testes pgTAP do diário e das tabelas roláveis | Rodar `npx supabase test db`. Não rodei, não há Docker no ambiente. |
| Rotação e campo de visão (PR única) | Coluna `tokens.rotation` e `tokens.vision_angle`. E mais roda gira o token selecionado, Alt gira de 5 em 5. O mestre escolhe o campo de visão no painel do token e a visão do olho passa a ser um cone na direção do token | Migrações já aplicadas em produção. Testar no navegador: selecionar um token, segurar E e girar a roda, depois pôr campo de visão 120 em mapa dinâmico escuro com luz. Visão cega e a própria célula não são limitadas pelo cone. |

## Já mergeado, vale olhar em uso

- PR 65: mapas novos nascem no modo dinâmico. A luz ambiente continua "bright", então o raio só aparece com mapa escuro ou com luz e visão no escuro configuradas.
- PR 66: botões de sorteio e nomes sugeridos no criador. Não vi na tela.
- PR 67: filtros de magia por tipo de ação. Não vi na tela.

## Decisões em aberto

1. Ataques da ficha precisam de um tipo de ação (ação, bônus, reação) para entrarem no mesmo filtro das magias. Onde guardar esse dado?
2. Mapas novos nascerem escuros, além de dinâmicos?
3. Quais mods da Roll20 vocês usam, para virarem recursos nativos.
4. As cinco decisões do desenho de magia com alvo (`specs/2026-12-03-combate-magia-alvo-design.md`).
5. Texto da wiki de macros da Roll20, que bloqueou o leitor automático.
