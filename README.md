<p align="center">
  <img src="docs/assets/logo.svg" alt="D&D VTT" width="128" height="128">
</p>

# D&D VTT

Mesa virtual para D&D 5.5e com compêndio de regras importado dos seus
próprios livros/site. Ver `ARCHITECTURE.md` para a visão geral.

- **`app/`** — o aplicativo (Next.js): login, campanhas, tabuleiro virtual
  (mapas, névoa de guerra, tokens). Ver `app/README.md` para rodar.
- **`parser/`** — parser Markdown→JSON de monstros/feitiços.
- **`scraper/`** — contrato genérico para ingestão de compêndios via web.
- **`db/schema.sql`** - desenho histórico do banco do compêndio e das
  fichas. Nunca foi aplicado; o aplicativo usa as tabelas próprias de
  `app/supabase/migrations/`, que são a fonte da verdade.
