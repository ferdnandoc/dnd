import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ENTRY_CATEGORIES } from './kinds'
import { classProgressionTable, describeEntry, describeItemData, describeSpellData, formatValue, labelOfKey, slugToName } from './detail'

const tpl = (file: string): Record<string, unknown>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../docs/compendium-templates', file), 'utf8'))

describe('labelOfKey', () => {
  it('turns underscores into spaces and capitalizes the first letter', () => {
    expect(labelOfKey('second_wind_uses')).toBe('Second wind uses')
    expect(labelOfKey('effect_md')).toBe('Effect md')
    expect(labelOfKey('dc')).toBe('Dc')
  })
})

describe('slugToName', () => {
  it('drops the srd prefix and capitalizes words', () => {
    expect(slugToName('srd_chain-mail')).toBe('Chain mail')
    expect(slugToName('xmm_goblin_boss')).toBe('Goblin boss')
  })
})

describe('formatValue', () => {
  it('formats scalars, lists and objects without JSON', () => {
    expect(formatValue('x')).toBe('x')
    expect(formatValue(3)).toBe('3')
    expect(formatValue(true)).toBe('Yes')
    expect(formatValue(false)).toBe('No')
    expect(formatValue(null)).toBe('')
    expect(formatValue(['a', 'b'])).toBe('a, b')
    expect(formatValue({ walk: 30, fly: 60 })).toBe('Walk 30, Fly 60')
    expect(formatValue([{ name: 'Pit', dc: 12 }])).toBe('Name Pit, Dc 12')
    expect(formatValue({ a: { b: 1 } })).toBe('A: B 1')
  })
})

describe('classProgressionTable', () => {
  it('builds 20 rows with the template class', () => {
    const fighter = tpl('class.json')[0]
    const t = classProgressionTable(fighter)!
    expect(t.rows).toHaveLength(20)
    expect(t.columns.slice(0, 3)).toEqual(['Level', 'Proficiency Bonus', 'Class Features'])
    expect(t.columns).toContain('Second Wind')
    expect(t.rows[0][0]).toBe('1')
    expect(t.rows[0][1]).toBe('+2')
    expect(t.rows[19][1]).toBe('+6')
    expect(t.rows[0][2]).toContain('Fighting')
  })

  it('uses labels for extra columns, falls back to the key, and shows booleans and nulls', () => {
    const t = classProgressionTable({
      columns_labels: { rages: 'Rages' },
      features: [{ key: 'rage', name: 'Rage', level: 1, desc: '' }],
      progression: Array.from({ length: 20 }, (_, i) => ({
        level: i + 1,
        proficiency_bonus: 2 + Math.floor(i / 4),
        features: i === 0 ? ['rage', 'unknown-feature'] : [],
        columns: i === 0 ? { rages: 2, rage_damage: '+2', flag: true } : { rages: null, rage_damage: '+2', flag: false },
      })),
    })!
    expect(t.columns.slice(3)).toEqual(['Rages', 'Rage damage', 'Flag'])
    expect(t.rows[0].slice(2)).toEqual(['Rage, Unknown feature', '2', '+2', 'Yes'])
    expect(t.rows[1].slice(2)).toEqual(['-', '-', '+2', 'No'])
  })

  it('adds the spellcasting columns of a caster', () => {
    const arr = (f: (i: number) => number) => Array.from({ length: 20 }, (_, i) => f(i))
    const t = classProgressionTable({
      features: [],
      spellcasting: {
        ability: 'int',
        cantrips_known: arr(() => 3),
        prepared_spells: arr((i) => i + 4),
        slots: { '1': arr(() => 2), '2': arr((i) => (i >= 2 ? 2 : 0)), '9': arr(() => 0) },
      },
      progression: Array.from({ length: 20 }, (_, i) => ({ level: i + 1, proficiency_bonus: 2, features: [] })),
    })!
    expect(t.columns.slice(3)).toEqual(['Cantrips', 'Prepared Spells', '1st', '2nd'])
    expect(t.rows[0].slice(3)).toEqual(['3', '4', '2', '-'])
    expect(t.rows[2].slice(3)).toEqual(['3', '6', '2', '2'])
  })

  it('does not repeat a spellcasting column the class already lists', () => {
    const arr = Array.from({ length: 20 }, () => 3)
    const t = classProgressionTable({
      features: [],
      columns_labels: { cantrips: 'Cantrips' },
      spellcasting: { ability: 'cha', cantrips_known: arr },
      progression: Array.from({ length: 20 }, (_, i) => ({
        level: i + 1,
        proficiency_bonus: 2,
        features: [],
        columns: { cantrips: 3 },
      })),
    })!
    expect(t.columns.filter((c) => c === 'Cantrips')).toHaveLength(1)
  })

  it('returns null without a usable progression', () => {
    expect(classProgressionTable({})).toBeNull()
    expect(classProgressionTable({ progression: 'x' })).toBeNull()
    expect(classProgressionTable({ progression: [] })).toBeNull()
  })
})

