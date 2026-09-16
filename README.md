# D&D VTT

Mesa virtual para D&D 5.5e com compêndio de regras importado dos seus
próprios livros/site. Ver `ARCHITECTURE.md` para a visão geral.

- **`app/`** — o aplicativo (Next.js): login, campanhas, tabuleiro virtual
  (mapas, névoa de guerra, tokens). Ver `app/README.md` para rodar.
- **`parser/`** — parser Markdown→JSON de monstros/feitiços.
- **`scraper/`** — contrato genérico para ingestão de compêndios via web.
- **`db/schema.sql`** — modelagem completa do banco (compêndio + fichas de
  personagem); `app/supabase/migrations/` tem o subconjunto já aplicado no
  Supabase do protótipo.
