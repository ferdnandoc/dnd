# Correcoes aplicadas (2026-12-03)

- backgrounds.json: removido `languages: {choose: 0}` (o site exige no minimo 1; sem o campo significa nenhum idioma).
- items.json: `bk_psychic-blade` tinha `mastery` quebrado ("{'uid': 'vex"); corrigido para `bk_vex`.
- items.json: o campo `mastery` agora usa o slug com prefixo (`bk_vex`, `bk_topple`...), que e como as propriedades estao no pack. 104 referencias.
- Todos os arquivos: `edition` copiado de `data.edition` para o topo quando faltava (86 antecedentes, 13 classes etc.). Sem isso os registros 2014 seriam lidos como 2024.

Resultado: 4501 registros validos nos schemas. Ficam 3 referencias soltas: `bk_cleric` e `bk_paladin` -> item `bk_holy-symbol`, `bk_druid` -> item `bk_druidic-focus` (esses itens genericos nao vieram no pacote).

# Itens genericos e tokens (2026-12-03)

- Criados `bk_holy-symbol` e `bk_druidic-focus` (foco de conjuracao, XPHB 2024), em producao e em items.json. Resolvem as 3 referencias soltas de Clerigo, Paladino e Druida.
- Tokens: `TOKEN_ALIASES` em `app/src/lib/monsterTokens.ts` liga 9 monstros cujo slug difere do nome do arquivo de arte (Vecna, Nezznar, Dragonnel etc.). Sem monstro correspondente no compendio, ficam so a arte: adult-lunar-dragon, black-gauntlet, brain-breaker, cosmic-horror, dolgaunt, dyrrn-the-corruptor, elder-brain-dragon, eye-monger, goblin-boss-archer, hobgoblin-bouncer, night-blade-of-bhaal, night-scavver, psionic-shambling-mound, sul-khatesh, tentacled-aberrant-zealot, the-abbot, tressym, xanathar. Atualizacao 2026-12-07: 15 dos 18 ganharam entrada (ver secao abaixo); restam goblin-boss-archer, hobgoblin-bouncer e psionic-shambling-mound.

# Importacao dos tokens orfaos (2026-12-07)

15 entradas criadas em `monsters.json` a partir dos dados do 5e.tools, no formato exato das entradas existentes (conversor validado por round-trip: 101/103 entradas de PaBTSO/WDH/CoS reproduzidas exatamente; excecoes conhecidas: `bk_manshoon-wdh`, slug com sufixo de fonte em nome duplicado; `bk_rahadin`, 1 quickref com renderizacao divergente no pack). Regras aplicadas, todas com evidencia no pack: spellcasting descartado; `{@atk}`, `{@hit}`, `{@dc}` e `{@damage}` viram o argumento; `{@h}` e `{@actSave*}` mantidos literais; tags `{@item}`, `{@creature}`, `{@quickref}` etc. usam o primeiro segmento; notas de resistencia/imunidade em dict (`note`/`preNote`) descartadas; `languages` unidas por ", "; `vulnerable` (campo do 5e.tools) mapeado para `damage_vulnerabilities`; `passive_perception` padrao 10 + modificador de Sabedoria quando o monstro tem sentidos mas sem `passive`; `speed` omitido quando vazio; `{@recharge N}` no nome vira " N", `{@recharge}` sem numero mantido literal.

- Grupo A (livro ja importado): `bk_brain-breaker` (PaBTSO, `_copy` de Infected Elder Brain, AC 14, CR 12), `bk_tentacled-aberrant-zealot` (PaBTSO, `_copy` de Aberrant Zealot + Mind Blast; slug com o adjetivo na frente, excecao a convencao de parenteses, porque o token exige esse slug), `bk_xanathar` (WDH, `_copy` de Beholder 2014, nao da versao 2024 que ja esta no pack), `bk_the-abbot` (CoS, `_copy` de Deva 2014, alinhamento Lawful Evil).
- Grupo B (livro nao importado): `bk_adult-lunar-dragon`, `bk_cosmic-horror`, `bk_eye-monger`, `bk_night-scavver` (BAM); `bk_elder-brain-dragon` (FTD); `bk_dolgaunt`, `bk_dyrrn-the-corruptor`, `bk_sul-khatesh` (ERLW); `bk_tressym` (SKT).
- Grupo C (terceiros): `bk_night-blade-of-bhaal` (fonte `BGFoE`, stat block de "Baldur's Gate: The Fall of Elturel" p.13, identico ao de BGDIA exceto darkvision 60 ft.; `bk_night-blade` ja existia sem darkvision). `hobgoblin-bouncer` segue sem entrada: o stat block e de conteudo pago ("Faster, Purple Worm! Everybody Dies, Vol. 1"), sem acesso via 5e.tools ou D&D Beyond.
- Grupo D (variante/duplicata): `bk_black-gauntlet`, copia verbatim de `bk_black-gauntlet-of-bane` (os descs da base ja dizem "the black gauntlet"), criada so para o slug do token resolver. `goblin-boss-archer` e `psionic-shambling-mound` seguem sem entrada: nao ha stat block oficial com esses nomes; criar ficha exigiria inventar numeros.

Resultado: 1449 monstros, 4516 registros validos nos schemas. `check_monster_tokens.py`: 0 tokens sem monstro alem dos 3 pendentes acima.

# Atributo principal das classes (2026-12-23)

- classes.json: `primary_abilities` repetia `saving_throw_proficiencies` nas 13 classes (Druid saia Int/Wis). Corrigido com os valores do SRD 5.2 (`class.json`); Artificer usa Intelligence. Em producao, so muda depois de reimportar `classes.json` em `/admin/compendium`.
