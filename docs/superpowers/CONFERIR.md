# Para conferir quando você voltar

Lista mantida pelo Claude. Cada linha é uma PR ou decisão que ficou para você olhar, porque deixei de parar para perguntar. Quando conferir, apague a linha ou marque como feita. Nada aqui foi mergeado sem você pedir, exceto o que está em "Já mergeado".

## PRs abertas, aguardando você

Nenhuma foi mergeada. Nada foi aberto num navegador, só tsc e vitest. Os testes pgTAP novos não rodaram localmente, mas o job `pgtap` do PR 74 roda todos no CI.

| PR | O que é | O que conferir |
|---|---|---|
| [71](https://github.com/ferdnandoc/dnd/pull/71) | Rotação do token e cone de campo de visão. Migrações já em produção | Selecionar um token, segurar E e girar a roda. Campo de visão 120 em mapa dinâmico escuro. Renomeia a migração duplicada de mapas dinâmicos. |
| [72](https://github.com/ferdnandoc/dnd/pull/72) | Tabela de XP do encontro conferida, com teste que fixa os 60 valores | Nenhum número mudou. A conferência usou fontes secundárias, não o livro impresso. |
| [73](https://github.com/ferdnandoc/dnd/pull/73) | Macros da Roll20 na ficha: colar, ver prévia, salvar e rolar. Migração `character_macros` em produção | Colar uma macro real. Só por personagem, sem editar. Macro com aviso não roda. |
| [74](https://github.com/ferdnandoc/dnd/pull/74) | Páginas de erro e não encontrado, job pgTAP no CI, migrações duplicadas renomeadas | Ver o job `pgtap` verde. Já achou e corrigiu um erro no teste do diário. |
| [75](https://github.com/ferdnandoc/dnd/pull/75) | Criador em cartões com descrição, fatos e Saiba mais | Ver no celular. Os livros importados não têm resumo, então o cartão mostra o começo da descrição. Duas caixas de busca. |
| [76](https://github.com/ferdnandoc/dnd/pull/76) | Topo da ficha: inspiração heroica, condições, defesas. Tabelas de espaços de magia por classe. Migração em produção | Botão "Use class table" e o botão após subir de nível. Cavaleiro Místico e Trapaceiro Arcano só pelo nome exato da classe. |
| [77](https://github.com/ferdnandoc/dnd/pull/77) | Tabela única de ações com acerto e dano clicáveis e filtros por tipo | Rolagens devem sair no chat como antes. Sem filtro de uso limitado. |
| [78](https://github.com/ferdnandoc/dnd/pull/78) | Seleção múltipla, mover em grupo, copiar, colar, desfazer e apagar tokens | Shift com clique e com arrasto. Tempo real pode sobrescrever tokens do grupo durante o arrasto. |
| [79](https://github.com/ferdnandoc/dnd/pull/79) | Paredes, portas e janelas que bloqueiam a visão. Migração em produção | Desenhar no modo dinâmico. Movimento ainda não é bloqueado e a luz atravessa paredes. |
| [80](https://github.com/ferdnandoc/dnd/pull/80) | Magia com alvo: ataque e salvaguarda contra monstro, mestre confirma dano, condição com rodadas. Migração em produção | Testar de ponta a ponta com dois navegadores. Sem área, sem vários alvos, sem concentração de monstro. As cinco decisões do desenho foram adotadas como recomendado. |

## Já mergeado, vale olhar em uso

- PR 65: mapas novos nascem no modo dinâmico. A luz ambiente continua "bright", então o raio só aparece com mapa escuro ou com luz e visão no escuro configuradas.
- PR 66: botões de sorteio e nomes sugeridos no criador. Não vi na tela.
- PR 67: filtros de magia por tipo de ação. Não vi na tela.
- PR 70: testes pgTAP do diário. Tinham um erro, corrigido no PR 74.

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
