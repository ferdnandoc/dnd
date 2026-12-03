# Correcoes aplicadas (2026-12-03)

- backgrounds.json: removido `languages: {choose: 0}` (o site exige no minimo 1; sem o campo significa nenhum idioma).
- items.json: `bk_psychic-blade` tinha `mastery` quebrado ("{'uid': 'vex"); corrigido para `bk_vex`.
- items.json: o campo `mastery` agora usa o slug com prefixo (`bk_vex`, `bk_topple`...), que e como as propriedades estao no pack. 104 referencias.
- Todos os arquivos: `edition` copiado de `data.edition` para o topo quando faltava (86 antecedentes, 13 classes etc.). Sem isso os registros 2014 seriam lidos como 2024.

Resultado: 4501 registros validos nos schemas. Ficam 3 referencias soltas: `bk_cleric` e `bk_paladin` -> item `bk_holy-symbol`, `bk_druid` -> item `bk_druidic-focus` (esses itens genericos nao vieram no pacote).
