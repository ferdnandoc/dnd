#!/usr/bin/env python3
"""Converts the SRD 5.2 character data of the Open5e API into compendium seed files.

Source: Open5e API v2, document `srd-2024` (System Reference Document 5.2, CC-BY-4.0).
Output (next to this tools folder): class.json, subclass.json, species.json, background.json,
feat.json. Each is a JSON array in the format the compendium schemas accept, and the checks in
`app/src/lib/compendium/seed.test.ts` run on them.

Usage (from the repository root):

    python3 app/supabase/seed-data/tools/convert_srd_character.py            # fetches from the API
    python3 app/supabase/seed-data/tools/convert_srd_character.py --cache DIR  # reads DIR/classes.json etc.

The script prints a report of everything it could not map (equipment names that are not in
items.json, for example). Nothing is invented: what cannot be mapped is kept as text in `extra`.
Descriptions are copied as the API gives them, including its PDF extraction artifacts.
The one-line `summary` of every entry is our own wording (SUMMARIES below).
"""
import json
import pathlib
import re
import sys
import urllib.request

API = 'https://api.open5e.com/v2'
SOURCE = 'SRD 5.2 (CC-BY-4.0)'
HERE = pathlib.Path(__file__).resolve().parent
SEED = HERE.parent

ABILITIES = {'strength': 'str', 'dexterity': 'dex', 'constitution': 'con', 'intelligence': 'int', 'wisdom': 'wis', 'charisma': 'cha'}
SKILLS = {
    'acrobatics': 'acrobatics', 'animalhandling': 'animal_handling', 'arcana': 'arcana', 'athletics': 'athletics',
    'deception': 'deception', 'history': 'history', 'insight': 'insight', 'intimidation': 'intimidation',
    'investigation': 'investigation', 'medicine': 'medicine', 'nature': 'nature', 'perception': 'perception',
    'performance': 'performance', 'persuasion': 'persuasion', 'religion': 'religion', 'sleightofhand': 'sleight_of_hand',
    'stealth': 'stealth', 'survival': 'survival',
}
ORDINALS = {'1st': '1', '2nd': '2', '3rd': '3', '4th': '4', '5th': '5', '6th': '6', '7th': '7', '8th': '8', '9th': '9'}

# Generic names the SRD uses that have exactly one obvious item in items.json.
ITEM_ALIASES = {
    'holysymbol': 'holy-symbol-amulet',
    'spellbook': 'srd_spellbook',
    'book': 'srd_book',
    'arrows': 'arrows-20',
    'travelersclothes': 'srd_clothes-travelers',
}

