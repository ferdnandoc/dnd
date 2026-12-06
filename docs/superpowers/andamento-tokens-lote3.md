# Andamento - tokens lote 3

- Fonte: pasta Drive `dnd-tokens-pergaminho/novos` (1207 PNGs `<slug>-1000.png`, nenhum repetido com os 253 existentes). `corrigidos` esta vazia. A raiz tem os 253 ja importados; `folhas` e `originais` (raiz e dentro de `novos`) sao folhas de contato e arte original maior, ignoradas.
- Manifesto: `app/supabase/seed-data/tools/monster_tokens_lote3.tsv`.
- Destino: `app/private/monster-tokens/` (rota autenticada), via `import_monster_tokens.py`.
- Status: concluido. 1207 importados, 0 falhas, 1460 tokens no total. `tsc` e `vitest` passam (2098 testes).
- Ajuste de teste: `monsterTokens.test.ts` agora espera arte propria para `vecna-the-archlich` e `wasteland-dragonnel` (os aliases viraram redundantes).
- Compendio: `check_monster_tokens.py` mostra os 1434 monstros com token.
- Proximos passos: revisar e fazer o merge da PR (sem migracao).
