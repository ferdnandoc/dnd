#!/usr/bin/env python3
"""Lista os tokens de monstro que nao tem monstro correspondente (e o inverso).

Uso: python3 -I check_monster_tokens.py monsters.json [outro.json ...]

Cada arquivo e uma lista de registros (ou {"entries": [...]}) com o campo "slug".
O casamento segue o app: o slug exato, sem prefixo de pack (bk_, phb24_), sem o
sufixo -2014, ou sem os dois.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
tokens = set(json.loads((ROOT / "src/lib/monsterTokenSlugs.json").read_text()))


def keys(slug):
    no_prefix = re.sub(r"^[a-z0-9]+_", "", slug)
    no_suffix = re.sub(r"-2014$", "", slug)
    return {slug, no_prefix, no_suffix, re.sub(r"-2014$", "", no_prefix)}


slugs = set()
for name in sys.argv[1:]:
    data = json.loads(Path(name).read_text())
    rows = data if isinstance(data, list) else data.get("entries", [])
    slugs |= {r["slug"] for r in rows if "slug" in r}

matched = {t for t in tokens if any(t in keys(s) for s in slugs)}
print(f"tokens: {len(tokens)}  monstros: {len(slugs)}  tokens com monstro: {len(matched)}")
print("\nTokens sem monstro:")
for t in sorted(tokens - matched):
    print("  " + t)
