# Andamento - tokens lote 3

- Fonte: pasta Drive `dnd-tokens-pergaminho/novos` (1207 PNGs `<slug>-1000.png`, nenhum repetido com os 253 existentes). `corrigidos` esta vazia. A raiz tem os 253 ja importados; `folhas` e `originais` (raiz e dentro de `novos`) sao folhas de contato e arte original maior, ignoradas.
- Manifesto: `app/supabase/seed-data/tools/monster_tokens_lote3.tsv`.
- Destino: `app/private/monster-tokens/` (rota autenticada), via `import_monster_tokens.py`.
- Status: importacao em andamento (WIP). Falhas ate agora: 0.
- Proximos passos: terminar importacao, regenerar `monsterTokenSlugs.json`, rodar `tsc` e `vitest`, abrir PR (sem merge).
