# Correcoes aplicadas (2026-12-03)

- backgrounds.json: removido `languages: {choose: 0}` (o site exige no minimo 1; sem o campo significa nenhum idioma).
- items.json: `bk_psychic-blade` tinha `mastery` quebrado ("{'uid': 'vex"); corrigido para `bk_vex`.
- items.json: o campo `mastery` agora usa o slug com prefixo (`bk_vex`, `bk_topple`...), que e como as propriedades estao no pack. 104 referencias.
- Todos os arquivos: `edition` copiado de `data.edition` para o topo quando faltava (86 antecedentes, 13 classes etc.). Sem isso os registros 2014 seriam lidos como 2024.

Resultado: 4501 registros validos nos schemas. Ficam 3 referencias soltas: `bk_cleric` e `bk_paladin` -> item `bk_holy-symbol`, `bk_druid` -> item `bk_druidic-focus` (esses itens genericos nao vieram no pacote).

# Itens genericos e tokens (2026-12-03)

- Criados `bk_holy-symbol` e `bk_druidic-focus` (foco de conjuracao, XPHB 2024), em producao e em items.json. Resolvem as 3 referencias soltas de Clerigo, Paladino e Druida.
- Tokens: `TOKEN_ALIASES` em `app/src/lib/monsterTokens.ts` liga 9 monstros cujo slug difere do nome do arquivo de arte (Vecna, Nezznar, Dragonnel etc.). Sem monstro correspondente no compendio, ficam so a arte: adult-lunar-dragon, black-gauntlet, brain-breaker, cosmic-horror, dolgaunt, dyrrn-the-corruptor, elder-brain-dragon, eye-monger, goblin-boss-archer, hobgoblin-bouncer, night-blade-of-bhaal, night-scavver, psionic-shambling-mound, sul-khatesh, tentacled-aberrant-zealot, the-abbot, tressym, xanathar.