# One line per entry, our own wording (the SRD text is long and not made for a card).
SUMMARIES = {
    'class': {
        'barbarian': 'A fierce warrior who rages to hit harder and shrug off damage.',
        'bard': 'A performer whose music and words carry magic, good at nearly everything.',
        'cleric': 'A priest who channels divine power to heal allies and smite foes.',
        'druid': 'A guardian of the wild who casts nature magic and takes animal forms.',
        'fighter': 'A master of weapons and armor, tough and flexible in any fight.',
        'monk': 'An unarmored martial artist who strikes fast and moves like the wind.',
        'paladin': 'A holy knight bound by an oath, mixing heavy armor with divine magic.',
        'ranger': 'A wilderness hunter and scout who tracks prey and fights at range.',
        'rogue': 'A stealthy expert who strikes where it hurts and slips out of danger.',
        'sorcerer': 'A caster born with magic in their blood, who bends spells as they cast them.',
        'warlock': 'A caster who gains power from a pact with an otherworldly patron.',
        'wizard': 'A scholar who learns spells from books and has the widest spell list.',
    },
    'subclass': {
        'champion': 'Pure physical excellence: more critical hits and greater athletic feats.',
        'circle-of-the-land': 'A druid tied to one kind of terrain, drawing extra spells from it.',
        'college-of-lore': 'A bard of knowledge who learns spells from any class and cuts down enemy rolls.',
        'draconic-sorcery': 'A sorcerer with dragon blood: tougher skin, draconic speech and wings later on.',
        'evoker': 'A wizard who shapes damaging spells to spare allies and hit harder.',
        'fiend-patron': 'A warlock bound to a fiend, gaining fire spells and temporary hit points.',
        'hunter': 'A ranger who learns to deal with whatever kind of prey stands in front of them.',
        'life-domain': 'A cleric devoted to healing, whose cures restore more than they should.',
        'oath-of-devotion': 'A paladin sworn to honesty and justice, with radiant weapons and protective auras.',
        'path-of-the-berserker': 'A barbarian who rages into frenzy, trading exhaustion for extra attacks.',
        'thief': 'A rogue of quick hands and climbing skill, good at fast actions and using items.',
        'warrior-of-the-open-hand': 'A monk who masters unarmed combat and can shove, topple and heal.',
    },
    'species': {
        'dragonborn': 'Descendants of dragons with a breath weapon and a resistance to match their ancestry.',
        'dwarf': 'Sturdy and stone-wise, with darkvision and resistance to poison.',
        'elf': 'Long-lived and graceful, with keen senses and a magical lineage.',
        'gnome': 'Small and clever, with darkvision and a knack for resisting magic.',
        'goliath': 'Towering mountain folk with the strength of giants and a gift from their ancestry.',
        'halfling': 'Small, brave and lucky, quick to avoid trouble and to land on their feet.',
        'human': 'Versatile and driven, with an extra skill and a burst of inspiration.',
        'orc': 'Tireless and fierce, with darkvision and a surge of speed in battle.',
        'tiefling': 'Touched by the lower planes, with darkvision, fire resistance and innate magic.',
    },
    'background': {
        'acolyte': 'You spent your early life serving in a temple, learning rites and scripture.',
        'criminal': 'You earned a living outside the law, learning to move unseen and pick locks.',
        'sage': 'You studied in libraries and academies, and know a little about everything.',
        'soldier': 'You trained and fought in an army, and know discipline and the field.',
    },
}


def fetch(name, cache):
    if cache:
        path = pathlib.Path(cache) / f'{name}.json'
        if path.exists():
            return json.loads(path.read_text(encoding='utf8'))['results']
    out, url = [], f'{API}/{name}/?document__key=srd-2024&limit=100'
    while url:
        with urllib.request.urlopen(url, timeout=60) as r:
            page = json.loads(r.read().decode('utf8'))
        out += page['results']
        url = page.get('next')
    return out


def slugify(name):
    s = name.lower().replace("'", '').replace('’', '')
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', s)).strip('-')


def squash(s):
    return re.sub(r'[^a-z0-9]', '', s.lower())


def clean(s):
    return re.sub(r'\s+', ' ', s).strip()


class Report:
    def __init__(self):
        self.lines = []

    def add(self, what, detail):
        self.lines.append(f'{what}: {detail}')


REPORT = Report()


# ---------- items ----------
class Items:
    """Resolves the names of starting equipment to slugs of items.json."""

    def __init__(self):
        items = json.loads((SEED / 'items.json').read_text(encoding='utf8'))
        self.by_name = {}
        self.slugs = set()
        for it in items:
            self.slugs.add(it['slug'])
            self.by_name.setdefault(squash(it['name']), it['slug'])

    def find(self, name):
        key = squash(name)
        if key in ITEM_ALIASES and ITEM_ALIASES[key] in self.slugs:
            return ITEM_ALIASES[key]
        for k in (key, key[:-1] if key.endswith('s') else key, key[:-2] if key.endswith('es') else key):
            if k in self.by_name:
                return self.by_name[k]
        return None


