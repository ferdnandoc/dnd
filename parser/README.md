# Compendium Parser

Converte compêndios de regras em Markdown (monstros, feitiços) em JSON estruturado
pronto para carga no banco de dados do VTT.

## Como funciona

O parser é **regex/line-based**, não um parser Markdown genérico via AST. Isso é
intencional: statblocks e feitiços de D&D 5e seguem um formato semi-fixo de campos
`**Rótulo** valor` dentro de seções `## Nome` / `### Subseção`, então extrair via
regras posicionais é mais simples e mais fácil de depurar do que percorrer uma AST
completa. Ver `ARCHITECTURE.md` na raiz do repositório para a justificativa
completa e para onde um parser AST (via `remark`/`unified`) entraria no pipeline
se uma fonte de dados menos regular exigir isso no futuro.

Pipeline: `markdown` → `splitTopLevelSections` (por `## Nome`) → classifica a seção
como monstro (`isMonsterSection`, contém `**Armor Class**`) ou feitiço
(`isSpellSection`, contém `**Casting Time**`) → extrai campos com regex → objeto
estruturado.

## Uso

```bash
node src/index.js fixtures/srd-sample.md            # imprime JSON no stdout
node src/index.js fixtures/srd-sample.md out.json   # grava em arquivo
npm test                                             # roda a suíte de verificação
```

## Fonte de exemplo

`fixtures/srd-sample.md` é um recorte pequeno do **System Reference Document 5.2**
(SRD 5.2), que a Wizards of the Coast libera sob licença **Creative Commons
Attribution 4.0** justamente para uso por ferramentas de terceiros como esta. Não é
o SRD completo — é só o suficiente para exercitar e testar o parser.

O parser em si é genérico: qualquer `.md` que siga a mesma convenção de campos
(`**Armor Class**`, `**Casting Time**`, etc.) é aceito, incluindo uma eventual
conversão real dos seus próprios livros — desde que o texto estruturado esteja de
fato presente no arquivo (ver observação no `ARCHITECTURE.md` sobre os arquivos
enviados que continham apenas placeholders de carregamento, sem o texto real).

## Saída

```jsonc
{
  "monsters": [ { "kind": "monster", "name": "Goblin", "armorClass": {...}, "traits": [...], "actions": [...], ... } ],
  "spells":   [ { "kind": "spell", "name": "Fireball", "level": 3, "school": "Evocation", "components": {...}, ... } ]
}
```

Esse é o formato consumido pelo loader em `db/` (ver `ARCHITECTURE.md`).
