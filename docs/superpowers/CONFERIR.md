# Para conferir quando você voltar

Lista mantida pelo Claude. Cada linha é uma PR ou decisão que ficou para você olhar, porque deixei de parar para perguntar. Quando conferir, apague a linha ou marque como feita. Nada aqui foi mergeado sem você pedir, exceto o que está em "Já mergeado".

## PRs abertas, aguardando você

Nenhuma foi mergeada por mim. Nada foi aberto num navegador, só tsc, vitest e o job `pgtap` do CI.

| PR | O que é | O que conferir |
|---|---|---|
| [76](https://github.com/ferdnandoc/dnd/pull/76) | Topo da ficha: inspiração heroica, condições, defesas. Tabelas de espaços de magia por classe. Migração em produção | Botão "Use class table" e o botão após subir de nível. Cavaleiro Místico e Trapaceiro Arcano só pelo nome exato da classe. |
| [78](https://github.com/ferdnandoc/dnd/pull/78) | Seleção múltipla, mover em grupo, copiar, colar, desfazer e apagar tokens | Shift com clique e com arrasto. Tempo real pode sobrescrever tokens do grupo durante o arrasto. Conflita com o 79 no `Board.tsx` quando um deles entrar. |
| [79](https://github.com/ferdnandoc/dnd/pull/79) | Paredes, portas e janelas que bloqueiam a visão. Migração em produção | Desenhar no modo dinâmico. Movimento ainda não é bloqueado e a luz atravessa paredes. |
| [80](https://github.com/ferdnandoc/dnd/pull/80) | Magia com alvo: ataque e salvaguarda contra monstro, mestre confirma dano, condição com rodadas. Migração em produção | Testar de ponta a ponta com dois navegadores. Sem área, sem vários alvos, sem concentração de monstro. As cinco decisões do desenho foram adotadas como recomendado. |

## Já mergeado, vale olhar em uso

- PR 65: mapas novos nascem no modo dinâmico. A luz ambiente continua "bright", então o raio só aparece com mapa escuro ou com luz e visão no escuro configuradas.
- PR 66 e 75: sorteio, nomes sugeridos e cartões no criador. Não vi na tela.
- PR 67 e 77: filtros e tabela única de ações. Não vi na tela.
- PR 71: rotação do token e cone de visão. Testar E com a roda e campo de visão 120 em mapa escuro.
- PR 72: tabela de XP conferida contra fontes secundárias, não contra o livro impresso. Nenhum número mudou.
- PR 73: macros da Roll20 na ficha. Colar uma macro real. Só por personagem, sem editar.
- PR 74: páginas de erro e job pgTAP no CI. O pgTAP já pegou erros em dois testes.

## Riscos apontados pelo Opus, ainda abertos

- Handout escondido continua na tela dos jogadores até recarregar. Falta um broadcast de mudança do diário.
- Migrações com data futura, até 20261231. `supabase migration new` gera versões anteriores e `db push` pode recusar.
- A visão dinâmica não é imposta pelo banco: o jogador pode consultar tokens no escuro.
- Falta testar no celular, em vídeo grande no iOS e após queda de rede.
- Domínio de produção e URLs de redirecionamento do Supabase ainda não confirmados.

## Decisões em aberto

1. Ataques da ficha entram na tabela de ações como "Attack" sem campo próprio. Basta, ou querem tipo por ataque?
2. Mapas novos nascerem escuros, além de dinâmicos?
3. Quais mods da Roll20 vocês usam, para virarem recursos nativos.
4. Magia com alvo adotou as recomendações do desenho. Confirmar ou mudar.
5. Texto da wiki de macros da Roll20, que bloqueou o leitor automático.