describe('describeEntry', () => {
  it('describes a class option', () => {
    const v = describeEntry('class-option', {
      option_kind: 'eldritch-invocation',
      class_slugs: ['warlock'],
      benefits: [{ key: 'x', name: 'Agonizing Blast', desc: 'Add Cha.' }],
      prerequisite: 'Level 2 Warlock',
      repeatable: true,
      cost: { resource: 'sorcery-points', amount: 2 },
    })
    expect(v.fields).toEqual([
      { label: 'Option type', value: 'Eldritch invocation' },
      { label: 'Classes', value: 'warlock', refs: [{ kind: 'class', slug: 'warlock', label: 'Warlock' }] },
      { label: 'Prerequisite', value: 'Level 2 Warlock' },
      { label: 'Repeatable', value: 'Yes' },
      { label: 'Cost', value: '2 sorcery points' },
    ])
    expect(v.sections).toEqual([{ title: 'Benefits', items: [{ name: 'Agonizing Blast', desc: 'Add Cha.' }] }])
  })

  it('describes a 2024 feat', () => {
    const v = describeEntry('feat', {
      feat_category: 'general',
      prerequisite: 'Level 4+',
      ability_score_increase: { options: ['str', 'dex'], amount: 1, max: 20 },
      benefits: [{ key: 'b', name: 'Benefit', desc: 'You gain a thing.' }],
    })
    expect(v.fields.map((f) => [f.label, f.value])).toEqual([
      ['Category', 'General'],
      ['Prerequisite', 'Level 4+'],
      ['Ability score increase', 'Strength or Dexterity +1 (max 20)'],
    ])
  })

  it('describes a 2024 background with resolved names', () => {
    const v = describeEntry('background', {
      skill_proficiencies: ['insight', 'sleight_of_hand'],
      ability_score_options: ['str', 'dex', 'int'],
      origin_feat_slug: 'alert',
      tool_proficiency: { slug: 'srd_thieves-tools' },
      starting_equipment: [
        { option: 'A', items: [{ slug: 'srd_dagger', quantity: 2 }], gold_gp: 15 },
        { option: 'B', items: [], gold_gp: 50 },
      ],
    })
    const by = Object.fromEntries(v.fields.map((f) => [f.label, f]))
    expect(by['Skill proficiencies'].value).toBe('Insight, Sleight of Hand')
    expect(by['Ability scores'].value).toBe('Strength, Dexterity, Intelligence')
    expect(by['Origin feat'].refs).toEqual([{ kind: 'feat', slug: 'alert', label: 'Alert' }])
    expect(by['Tool proficiency'].value).toBe('Thieves tools')
    expect(by['Starting equipment'].value).toBe('A: Dagger x2, 15 gp; B: 50 gp')
  })

  it('describes a 2014 background feature as a section', () => {
    const v = describeEntry('background', {
      skill_proficiencies: ['insight'],
      feature: { name: 'Shelter of the Faithful', desc: 'You get shelter.' },
      languages: { choose: 2 },
    })
    expect(v.sections).toEqual([{ title: 'Feature', items: [{ name: 'Shelter of the Faithful', desc: 'You get shelter.' }] }])
    expect(v.fields.find((f) => f.label === 'Languages')?.value).toBe('Choose 2')
  })

  it('describes a species with lineages', () => {
    const v = describeEntry('species', {
      creature_type: 'humanoid',
      size_options: ['medium', 'small'],
      speed: { walk: 30, fly: 30 },
      traits: [{ key: 'dv', name: 'Darkvision', desc: '60 ft.' }],
      lineage_options: [{ key: 'high', name: 'High Elf', traits: [{ key: 'c', name: 'Cantrip', desc: 'Prestidigitation.' }] }],
      lifespan: 'About 750 years',
    })
    const by = Object.fromEntries(v.fields.map((f) => [f.label, f.value]))
    expect(by['Creature type']).toBe('Humanoid')
    expect(by['Size']).toBe('Medium or Small')
    expect(by['Speed']).toBe('Walk 30 ft., Fly 30 ft.')
    expect(by['Lifespan']).toBe('About 750 years')
    expect(v.sections.map((s) => s.title)).toEqual(['Traits', 'Lineage: High Elf'])
    expect(v.sections[1].items[0].name).toBe('Cantrip')
  })

  it('describes a language', () => {
    const v = describeEntry('language', {
      language_rarity: 'rare',
      typical_speakers: 'Fiends',
      script: 'Infernal',
      dialects: ['Aquan', 'Auran'],
      sign_language: false,
    })
    expect(v.fields.map((f) => [f.label, f.value])).toEqual([
      ['Rarity', 'Rare'],
      ['Typical speakers', 'Fiends'],
      ['Script', 'Infernal'],
      ['Dialects', 'Aquan, Auran'],
    ])
  })

  it('describes a subclass with its features by level', () => {
    const v = describeEntry('subclass', {
      class_slug: 'fighter',
      features: [
        { key: 'b', name: 'Second', level: 7, desc: 'two' },
        { key: 'a', name: 'First', level: 3, desc: 'one' },
      ],
      granted_spells: [{ level: 3, spell_slugs: ['shield'] }],
    })
    expect(v.fields[0]).toEqual({ label: 'Class', value: 'fighter', refs: [{ kind: 'class', slug: 'fighter', label: 'Fighter' }] })
    expect(v.sections[0].items.map((i) => [i.name, i.level])).toEqual([
      ['First', 3],
      ['Second', 7],
    ])
    expect(v.fields.find((f) => f.label === 'Granted spells')?.value).toBe('Level 3: Shield')
  })

  it('falls back to labeled fields for any other category, without JSON', () => {
    const v = describeEntry('table', {
      severity: 'deadly',
      level_min: 5,
      effect_md: 'It **bites**.',
      save: { ability: 'dex', dc: 13 },
      damage: [{ dice: '2d10', type: 'piercing' }],
      extra: { note: 'x y' },
    })
    const by = Object.fromEntries(v.fields.map((f) => [f.label, f]))
    expect(by['Severity'].value).toBe('Deadly')
    expect(by['Level min'].value).toBe('5')
    expect(by['Effect'].md).toBe(true)
    expect(by['Effect'].value).toBe('It **bites**.')
    expect(by['Save'].value).toBe('Ability dex, Dc 13')
    expect(by['Damage'].value).toBe('Dice 2d10, Type piercing')
    expect(by['Note'].value).toBe('x y')
    for (const f of v.fields) expect(f.value).not.toMatch(/[{}\[\]\"]/)
  })

  it('describes a condition with exhaustion levels', () => {
    const v = describeEntry('condition', {
      condition_key: 'exhaustion',
      condition_kind: 'condition',
      rules_md: 'Stacks.',
      levels: [
        { level: 1, effect: 'Small penalty.' },
        { level: 10, effect: 'Death.' },
      ],
      ends_md: 'Long Rest.',
    })
    const by = Object.fromEntries(v.fields.map((f) => [f.label, f]))
    expect(by['Kind'].value).toBe('Condition')
    expect(by['Rules'].md).toBe(true)
    expect(by['Ends'].value).toBe('Long Rest.')
    expect(v.sections[0].title).toBe('Levels')
    expect(v.sections[0].items.map((i) => [i.name, i.desc])).toEqual([
      ['Level 1', 'Small penalty.'],
      ['Level 10', 'Death.'],
    ])
  })

  it('describes a disease, an action and a hazard in plain text', () => {
    const disease = describeEntry('disease', {
      disease_kind: 'contagion',
      effect_md: 'x',
      save: { ability: 'con', dc: 15 },
      cure_md: 'Ointment.',
    })
    const d = Object.fromEntries(disease.fields.map((f) => [f.label, f.value]))
    expect(d['Kind']).toBe('Contagion')
    expect(d['Save']).toBe('DC 15 Constitution saving throw')

    const action = describeEntry('action', {
      action_time: 'bonus-action',
      rules_md: 'x',
      check: { ability: 'dex', skill: 'stealth', dc: 15 },
      related_conditions: ['hidden'],
      combat_only: true,
    })
    const a = Object.fromEntries(action.fields.map((f) => [f.label, f.value]))
    expect(a['Action time']).toBe('Bonus action')
    expect(a['Check']).toBe('Dexterity (Stealth) DC 15')
    expect(a['Related conditions']).toBe('Hidden')
    expect(a['Combat only']).toBe('Yes')

    const hazard = describeEntry('hazard', {
      hazard_kind: 'environment',
      effect_md: 'x',
      interval: 'hour',
      damage: [{ dice: '1d6', type: 'cold' }],
      exhaustion: 1,
      area: { shape: 'sphere', size_ft: 60 },
      detect: { skill: 'survival', dc: 12 },
    })
    const h = Object.fromEntries(hazard.fields.map((f) => [f.label, f.value]))
    expect(h['Damage']).toBe('1d6 cold')
    expect(h['Exhaustion']).toBe('1 level')
    expect(h['Area']).toBe('60 ft sphere')
    expect(h['Detect']).toBe('Survival DC 12')
    for (const f of [...disease.fields, ...action.fields, ...hazard.fields]) expect(f.value).not.toMatch(/[{}\[\]"]/)
  })

  it('describes a trap with levels, saves and scaling', () => {
    const v = describeEntry('trap', {
      severity: 'deadly',
      level_min: 5,
      level_max: 10,
      trigger: 'Pressure plate.',
      duration: 'Instantaneous',
      effect_md: 'It **bites**.',
      save: { ability: 'dex', dc: 13 },
      attack: { bonus: 6 },
      damage: [{ dice: '2d10', type: 'piercing' }],
      detect: [{ action: 'search', ability: 'wis', skill: 'perception', dc: 13 }],
      disarm: [{ ability: 'dex', tool: 'thieves-tools', dc: 15 }],
      scaling: [{ level_min: 11, level_max: 16, dc: 15, damage: [{ dice: '4d10', type: 'piercing' }] }],
      extra: { note: 'x y' },
    })
    const by = Object.fromEntries(v.fields.map((f) => [f.label, f]))
    expect(by['Severity'].value).toBe('Deadly')
    expect(by['Levels'].value).toBe('5-10')
    expect(by['Effect'].md).toBe(true)
    expect(by['Save'].value).toBe('DC 13 Dexterity saving throw')
    expect(by['Attack'].value).toBe('+6 to hit')
    expect(by['Damage'].value).toBe('2d10 piercing')
    expect(by['Detect'].value).toBe('Wisdom (Perception) DC 13')
    expect(by['Disarm'].value).toBe('Dexterity DC 15, with Thieves tools')
    expect(by['Note'].value).toBe('x y')
    expect(v.sections[0].items).toEqual([{ name: 'Levels 11-16', desc: 'DC 15, 4d10 piercing' }])
  })

  it('describes an object, a vehicle, a property and a deck', () => {
    const obj = describeEntry('object', {
      object_kind: 'structure',
      object_size: 'large',
      armor_class: 19,
      hit_points: { dice: '5d10', average: 27 },
      damage_threshold: 5,
      damage_immunities: ['poison', 'psychic'],
      actions: [{ name: 'Bolt', desc: 'Hits hard.' }],
    })
    const o = Object.fromEntries(obj.fields.map((f) => [f.label, f.value]))
    expect(o['Size']).toBe('Large')
    expect(o['Armor class']).toBe('19')
    expect(o['Hit points']).toBe('27 (5d10)')
    expect(o['Damage immunities']).toBe('poison, psychic')
    expect(obj.sections[0]).toEqual({ title: 'Actions', items: [{ name: 'Bolt', desc: 'Hits hard.' }] })

    const veh = describeEntry('vehicle', {
      vehicle_kind: 'water',
      speed: { mph: 2 },
      armor_class: 15,
      hit_points: 300,
      crew: 20,
      passengers: 20,
      cargo_tons: 100,
      dimensions: { length_ft: 120, width_ft: 20 },
      token_size: { cells: 20 },
      travel_pace: 48,
      cost_gp: 10000,
      item_slug: 'srd_sailing-ship',
      components: [{ name: 'Hull', armor_class: 15, hit_points: 300, damage_threshold: 15 }],
    })
    const v = Object.fromEntries(veh.fields.map((f) => [f.label, f]))
    expect(v['Speed'].value).toBe('2 mph')
    expect(v['Cargo'].value).toBe('100 tons')
    expect(v['Dimensions'].value).toBe('120 ft by 20 ft')
    expect(v['Token size'].value).toBe('20 cells')
    expect(v['Travel pace'].value).toBe('48 miles per day')
    expect(v['Item'].value).toBe('Sailing ship')
    expect(v['Item'].refs).toEqual([{ kind: 'item', slug: 'srd_sailing-ship', label: 'Sailing ship' }])
    expect(veh.sections[0].items).toEqual([{ name: 'Hull', desc: 'AC 15, HP 300, damage threshold 15' }])

    const prop = describeEntry('item-property', { property_kind: 'mastery', rules_md: 'Knock prone.' })
    expect(prop.fields).toEqual([
      { label: 'Kind', value: 'Mastery' },
      { label: 'Rules', value: 'Knock prone.', md: true },
    ])

    const deck = describeEntry('deck', { rarity: 'rare', draw_die: '1d6', cards: [{ key: 'a', name: 'A' }] })
    expect(deck.fields.map((f) => [f.label, f.value])).toEqual([
      ['Rarity', 'Rare'],
      ['Draw die', '1d6'],
    ])
  })

  it('describes the world categories of the DM in plain text', () => {
    const deity = describeEntry('deity', {
      pantheon: 'Tidewatch Pantheon',
      alignment: 'neutral good',
      domains: ['tempest', 'life'],
      rank: 'greater',
      titles: ['A', 'B'],
    })
    const d = Object.fromEntries(deity.fields.map((f) => [f.label, f.value]))
    expect(d['Domains']).toBe('Tempest, Life')
    expect(d['Rank']).toBe('Greater')
    expect(d['Titles']).toBe('A, B')

    const cult = describeEntry('cult', {
      goals_md: 'Rule **all**.',
      typical_members: 'Smugglers',
      deity_slug: 'homebrew_ilvara',
      boon_slugs: ['homebrew_ember-pact'],
      ranks: [{ name: 'Wick', desc: 'New.' }],
      hooks_table: 'homebrew_hooks',
    })
    const c = Object.fromEntries(cult.fields.map((f) => [f.label, f]))
    expect(c['Goals'].md).toBe(true)
    expect(c['Deity'].refs).toEqual([{ kind: 'deity', slug: 'homebrew_ilvara', label: 'Ilvara' }])
    expect(c['Boons'].refs?.[0]).toMatchObject({ kind: 'boon', slug: 'homebrew_ember-pact' })
    expect(c['Hooks table'].refs?.[0].kind).toBe('table')
    expect(cult.sections[0]).toEqual({ title: 'Ranks', items: [{ name: 'Wick', desc: 'New.' }] })

    const boon = describeEntry('boon', {
      boon_kind: 'fiendish',
      granted_by: 'A spirit',
      benefits: [{ key: 'a', name: 'Ember', desc: 'Fire.', uses: { count: 1, recharge: 'long' } }],
      drawbacks_md: 'Cold.',
    })
    expect(boon.fields.find((f) => f.label === 'Kind')?.value).toBe('Fiendish')
    expect(boon.fields.find((f) => f.label === 'Drawbacks')?.md).toBe(true)
    expect(boon.sections[0].items[0]).toMatchObject({ name: 'Ember', meta: '1 use, recharges on long rest' })

    const gift = describeEntry('gift', {
      gift_kind: 'mark-of-prestige',
      rarity: 'rare',
      uses: { count: 1, then: 'vanishes' },
      benefits: [{ key: 'a', name: 'Steady', desc: 'x' }],
    })
    const g = Object.fromEntries(gift.fields.map((f) => [f.label, f.value]))
    expect(g['Kind']).toBe('Mark of prestige')
    expect(g['Uses']).toBe('1, then it vanishes')

    const facility = describeEntry('bastion-facility', {
      facility_kind: 'special',
      level: 5,
      space: 'roomy',
      orders: ['maintain', 'research'],
      desc_md: 'A tower.',
      enlarge: { to_space: 'vast', cost_gp: 500, time_days: 14 },
      order_options: [{ order: 'research', name: 'Chart', desc: 'Maps.', time_days: 7, cost_gp: 50 }],
    })
    const f = Object.fromEntries(facility.fields.map((x) => [x.label, x.value]))
    expect(f['Level']).toBe('5')
    expect(f['Orders']).toBe('Maintain, Research')
    expect(f['Enlarge']).toBe('to vast, 500 gp, 14 days')
    expect(facility.sections[0].items[0].meta).toBe('Research, 7 days, 50 gp')
    expect(describeEntry('bastion-facility', { level: 0 }).fields[0].value).toBe('Basic')

    const psionic = describeEntry('psionic', {
      psionic_kind: 'discipline',
      order: 'quiet-flame',
      class_slugs: ['wizard'],
      psi_limit: 3,
      modes: [{ name: 'Glow', cost: { resource: 'psi-points', amount: 1 }, duration: '1 minute', concentration: true, desc: 'x' }],
    })
    const p = Object.fromEntries(psionic.fields.map((x) => [x.label, x]))
    expect(p['Order'].value).toBe('Quiet flame')
    expect(p['Classes'].refs?.[0]).toMatchObject({ kind: 'class', slug: 'wizard' })
    expect(psionic.sections[0].items[0].meta).toBe('1 psi points, 1 minute, concentration')

    for (const f of [...deity.fields, ...cult.fields, ...boon.fields, ...gift.fields, ...facility.fields, ...psionic.fields]) {
      expect(f.value).not.toMatch(/[{}\[\]"]/)
    }
  })

  it('describes the structured data of a magic item and a tool', () => {
    const v = describeItemData({
      magic: {
        bonus: 2,
        charges: { max: 7, recharge: 'dawn', recharge_dice: '1d6+1' },
        spells: [{ slug: 'fireball', charges: 3 }],
        cursed: true,
        variant_of: 'srd_weapon',
      },
      tool: { ability: 'dex', utilize_md: 'Pick a lock.', craft: ['srd_lock'] },
      other: 'x',
    })
    const by = Object.fromEntries(v.fields.map((f) => [f.label, f]))
    expect(by['Bonus'].value).toBe('+2')
    expect(by['Charges'].value).toBe('7 (recharges at dawn, regains 1d6+1)')
    expect(by['Spells'].value).toBe('Fireball (3 charges)')
    expect(by['Spells'].refs).toEqual([{ kind: 'spell', slug: 'fireball', label: 'Fireball' }])
    expect(by['Cursed'].value).toBe('Yes')
    expect(by['Variant of'].refs?.[0]).toMatchObject({ kind: 'item', slug: 'srd_weapon' })
    expect(by['Tool ability'].value).toBe('Dexterity')
    expect(by['Utilize'].md).toBe(true)
    expect(by['Craft'].refs?.[0].slug).toBe('srd_lock')
    expect(describeItemData(null).fields).toEqual([])
    expect(describeItemData({ magic: 5, tool: [] }).fields).toEqual([])
    expect(describeItemData({ magic: { charges: { max: 3, recharge: 'none' } } }).fields[0].value).toBe('3 (does not recharge)')
  })

  it('describes the structured data of a spell', () => {
    const v = describeSpellData({
      area: { shape: 'sphere', size_ft: 20 },
      save_ability: 'dex',
      attack: 'ranged',
      damage: [{ dice: '8d6', type: 'fire' }],
      scaling: { kind: 'slot', dice: '1d6' },
    })
    expect(Object.fromEntries(v.fields.map((f) => [f.label, f.value]))).toEqual({
      Area: '20 ft sphere',
      'Saving throw': 'Dexterity saving throw',
      Attack: 'Ranged spell attack',
      Damage: '8d6 fire',
      Scaling: '1d6 more per slot level above',
    })
    expect(describeSpellData({}).fields).toEqual([])
    expect(describeSpellData('x').fields).toEqual([])
  })

  it('never throws on odd data', () => {
    for (const cat of ENTRY_CATEGORIES) {
      expect(() =>
        describeEntry(cat, { benefits: 5, traits: 'x', features: [null, 3], speed: [], skill_proficiencies: {}, save: 5, damage: 'x', levels: 3, scaling: [null], detect: 'x', area: [], check: 3 }),
      ).not.toThrow()
    }
  })
})

describe('rowSubtitle', () => {
  it('summarizes each kind', async () => {
    const { rowSubtitle } = await import('./detail')
    expect(rowSubtitle('monster', { size: 'small', creature_type: 'fey', challenge_rating: '1/4' })).toBe('Small - fey - CR 1/4')
    expect(rowSubtitle('spell', { level: 0, school: 'evocation' })).toBe('Cantrip - Evocation')
    expect(rowSubtitle('spell', { level: 3, school: 'evocation' })).toBe('Level 3 - Evocation')
    expect(rowSubtitle('item', { category: 'wondrous-item', rarity: 'rare' })).toBe('Wondrous item - Rare')
    expect(rowSubtitle('feat', { subtype: 'origin', level: null })).toBe('Origin')
    expect(rowSubtitle('trap', { subtype: 'deadly', level: 5 })).toBe('Deadly - Level 5')
    expect(rowSubtitle('class', {})).toBe('')
  })
})
