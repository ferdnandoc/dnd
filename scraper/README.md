# Compendium Scraper

Contrato genérico (`SourceAdapter`, em `src/adapter.js`) para trazer regras de
sites de terceiros para o mesmo formato JSON que `parser/` produz a partir de
Markdown. Ver `ARCHITECTURE.md` na raiz para a visão completa do pipeline de
ingestão.

## O que existe aqui

- `src/adapter.js` — o contrato (`SourceAdapter`) e o runner (`runAdapter`).
  Não referencia nenhum site específico.
- `src/sources/example-licensed-source.js` — implementação de exemplo usando
  **Cheerio**, rodando contra um fixture HTML local (`fixtures/example-site-monster.html`)
  que simula uma página de um site que você opera ou de uma fonte
  legitimamente licenciada. `normalize()` devolve exatamente o mesmo shape que
  `parser/src/monsterParser.js` produz — por isso o loader do banco (ver
  `ARCHITECTURE.md`) não precisa saber se uma entidade veio do Markdown ou de
  um scrape.
- `readLocalFile` em `src/index.js` faz o papel de "fetch" para o exemplo.
  Para uma fonte real, troque só essa função por um cliente HTTP de verdade —
  os seletores do Cheerio e o `normalize()` não mudam.

## Uso

```bash
npm install
npm test              # roda o adapter de exemplo e valida o shape de saída
node src/index.js     # imprime o JSON normalizado no stdout
```

## Plugando uma fonte real e licenciada

1. Implemente `listEntityUrls`, `parseEntity` e `normalize` seguindo o
   contrato de `src/adapter.js`.
2. Registre a licença/origem em `compendium_sources` (ver `db/schema.sql`) —
   `kind = 'web_scrape'`, com o `license` e `origin_url` reais.
3. Passe um `fetchImpl` real (HTTP) para `runAdapter`.

Nenhuma outra peça do pipeline (normalização, dedup, carga no banco) muda.
