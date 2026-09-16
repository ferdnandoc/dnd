# Compêndio SRD 5.2 (CC-BY-4.0) — dados prontos para importar

`monsters.json`, `spells.json` e `items.json` são o **catálogo completo** do
SRD 5.2 (2024/"5.5e", licença CC-BY-4.0, via [open5e.com](https://open5e.com))
já no formato que o painel `/admin/compendium` aceita para inserção em massa
(um array JSON por arquivo, cada item mapeando direto para as colunas de
`compendium_monsters` / `compendium_spells` / `compendium_items`).

- `monsters.json` — 331 monstros
- `spells.json` — 339 feitiços
- `items.json` — 440 itens (armas, armaduras, equipamento geral)

O banco ao vivo (`dnd-vtt`) já vem com um subconjunto amplo pré-carregado
(120 monstros, 100 feitiços, todos os 440 itens) cobrindo uma boa faixa de
ND/nível/escola. Para completar o restante, abra `/admin/compendium` como
site admin, cole o conteúdo de um destes arquivos (ou escolha o arquivo
direto pelo campo de upload) na seção correspondente e importe — a operação é um upsert por `slug`, então
rodar de novo não duplica nada.