def parse_terms(text, items, where):
    """'Chain Mail, 2 Daggers, Holy Symbol, and 9 GP' -> (items, gold, unresolved)."""
    text = re.sub(r'\bor\b\s*$', '', text.strip().rstrip(';').strip())
    parts = [p.strip() for p in re.split(r',\s*(?:and\s+)?|\s+and\s+(?=\d+ GP)', text) if p.strip()]
    found, gold, unresolved = [], 0, []
    for part in parts:
        part = re.sub(r'^and\s+', '', part)
        m = re.fullmatch(r'(\d+)\s*GP', part, re.I)
        if m:
            gold += int(m.group(1))
            continue
        m = re.match(r'^(\d+)\s+(.*)$', part)
        qty, name = (int(m.group(1)), m.group(2)) if m else (1, part)
        detail = re.search(r'\((.*?)\)', name)
        name = re.sub(r'\s*\(.*?\)\s*', ' ', name).strip()
        slug = items.find(name)
        if detail and squash(name) in ('arcanefocus', 'druidicfocus'):
            # "Arcane Focus (crystal)" is the item Crystal; "Druidic Focus (sprig of mistletoe)" its own item.
            slug = items.find(detail.group(1)) or items.find(f'{name} {detail.group(1)}') or slug
        if slug is None:
            unresolved.append(part)
            continue
        if slug == 'arrows-20':  # "20 Arrows" is the item "Arrows (20)"
            qty = max(1, qty // 20)
        found.append({'slug': slug, 'quantity': qty})
    if unresolved:
        REPORT.add('equipment not in items.json', f'{where}: {", ".join(unresolved)}')
    return found, gold, unresolved


def parse_equipment(text, items, where):
    """'Choose A or B: (A) ...; or (B) 50 GP' -> (starting_equipment, unresolved by option)."""
    text = re.sub(r'^\*?Choose[^:]*:\*?\s*', '', clean(text))
    chunks = re.split(r'\(([A-C])\)\s*', text)
    options, notes = [], {}
    for i in range(1, len(chunks) - 1, 2):
        key, body = chunks[i], re.sub(r';?\s*or\s*$', '', chunks[i + 1].strip().rstrip(';').strip())
        found, gold, unresolved = parse_terms(body, items, f'{where} option {key}')
        option = {'option': key, 'items': found}
        if gold:
            option['gold_gp'] = gold
        options.append(option)
        if unresolved:
            notes[key] = unresolved
    return options, notes


# ---------- classes ----------
def md_rows(desc):
    rows = {}
    for line in desc.split('\n'):
        m = re.match(r'\|([^|]+)\|(.*)\|\s*$', line)
        if m and m.group(1).strip() not in ('---', ''):
            rows[m.group(1).strip()] = m.group(2).strip()
    return rows


def abilities_in(text):
    keys = []
    for name, key in ABILITIES.items():
        for m in re.finditer(name, text, re.I):
            keys.append((m.start(), key))
    return [k for _, k in sorted(keys)]


def skills_in(text):
    squashed = squash(text)
    found = []
    for k, v in SKILLS.items():
        i = squashed.find(k)
        if i >= 0:
            found.append((i, v))
    return [v for _, v in sorted(found)]


def numbers_by_level(feature, default=None):
    by = {d['level']: d['column_value'] for d in feature['data_for_class_table']}
    out, last = [], default
    for level in range(1, 21):
        if level in by:
            last = by[level]
        out.append(last)
    return out


def as_value(v):
    if v is None:
        return None
    return int(v) if re.fullmatch(r'\d+', str(v)) else str(v)


def convert_features(raw_features, taken):
    """Returns (features, keys by level). Table-only feature types are skipped."""
    features, by_level = [], {}
    for f in raw_features:
        if f['feature_type'] not in ('CLASS_LEVEL_FEATURE', 'CLASS_FEATURE_OPTION_LIST'):
            continue
        key, n = slugify(f['name']), 2
        base = key
        while key in taken:
            key, n = f'{base}-{n}', n + 1
        taken.add(key)
        levels = sorted({g['level'] for g in f['gained_at']})
        feature = {'key': key, 'name': clean(f['name']), 'desc': f['desc'].strip()}
        if levels:
            feature['level'] = levels[0]
        features.append(feature)
        for lv in levels:
            by_level.setdefault(lv, []).append(key)
    features.sort(key=lambda f: (f.get('level', 99), f['name']))
    return features, by_level


def convert_class(c, items):
    name, slug = c['name'], slugify(c['name'])
    core = md_rows(next(f for f in c['features'] if f['feature_type'] == 'CORE_TRAITS_TABLE')['desc'])
    taken = set()
    features, by_level = convert_features(c['features'], taken)

    skill_text = core['Skill Proficiencies']
    count = int(re.search(r'(\d+)', skill_text).group(1))
    skills = list(SKILLS.values()) if re.search(r'any', skill_text, re.I) else skills_in(skill_text.split(':', 1)[-1])
    if not skills or (not re.search(r'any', skill_text, re.I) and len(skills) < count):
        REPORT.add('skills', f'{name}: could not read "{skill_text}"')

    armor = [t for t in ('light', 'medium', 'heavy', 'shields') if re.search(t.rstrip('s'), core.get('Armor Training', ''), re.I)]
    weapon_text = core.get('Weapon Proficiencies', '')
    weapons = []
    if re.search(r'simple', weapon_text, re.I):
        weapons.append('simple')
    if re.search(r'martial weapons that', weapon_text, re.I):
        weapons.append(clean(re.sub(r'^.*?and\s+', '', weapon_text, count=1)).lower())
    elif re.search(r'martial', weapon_text, re.I):
        weapons.append('martial')

    equipment, notes = parse_equipment(core['Starting Equipment'], items, name)

    subclass_feature = next((f for f in c['features'] if f['name'].lower().endswith('subclass') and f['gained_at']), None)
    subclass_level = min(g['level'] for g in subclass_feature['gained_at']) if subclass_feature else 3

    progression = []
    table = [f for f in c['features'] if f['feature_type'] == 'CLASS_TABLE_DATA']
    spell_cols = {'Cantrips', 'Prepared Spells', 'Spells Prepared', 'Cantrips Known'}
    columns_labels = {}
    col_values = {}
    for f in table:
        if f['name'] in spell_cols:
            continue
        key = slugify(f['name'])
        columns_labels[key] = clean(f['name'])
        col_values[key] = numbers_by_level(f)
    for level in range(1, 21):
        row = {
            'level': level,
            'proficiency_bonus': 2 + (level - 1) // 4,
            'features': by_level.get(level, []),
        }
        cols = {k: as_value(v[level - 1]) for k, v in col_values.items() if v[level - 1] is not None}
        if cols:
            row['columns'] = cols
        progression.append(row)

    record = {
        'slug': slug, 'name': name, 'summary': SUMMARIES['class'][slug], 'source': SOURCE,
        'hit_die': int(re.search(r'D(\d+)', core['Hit Point Die']).group(1)),
        'primary_abilities': abilities_in(core['Primary Ability'])[:2],
        'saving_throw_proficiencies': abilities_in(core['Saving Throw Proficiencies'])[:2],
        'skill_choices': {'count': count, 'from': skills},
        'armor_proficiencies': armor,
        'weapon_proficiencies': weapons,
        'starting_equipment': equipment,
        'subclass_level': subclass_level,
        'progression': progression,
        'features': features,
    }
    if columns_labels:
        record['columns_labels'] = columns_labels

    extra = {}
    if notes:
        extra['starting_equipment_text'] = {'raw': core['Starting Equipment'], 'unresolved': notes}
    if 'Tool Proficiencies' in core:
        tool = core['Tool Proficiencies']
        slug_t = items.find(tool)
        if slug_t:
            record['tool_proficiencies'] = [{'slug': slug_t}]
        else:
            extra['tool_proficiencies_text'] = tool
    if extra:
        record['extra'] = extra

    if c['caster_type'] != 'NONE':
        sp_feature = next(f for f in c['features'] if f['name'] in ('Spellcasting', 'Pact Magic'))
        m = re.search(r'(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) is (?:your|the) spellcasting ability', sp_feature['desc'])
        if not m:
            REPORT.add('spellcasting ability', f'{name}: not found')
        spell = {'ability': ABILITIES[m.group(1).lower()] if m else 'int', 'kind': 'pact' if c['caster_type'] == 'PACT' else 'prepared', 'spell_list': name}
        cantrips = next((f for f in table if f['name'] in ('Cantrips', 'Cantrips Known')), None)
        if cantrips:
            spell['cantrips_known'] = [int(v) if v else 0 for v in numbers_by_level(cantrips, '0')]
        prepared = next((f for f in table if f['name'] in ('Prepared Spells', 'Spells Prepared')), None)
        if prepared:
            spell['prepared_spells'] = [int(v) if v else 0 for v in numbers_by_level(prepared, '0')]
        slots = {}
        for f in c['features']:
            if f['feature_type'] == 'SPELL_SLOTS' and f['name'] in ORDINALS:
                by = {d['level']: int(d['column_value']) for d in f['data_for_class_table']}
                slots[ORDINALS[f['name']]] = [by.get(lv, 0) for lv in range(1, 21)]
        if c['caster_type'] == 'PACT':
            pact = next((f for f in c['features'] if f['feature_type'] in ('SPELL_SLOTS', 'CLASS_TABLE_DATA') and f['name'] in ('Spell Slots', 'Slots')), None)
            level_col = next((f for f in c['features'] if f['name'] in ('Slot Level',)), None)
            if pact and level_col:
                spell['pact_slots'] = [int(v) for v in numbers_by_level(pact, '0')]
                spell['pact_slot_level'] = [int(re.sub(r'\D', '', v) or 0) for v in numbers_by_level(level_col, '0')]
            else:
                REPORT.add('pact slots', f'{name}: columns not found, kept as progression columns only')
        if slots:
            spell['slots'] = slots
        record['spellcasting'] = spell
    return record


def convert_subclass(c):
    taken = set()
    features, _ = convert_features(c['features'], taken)
    for f in features:
        f.setdefault('level', 3)
    slug = slugify(c['name'])
    return {
        'slug': slug, 'name': c['name'], 'summary': SUMMARIES['subclass'][slug], 'source': SOURCE,
        'class_slug': slugify(c['subclass_of']['name']),
        'features': features,
    }


# ---------- species ----------
def convert_species(s):
    sizes = []
    speed = {'walk': 30}
    traits = []
    taken = set()
    for t in sorted(s['traits'], key=lambda t: t.get('order') or 0):
        if t.get('type') == 'SIZE':
            for size in ('tiny', 'small', 'medium', 'large'):
                if re.search(size, t['desc'], re.I):
                    sizes.append(size)
            continue
        if t.get('type') == 'SPEED':
            speed['walk'] = int(re.search(r'(\d+)', t['desc']).group(1))
            continue
        key, n = slugify(t['name']), 2
        base = key
        while key in taken:
            key, n = f'{base}-{n}', n + 1
        taken.add(key)
        feature = {'key': key, 'name': clean(t['name']), 'desc': t['desc'].strip()}
        if t['name'] == 'Darkvision':
            m = re.search(r'(\d+) feet', t['desc'])
            if m:
                feature['effects'] = [{'type': 'sense', 'sense': 'darkvision', 'range_ft': int(m.group(1))}]
        traits.append(feature)
    slug = slugify(s['name'])
    return {
        'slug': slug, 'name': s['name'], 'summary': SUMMARIES['species'][slug], 'source': SOURCE,
        'creature_type': 'humanoid', 'size_options': sizes or ['medium'], 'speed': speed, 'traits': traits,
    }


# ---------- backgrounds ----------
def convert_background(b, items, feat_slugs):
    by = {x['type']: x for x in b['benefits']}
    slug = slugify(b['name'])
    feat_text = by['feat']['desc']
    feat_slug = slugify(re.sub(r'\s*\(.*\)', '', feat_text))
    if feat_slug not in feat_slugs:
        REPORT.add('origin feat', f'{b["name"]}: {feat_text} is not in the feats')
    equipment, notes = parse_equipment(by['equipment']['desc'], items, b['name'])
    record = {
        'slug': slug, 'name': b['name'], 'summary': SUMMARIES['background'][slug], 'source': SOURCE,
        'skill_proficiencies': skills_in(by['skill_proficiency']['desc']),
        'ability_score_options': abilities_in(by['ability_score']['desc']),
        'origin_feat_slug': feat_slug,
        'starting_equipment': equipment,
    }
    extra = {}
    if notes:
        extra['starting_equipment_text'] = {'raw': by['equipment']['desc'], 'unresolved': notes}
    m = re.search(r'\((.*)\)', feat_text)
    if m:
        extra['origin_feat_choice'] = m.group(1)
    tool = by['tool_proficiency']['desc']
    tool_slug = items.find(tool)
    if tool_slug:
        record['tool_proficiency'] = {'slug': tool_slug}
    else:
        extra['tool_proficiency_text'] = tool
    if extra:
        record['extra'] = extra
    return record


# ---------- feats ----------
FEAT_CATEGORY = {'Origin': 'origin', 'General': 'general', 'Fighting Style': 'fighting-style', 'Epic Boon': 'epic-boon'}


def convert_feat(f):
    slug = slugify(f['name'])
    benefits = []
    for i, b in enumerate(f['benefits'], 1):
        benefits.append({'key': f'benefit-{i}', 'name': f'Benefit {i}', 'desc': b['desc'].strip()})
    record = {
        'slug': slug, 'name': f['name'], 'source': SOURCE,
        'summary': clean(f['benefits'][0]['desc'])[:300],
        'feat_category': FEAT_CATEGORY[f['type']],
        'benefits': benefits,
    }
    if f.get('prerequisite'):
        record['prerequisite'] = f['prerequisite']
        m = re.search(r'Level (\d+)\+', f['prerequisite'])
        if m:
            record['prerequisite_rule'] = {'level': int(m.group(1))}
    if any(re.search(r'more than once', b['desc']) for b in f['benefits']):
        record['repeatable'] = True
    for b in f['benefits']:
        m = re.search(r'Increase your ([A-Za-z ,]+?) score by (\d)', b['desc'])
        if m:
            options = abilities_in(m.group(1))
            if options:
                record['ability_score_increase'] = {'options': options, 'amount': int(m.group(2)), 'max': 20}
    return record


def write(name, records):
    path = SEED / f'{name}.json'
    path.write_text(json.dumps(records, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    print(f'{name}.json: {len(records)} records')


def main():
    cache = sys.argv[sys.argv.index('--cache') + 1] if '--cache' in sys.argv else None
    items = Items()
    classes = fetch('classes', cache)
    base = [c for c in classes if not c['subclass_of']]
    subs = [c for c in classes if c['subclass_of']]
    feats = [convert_feat(f) for f in fetch('feats', cache)]
    feat_slugs = {f['slug'] for f in feats}
    write('class', [convert_class(c, items) for c in base])
    write('subclass', [convert_subclass(c) for c in subs])
    write('species', [convert_species(s) for s in fetch('species', cache)])
    write('background', [convert_background(b, items, feat_slugs) for b in fetch('backgrounds', cache)])
    write('feat', feats)
    print('\nReport:')
    print('\n'.join(REPORT.lines) or '(nothing unmapped)')


if __name__ == '__main__':
    main()
