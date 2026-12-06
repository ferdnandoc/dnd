#!/usr/bin/env python3
"""Imports monster token art into app/private/monster-tokens.

Input is a TSV manifest with two columns, file name and Google Drive file id, for example
`vecna-1000.png<TAB>1es1qNeXPtO...`. The Drive is only the place the art is delivered from: the
files are downloaded once, resized to 256x256 and committed to the repository as WebP, so the app
never reads from the Drive. The file name without `-1000.png` is the monster slug.

    python3 -I import_monster_tokens.py monster_tokens_lote1.tsv
    python3 -I import_monster_tokens.py --cache DIR monster_tokens_lote2.tsv   # reuse downloads

It also rewrites app/src/lib/monsterTokenSlugs.json (the list the app checks). Needs Pillow.
"""
import argparse
import json
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

APP = Path(__file__).resolve().parents[3]
OUT = APP / "private" / "monster-tokens"
SLUGS = APP / "src" / "lib" / "monsterTokenSlugs.json"
SIZE = 256
URL = "https://drive.usercontent.google.com/download?id={id}&export=download"


def slug_of(name: str) -> str:
    return re.sub(r"-\d+\.png$", "", name)


def fetch(entry, cache):
    name, file_id = entry
    path = cache / name
    if not path.exists():
        with urllib.request.urlopen(URL.format(id=file_id), timeout=90) as r:
            path.write_bytes(r.read())
    return name, path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("manifest")
    ap.add_argument("--cache", default="/tmp/monster-token-downloads")
    args = ap.parse_args()
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    entries = [tuple(l.split("\t")[:2]) for l in Path(args.manifest).read_text().splitlines() if l.strip()]
    bad = [n for n, _ in entries if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*-\d+\.png", n)]
    if bad:
        sys.exit(f"File names that are not <slug>-<size>.png: {bad}")
    with ThreadPoolExecutor(8) as ex:
        for name, path in ex.map(lambda e: fetch(e, cache), entries):
            im = Image.open(path).convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
            im.save(OUT / f"{slug_of(name)}.webp", "WEBP", quality=82, method=6)
    slugs = sorted(p.stem for p in OUT.glob("*.webp"))
    SLUGS.write_text(json.dumps(slugs, indent=0) + "\n")
    print(f"{len(entries)} imported, {len(slugs)} in total")


if __name__ == "__main__":
    main()
