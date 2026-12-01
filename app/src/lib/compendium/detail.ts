import { ABILITIES, SKILLS } from '@/lib/dnd'
import type { EntryCategory } from './kinds'

/**
 * Pure helpers that turn the `data` of a stored entry into labeled fields and
 * feature sections for the browser. They never throw on odd data: a value of
 * the wrong shape is skipped.
 */

export type Ref = { kind: string; slug: string; label: string }
export type DetailField = { label: string; value: string; md?: boolean; refs?: Ref[] }
export type DetailItem = { name: string; desc: string; level?: number; meta?: string }
export type DetailSection = { title: string; items: DetailItem[] }
export type EntryView = { fields: DetailField[]; sections: DetailSection[] }

type Rec = Record<string, unknown>

function isRec(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : []
}
function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v : null
}
function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}
function strs(v: unknown): string[] {
  return arr(v).filter((s): s is string => typeof s === 'string' && s !== '')
}

function humanize(v: string): string {
  const s = v.replace(/[-_]+/g, ' ').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Label of a data key: underscores become spaces and the first letter is capitalized. */
export function labelOfKey(key: string): string {
  return humanize(key)
}

/** Readable name of a slug: `srd_chain-mail` gives `Chain mail`. */
export function slugToName(slug: string): string {
  return humanize(slug.replace(/^[a-z0-9]+_(?=[a-z0-9])/, ''))
}

const ABILITY_NAME = Object.fromEntries(ABILITIES.map((a) => [a.key, a.label]))
const SKILL_NAME = Object.fromEntries(SKILLS.map((s) => [s.key, s.label]))

function abilityName(k: string): string {
  return ABILITY_NAME[k] ?? humanize(k)
}
function skillName(k: string): string {
  return SKILL_NAME[k] ?? humanize(k)
}

function scalarText(v: unknown): string | null {
  if (typeof v === 'string') return v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  return null
}

/** Readable text for any value (never JSON). */
export function formatValue(v: unknown): string {
  const s = scalarText(v)
  if (s !== null) return s
  if (Array.isArray(v)) {
    const parts = v.map(formatValue).filter((p) => p !== '')
    return parts.join(v.some((x) => isRec(x) || Array.isArray(x)) ? '; ' : ', ')
  }
  if (isRec(v)) {
    return Object.entries(v)
      .map(([k, inner]) => {
        const text = formatValue(inner)
        if (text === '') return ''
        return scalarText(inner) !== null ? `${labelOfKey(k)} ${text}` : `${labelOfKey(k)}: ${text}`
      })
      .filter((p) => p !== '')
      .join(', ')
  }
  return ''
}

function items(v: unknown): DetailItem[] {
  const out: DetailItem[] = []
  for (const f of arr(v)) {
    if (!isRec(f)) continue
    const name = str(f.name)
    if (!name) continue
    const item: DetailItem = { name, desc: typeof f.desc === 'string' ? f.desc : '' }
    const level = num(f.level)
    if (level !== null) item.level = level
    if (isRec(f.uses)) {
      const u = f.uses
      const bits = [
        num(u.count) !== null ? `${u.count} use${u.count === 1 ? '' : 's'}` : str(u.formula),
        str(u.recharge) ? `recharges on ${u.recharge === 'short' || u.recharge === 'long' ? `${u.recharge} rest` : u.recharge}` : null,
      ].filter(Boolean)
      if (bits.length) item.meta = bits.join(', ')
    }
    out.push(item)
  }
  return out
}

function byLevel(list: DetailItem[]): DetailItem[] {
  return list
    .map((it, i) => ({ it, i }))
    .sort((a, b) => (a.it.level ?? 0) - (b.it.level ?? 0) || a.i - b.i)
    .map((x) => x.it)
}

function refOf(kind: string, slug: string): Ref {
  return { kind, slug, label: slugToName(slug) }
}

function equipmentText(v: unknown): string | null {
  const parts: string[] = []
  for (const opt of arr(v)) {
    if (!isRec(opt)) continue
    const things = arr(opt.items)
      .filter(isRec)
      .map((it) => {
        const slug = str(it.slug)
        if (!slug) return null
        const q = num(it.quantity)
        return q !== null && q > 1 ? `${slugToName(slug)} x${q}` : slugToName(slug)
      })
      .filter((x): x is string => x !== null)
    const gold = num(opt.gold_gp)
    if (gold !== null) things.push(`${gold} gp`)
    const label = str(opt.option)
    if (things.length || label) parts.push(`${label ? `${label}: ` : ''}${things.join(', ')}`.trim())
  }
  return parts.length ? parts.join('; ') : null
}

function toolText(v: unknown): string | null {
  if (!isRec(v)) return null
  const slug = str(v.slug)
  if (slug) return slugToName(slug)
  const n = num(v.choose)
  if (n !== null) {
    const from = strs(v.from).map(slugToName)
    return `Choose ${n}${from.length ? `: ${from.join(', ')}` : ''}`
  }
  return null
}

function speedText(v: unknown): string | null {
  if (!isRec(v)) return null
  const parts = Object.entries(v)
    .filter(([, n]) => typeof n === 'number')
    .map(([k, n]) => `${humanize(k)} ${n} ft.`)
  return parts.length ? parts.join(', ') : null
}

class Builder {
  fields: DetailField[] = []
  sections: DetailSection[] = []
  field(label: string, value: string | null | undefined, extra?: Partial<DetailField>) {
    if (value === null || value === undefined || value === '') return
    this.fields.push({ label, value, ...extra })
  }
  yes(label: string, v: unknown) {
    if (v === true) this.field(label, 'Yes')
  }
  section(title: string, list: DetailItem[]) {
    if (list.length) this.sections.push({ title, items: list })
  }
  view(): EntryView {
    return { fields: this.fields, sections: this.sections }
  }
}

function abilityScoreIncrease(v: unknown): string | null {
  if (!isRec(v)) return null
  const options = strs(v.options).map(abilityName)
  if (options.length === 0) return null
  const amount = num(v.amount)
  const max = num(v.max)
  return `${options.join(' or ')}${amount !== null ? ` +${amount}` : ''}${max !== null ? ` (max ${max})` : ''}`
}

function featPrereqRule(v: unknown): string | null {
  if (!isRec(v)) return null
  const bits: string[] = []
  if (num(v.level) !== null) bits.push(`Level ${v.level}+`)
  if (isRec(v.abilities)) {
    for (const [k, n] of Object.entries(v.abilities)) if (typeof n === 'number') bits.push(`${abilityName(k)} ${n}+`)
  }
  strs(v.feats).forEach((s) => bits.push(slugToName(s)))
  if (str(v.class_feature)) bits.push(String(v.class_feature))
  if (v.spellcasting === true) bits.push('Spellcasting')
  if (str(v.proficiency)) bits.push(String(v.proficiency))
  return bits.length ? bits.join(', ') : null
}

function describeClass(d: Rec, b: Builder) {
  const hit = num(d.hit_die)
  b.field('Hit die', hit !== null ? `d${hit}` : null)
  b.field('Primary abilities', strs(d.primary_abilities).map(abilityName).join(', '))
  b.field('Saving throws', strs(d.saving_throw_proficiencies).map(abilityName).join(', '))
  if (isRec(d.skill_choices)) {
    const n = num(d.skill_choices.count)
    const from = strs(d.skill_choices.from).map(skillName)
    if (n !== null) b.field('Skills', `Choose ${n}${from.length ? ` from ${from.join(', ')}` : ''}`)
  }
  b.field('Armor', strs(d.armor_proficiencies).map(humanize).join(', '))
  b.field('Weapons', strs(d.weapon_proficiencies).map(humanize).join(', '))
  const tools = arr(d.tool_proficiencies).map(toolText).filter(Boolean)
  b.field('Tools', tools.join('; '))
  b.field('Starting equipment', equipmentText(d.starting_equipment))
  const sub = num(d.subclass_level)
  b.field('Subclass', sub !== null ? `Choose at level ${sub}` : null)
  if (isRec(d.spellcasting)) {
    const s = d.spellcasting
    const bits = [
      str(s.ability) ? `${abilityName(String(s.ability))} spellcasting` : null,
      str(s.kind) ? `${humanize(String(s.kind))} spells` : null,
      str(s.spell_list) ? `${humanize(String(s.spell_list))} list` : null,
      s.ritual_casting === true ? 'ritual casting' : null,
      str(s.focus) ? `focus: ${s.focus}` : null,
    ].filter(Boolean)
    b.field('Spellcasting', bits.join(', '))
  }
  if (isRec(d.multiclass)) {
    const pre = isRec(d.multiclass.prerequisites)
      ? Object.entries(d.multiclass.prerequisites)
          .filter(([, n]) => typeof n === 'number')
          .map(([k, n]) => `${abilityName(k)} ${n}`)
          .join(', ')
      : ''
    b.field('Multiclassing', pre ? `Requires ${pre}` : null)
  }

  // Features by the level they arrive: own `level`, else the first progression row that lists them.
  const first: Record<string, number> = {}
  for (const row of arr(d.progression)) {
    if (!isRec(row)) continue
    const lvl = num(row.level)
    if (lvl === null) continue
    for (const k of strs(row.features)) if (!(k in first)) first[k] = lvl
  }
  const feats = arr(d.features)
    .filter(isRec)
    .map((f) => {
      const [it] = items([f])
      if (!it) return null
      const key = str(f.key)
      if (it.level === undefined && key && key in first) it.level = first[key]
      return it
    })
    .filter((x): x is DetailItem => x !== null)
  b.section('Class features', byLevel(feats))
}

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th']

/** The 20-level table of a class, from `progression`, `columns`, `columns_labels` and the spellcasting arrays. */
export function classProgressionTable(d: Rec): { columns: string[]; rows: string[][] } | null {
  const prog = arr(d.progression).filter(isRec)
  if (prog.length === 0) return null

  const names: Record<string, string> = {}
  for (const f of arr(d.features)) {
    if (isRec(f) && str(f.key) && str(f.name)) names[String(f.key)] = String(f.name)
  }
  const labels = isRec(d.columns_labels) ? d.columns_labels : {}

  const colKeys: string[] = []
  for (const row of prog) {
    if (isRec(row.columns)) for (const k of Object.keys(row.columns)) if (!colKeys.includes(k)) colKeys.push(k)
  }
  const colLabels = colKeys.map((k) => (typeof labels[k] === 'string' ? (labels[k] as string) : labelOfKey(k)))

  // Spellcasting columns, unless the class already lists one with the same name.
  const taken = new Set([...colKeys, ...colLabels].map((s) => s.toLowerCase().replace(/[\s_-]+/g, '')))
  const spell: { label: string; at: (i: number) => string }[] = []
  const sc = isRec(d.spellcasting) ? d.spellcasting : null
  const level20 = (v: unknown): number[] | null => (Array.isArray(v) && v.length === 20 && v.every((n) => typeof n === 'number') ? (v as number[]) : null)
  const addSpell = (label: string, values: number[] | null, hideZero = false) => {
    if (!values) return
    if (taken.has(label.toLowerCase().replace(/[\s_-]+/g, ''))) return
    if (values.every((n) => n === 0)) return
    spell.push({ label, at: (i) => (hideZero && values[i] === 0 ? '-' : String(values[i])) })
  }
  if (sc) {
    addSpell('Cantrips', level20(sc.cantrips_known))
    addSpell('Prepared Spells', level20(sc.prepared_spells))
    addSpell('Spells Known', level20(sc.spells_known))
    if (isRec(sc.slots)) {
      for (let n = 1; n <= 9; n++) addSpell(ORDINAL[n - 1], level20(sc.slots[String(n)]), true)
    }
    addSpell('Spell Slots', level20(sc.pact_slots))
    addSpell('Slot Level', level20(sc.pact_slot_level))
  }

  const columns = ['Level', 'Proficiency Bonus', 'Class Features', ...colLabels, ...spell.map((s) => s.label)]
  const rows = prog.map((row, i) => {
    const pb = num(row.proficiency_bonus)
    const feats = strs(row.features).map((k) => names[k] ?? labelOfKey(k))
    const cols = isRec(row.columns) ? row.columns : {}
    return [
      String(num(row.level) ?? i + 1),
      pb !== null ? `+${pb}` : '-',
      feats.length ? feats.join(', ') : '-',
      ...colKeys.map((k) => {
        const v = cols[k]
        return v === null || v === undefined || v === '' ? '-' : (scalarText(v) ?? '-')
      }),
      ...spell.map((s) => s.at(i)),
    ]
  })
  return { columns, rows }
}

function describeSubclass(d: Rec, b: Builder) {
  const cls = str(d.class_slug)
  if (cls) b.field('Class', cls, { refs: [refOf('class', cls)] })
  const granted = arr(d.granted_spells)
    .filter(isRec)
    .map((g) => `Level ${g.level}: ${strs(g.spell_slugs).map(slugToName).join(', ')}`)
  b.field('Granted spells', granted.join('; '))
  b.section('Features', byLevel(items(d.features)))
}

function describeFeat(d: Rec, b: Builder) {
  const cat = str(d.feat_category)
  b.field('Category', cat ? humanize(cat) : null)
  b.field('Prerequisite', str(d.prerequisite) ?? featPrereqRule(d.prerequisite_rule))
  b.yes('Repeatable', d.repeatable)
  b.field('Ability score increase', abilityScoreIncrease(d.ability_score_increase))
  b.section('Benefits', items(d.benefits))
}

function describeBackground(d: Rec, b: Builder) {
  b.field('Skill proficiencies', strs(d.skill_proficiencies).map(skillName).join(', '))
  b.field('Ability scores', strs(d.ability_score_options).map(abilityName).join(', '))
  b.field('Ability score rule', str(d.ability_score_rule))
  const feat = str(d.origin_feat_slug)
  if (feat) b.field('Origin feat', feat, { refs: [refOf('feat', feat)] })
  b.field('Tool proficiency', toolText(d.tool_proficiency))
  b.field('Tool proficiencies', arr(d.tool_proficiencies).map(toolText).filter(Boolean).join('; '))
  if (isRec(d.languages) && num(d.languages.choose) !== null) b.field('Languages', `Choose ${d.languages.choose}`)
  b.field('Starting equipment', equipmentText(d.starting_equipment))
  if (isRec(d.feature)) b.section('Feature', items([d.feature]))
}

function describeSpecies(d: Rec, b: Builder) {
  const type = str(d.creature_type)
  b.field('Creature type', type ? humanize(type) : null)
  const sizes = strs(d.size_options).map(humanize)
  b.field('Size', sizes.join(' or '))
  b.field('Speed', speedText(d.speed))
  b.field('Lifespan', str(d.lifespan))
  if (isRec(d.languages)) {
    const fixed = strs(d.languages.fixed).map(slugToName)
    const choose = num(d.languages.choose)
    const bits = [...fixed, choose ? `choose ${choose}` : null].filter(Boolean)
    b.field('Languages', bits.join(', '))
  }
  if (isRec(d.ability_score_increase)) {
    const bits = Object.entries(d.ability_score_increase)
      .filter(([, n]) => typeof n === 'number')
      .map(([k, n]) => `${abilityName(k)} +${n}`)
    b.field('Ability score increase', bits.join(', '))
  }
  b.section('Traits', items(d.traits))
  for (const l of arr(d.lineage_options)) {
    if (!isRec(l) || !str(l.name)) continue
    b.section(`Lineage: ${l.name}`, items(l.traits))
  }
}

function describeLanguage(d: Rec, b: Builder) {
  const r = str(d.language_rarity)
  b.field('Rarity', r ? humanize(r) : null)
  b.field('Typical speakers', str(d.typical_speakers))
  b.field('Script', str(d.script))
  b.field('Origin', str(d.origin))
  b.field('Dialects', strs(d.dialects).join(', '))
  b.yes('Sign language', d.sign_language)
}

function describeClassOption(d: Rec, b: Builder) {
  const kind = str(d.option_kind)
  b.field('Option type', kind ? humanize(kind) : null)
  const classes = strs(d.class_slugs)
  if (classes.length) b.field('Classes', classes.join(', '), { refs: classes.map((s) => refOf('class', s)) })
  const rule = isRec(d.prerequisite_rule)
    ? [
        num(d.prerequisite_rule.level) !== null ? `Level ${d.prerequisite_rule.level}+` : null,
        num(d.prerequisite_rule.class_level) !== null ? `Class level ${d.prerequisite_rule.class_level}+` : null,
        str(d.prerequisite_rule.feature),
        str(d.prerequisite_rule.pact) ? `${d.prerequisite_rule.pact}` : null,
      ]
        .filter(Boolean)
        .join(', ')
    : null
  b.field('Prerequisite', str(d.prerequisite) ?? (rule || null))
  b.yes('Repeatable', d.repeatable)
  if (isRec(d.cost) && num(d.cost.amount) !== null && str(d.cost.resource)) {
    b.field('Cost', `${d.cost.amount} ${String(d.cost.resource).replace(/-/g, ' ')}`)
  }
  b.section('Benefits', items(d.benefits))
}

// ---- World and DM categories (condition, disease, action, hazard, trap, ...) ----

function saveText(v: unknown): string | null {
  if (!isRec(v) || num(v.dc) === null || !str(v.ability)) return null
  return `DC ${v.dc} ${abilityName(String(v.ability))} saving throw`
}

function damageText(v: unknown): string | null {
  const parts = arr(v)
    .map((x) => (isRec(x) && str(x.dice) ? `${x.dice}${str(x.type) ? ` ${x.type}` : ''}` : null))
    .filter((p): p is string => p !== null)
  return parts.length ? parts.join(', ') : null
}

function checkText(v: unknown): string | null {
  if (!isRec(v) || !str(v.ability)) return null
  const skill = str(v.skill)
  const base = `${abilityName(String(v.ability))}${skill ? ` (${skillName(skill)})` : ''}`
  return num(v.dc) !== null ? `${base} DC ${v.dc}` : base
}

function areaText(v: unknown): string | null {
  if (!isRec(v) || !str(v.shape) || num(v.size_ft) === null) return null
  return `${v.size_ft} ft ${String(v.shape)}`
}

function keyList(v: unknown): string | null {
  const list = strs(v).map(humanize)
  return list.length ? list.join(', ') : null
}

function mdField(b: Builder, label: string, v: unknown) {
  const s = str(v)
  if (s) b.field(label, s, { md: true })
}

function kindField(b: Builder, label: string, v: unknown) {
  const s = str(v)
  b.field(label, s ? humanize(s) : null)
}

function describeCondition(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.condition_kind)
  mdField(b, 'Rules', d.rules_md)
  b.section(
    'Levels',
    arr(d.levels)
      .filter(isRec)
      .map((l) => ({ name: `Level ${num(l.level) ?? '?'}`, desc: str(l.effect) ?? '' })),
  )
  mdField(b, 'Ends', d.ends_md)
}

function describeDisease(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.disease_kind)
  mdField(b, 'Effect', d.effect_md)
  b.field('Transmission', str(d.transmission))
  b.field('Incubation', str(d.incubation))
  b.field('Save', saveText(d.save))
  mdField(b, 'Symptoms', d.symptoms_md)
  b.field('Progression', str(d.progression))
  b.field('Recovery', str(d.recovery))
  mdField(b, 'Cure', d.cure_md)
  b.field('Immunity after', str(d.immunity_after))
}

function describeAction(d: Rec, b: Builder) {
  kindField(b, 'Action time', d.action_time)
  mdField(b, 'Rules', d.rules_md)
  b.field('Check', checkText(d.check))
  b.field('Related conditions', keyList(d.related_conditions))
  b.yes('Combat only', d.combat_only)
}

function describeHazard(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.hazard_kind)
  mdField(b, 'Effect', d.effect_md)
  b.field('Trigger', str(d.trigger))
  b.field('Exposure', str(d.exposure))
  kindField(b, 'Interval', d.interval)
  b.field('Save', saveText(d.save))
  b.field('Damage', damageText(d.damage))
  b.field('Conditions', keyList(d.conditions))
  if (num(d.exhaustion) !== null) b.field('Exhaustion', `${d.exhaustion} level${d.exhaustion === 1 ? '' : 's'}`)
  b.field('Terrain', keyList(d.terrain))
  b.field('Area', areaText(d.area))
  if (isRec(d.detect) && str(d.detect.skill) && num(d.detect.dc) !== null) {
    b.field('Detect', `${skillName(String(d.detect.skill))} DC ${d.detect.dc}`)
  }
  mdField(b, 'Mitigation', d.mitigation_md)
}

function levelRange(min: unknown, max: unknown): string | null {
  const a = num(min)
  const z = num(max)
  if (a === null) return null
  return z === null || z === a ? String(a) : `${a}-${z}`
}

function describeTrap(d: Rec, b: Builder) {
  kindField(b, 'Severity', d.severity)
  b.field('Levels', levelRange(d.level_min, d.level_max))
  kindField(b, 'Nature', d.nature)
  kindField(b, 'Complexity', d.complexity)
  b.field('Trigger', str(d.trigger))
  b.field('Duration', str(d.duration))
  mdField(b, 'Effect', d.effect_md)
  b.field('Save', saveText(d.save))
  if (isRec(d.attack) && num(d.attack.bonus) !== null) {
    const n = Number(d.attack.bonus)
    b.field('Attack', `${n >= 0 ? '+' : ''}${n} to hit`)
  }
  b.field('Damage', damageText(d.damage))
  b.field('Conditions', keyList(d.conditions))
  b.field(
    'Detect',
    arr(d.detect)
      .filter(isRec)
      .map((x) => checkText(x))
      .filter(Boolean)
      .join('; '),
  )
  b.field(
    'Disarm',
    arr(d.disarm)
      .filter(isRec)
      .map((x) => [checkText(x), str(x.tool) ? `with ${slugToName(String(x.tool))}` : null, str(x.desc)].filter(Boolean).join(', '))
      .filter(Boolean)
      .join('; '),
  )
  b.field('Reset', str(d.reset))
  if (isRec(d.set_the_trap)) {
    const s = d.set_the_trap
    const text = [checkText(s), str(s.tool) ? `with ${slugToName(String(s.tool))}` : null, str(s.time)].filter(Boolean).join(', ')
    b.field('Set the trap', text)
  }
  b.field('Initiative', str(d.initiative))
  mdField(b, 'Countermeasures', d.countermeasures_md)
  mdField(b, 'Active elements', d.active_elements_md)
  mdField(b, 'Dynamic elements', d.dynamic_elements_md)
  b.section(
    'Scaling',
    arr(d.scaling)
      .filter(isRec)
      .map((s) => ({
        name: `Levels ${levelRange(s.level_min, s.level_max) ?? '?'}`,
        desc: [
          num(s.dc) !== null ? `DC ${s.dc}` : null,
          num(s.attack) !== null ? `attack ${Number(s.attack) >= 0 ? '+' : ''}${s.attack}` : null,
          damageText(s.damage),
        ]
          .filter(Boolean)
          .join(', '),
      })),
  )
}

function hitPointsText(v: unknown): string | null {
  if (num(v) !== null) return String(v)
  if (isRec(v) && num(v.average) !== null) return str(v.dice) ? `${v.average} (${v.dice})` : String(v.average)
  return null
}

function wordList(v: unknown): string | null {
  const list = strs(v)
  return list.length ? list.join(', ') : null
}

function describeObject(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.object_kind)
  kindField(b, 'Size', d.object_size)
  if (num(d.armor_class) !== null) b.field('Armor class', String(d.armor_class))
  b.field('Hit points', hitPointsText(d.hit_points))
  kindField(b, 'Substance', d.substance)
  kindField(b, 'Resilience', d.resilience)
  if (num(d.damage_threshold) !== null) b.field('Damage threshold', String(d.damage_threshold))
  b.field('Damage immunities', wordList(d.damage_immunities))
  b.field('Damage resistances', wordList(d.damage_resistances))
  b.field('Damage vulnerabilities', wordList(d.damage_vulnerabilities))
  b.field('Condition immunities', wordList(d.condition_immunities))
  if (num(d.crew) !== null) b.field('Crew', String(d.crew))
  b.section('Actions', items(d.actions))
}

function describeVehicle(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.vehicle_kind)
  if (isRec(d.speed)) {
    const s = d.speed
    const bits = [
      num(s.mph) !== null ? `${s.mph} mph` : null,
      num(s.walk_ft) !== null ? `walk ${s.walk_ft} ft` : null,
      num(s.fly_ft) !== null ? `fly ${s.fly_ft} ft` : null,
      num(s.swim_ft) !== null ? `swim ${s.swim_ft} ft` : null,
    ].filter(Boolean)
    b.field('Speed', bits.join(', '))
  }
  if (num(d.armor_class) !== null) b.field('Armor class', String(d.armor_class))
  b.field('Hit points', hitPointsText(d.hit_points))
  if (num(d.damage_threshold) !== null) b.field('Damage threshold', String(d.damage_threshold))
  if (num(d.crew) !== null) b.field('Crew', String(d.crew))
  if (num(d.passengers) !== null) b.field('Passengers', String(d.passengers))
  if (num(d.cargo_tons) !== null) b.field('Cargo', `${d.cargo_tons} ${d.cargo_tons === 1 ? 'ton' : 'tons'}`)
  if (isRec(d.dimensions) && num(d.dimensions.length_ft) !== null && num(d.dimensions.width_ft) !== null) {
    b.field('Dimensions', `${d.dimensions.length_ft} ft by ${d.dimensions.width_ft} ft`)
  }
  if (isRec(d.token_size) && num(d.token_size.cells) !== null) b.field('Token size', `${d.token_size.cells} cells`)
  else kindField(b, 'Token size', d.token_size)
  if (num(d.travel_pace) !== null) b.field('Travel pace', `${d.travel_pace} miles per day`)
  if (num(d.cost_gp) !== null) b.field('Cost', `${d.cost_gp} gp`)
  const item = str(d.item_slug)
  if (item) b.field('Item', slugToName(item), { refs: [refOf('item', item)] })
  b.field('Damage immunities', wordList(d.damage_immunities))
  b.field('Condition immunities', wordList(d.condition_immunities))
  b.section(
    'Components',
    arr(d.components)
      .filter(isRec)
      .filter((c) => str(c.name))
      .map((c) => ({
        name: `${c.name}${num(c.count) !== null && Number(c.count) > 1 ? ` x${c.count}` : ''}`,
        desc: [
          num(c.armor_class) !== null ? `AC ${c.armor_class}` : null,
          hitPointsText(c.hit_points) ? `HP ${hitPointsText(c.hit_points)}` : null,
          num(c.damage_threshold) !== null ? `damage threshold ${c.damage_threshold}` : null,
          str(c.speed),
        ]
          .filter(Boolean)
          .join(', '),
      })),
  )
  b.section('Actions', items(d.actions))
}

function describeItemProperty(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.property_kind)
  mdField(b, 'Rules', d.rules_md)
}

function describeDeck(d: Rec, b: Builder) {
  kindField(b, 'Rarity', d.rarity)
  b.field('Draw die', str(d.draw_die))
  const item = str(d.item_slug)
  if (item) b.field('Item', slugToName(item), { refs: [refOf('item', item)] })
}

function describeDeity(d: Rec, b: Builder) {
  b.field('Pantheon', str(d.pantheon))
  b.field('Alignment', str(d.alignment))
  b.field('Domains', keyList(d.domains))
  kindField(b, 'Rank', d.rank)
  b.field('Symbol', str(d.symbol))
  b.field('Province', str(d.province))
  b.field('Titles', strs(d.titles).join(', '))
  b.field('Worshipers', str(d.worshipers))
  b.field('Holy days', str(d.holy_days))
}

function refField(b: Builder, label: string, kind: string, slugs: string[]) {
  if (slugs.length) b.field(label, slugs.map(slugToName).join(', '), { refs: slugs.map((s) => refOf(kind, s)) })
}

function describeCult(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.cult_kind)
  mdField(b, 'Goals', d.goals_md)
  b.field('Typical members', str(d.typical_members))
  const deity = str(d.deity_slug)
  if (deity) refField(b, 'Deity', 'deity', [deity])
  b.field('Patron', str(d.patron))
  b.field('Alignment', str(d.alignment))
  b.field('Signs', str(d.signs))
  mdField(b, 'Rituals', d.rituals_md)
  mdField(b, 'Lairs', d.lairs_md)
  const table = str(d.hooks_table)
  if (table) refField(b, 'Hooks table', 'table', [table])
  refField(b, 'Boons', 'boon', strs(d.boon_slugs))
  b.section(
    'Ranks',
    arr(d.ranks)
      .filter(isRec)
      .filter((r) => str(r.name))
      .map((r) => ({ name: String(r.name), desc: str(r.desc) ?? '' })),
  )
}

function describeBoon(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.boon_kind)
  b.field('Granted by', str(d.granted_by))
  b.field('Duration', str(d.duration))
  mdField(b, 'Requirements', d.requirements_md)
  mdField(b, 'Drawbacks', d.drawbacks_md)
  mdField(b, 'Revocation', d.revocation_md)
  b.section('Benefits', items(d.benefits))
}

function describeGift(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.gift_kind)
  kindField(b, 'Rarity', d.rarity)
  b.field('Granted by', str(d.granted_by))
  if (isRec(d.uses) && num(d.uses.count) !== null) {
    const then = str(d.uses.then)
    b.field('Uses', `${d.uses.count}${then ? `, then ${then === 'vanishes' ? 'it vanishes' : 'it recharges'}` : ''}`)
  }
  b.field('Duration', str(d.duration))
  b.section('Benefits', items(d.benefits))
}

function describeBastionFacility(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.facility_kind)
  if (num(d.level) !== null) b.field('Level', d.level === 0 ? 'Basic' : String(d.level))
  kindField(b, 'Space', d.space)
  b.field('Prerequisite', str(d.prerequisite))
  if (num(d.hirelings) !== null) b.field('Hirelings', String(d.hirelings))
  b.field('Orders', keyList(d.orders))
  if (isRec(d.enlarge) && str(d.enlarge.to_space)) {
    const e = d.enlarge
    b.field(
      'Enlarge',
      [`to ${e.to_space}`, num(e.cost_gp) !== null ? `${e.cost_gp} gp` : null, num(e.time_days) !== null ? `${e.time_days} days` : null]
        .filter(Boolean)
        .join(', '),
    )
  }
  mdField(b, 'Description', d.desc_md)
  b.section(
    'Order options',
    arr(d.order_options)
      .filter(isRec)
      .filter((o) => str(o.name))
      .map((o) => ({
        name: String(o.name),
        desc: str(o.desc) ?? '',
        meta: [
          str(o.order) ? humanize(String(o.order)) : null,
          num(o.time_days) !== null ? `${o.time_days} days` : null,
          num(o.cost_gp) !== null ? `${o.cost_gp} gp` : null,
        ]
          .filter(Boolean)
          .join(', '),
      })),
  )
  b.section('Benefits', items(d.benefits))
}

function describePsionic(d: Rec, b: Builder) {
  kindField(b, 'Kind', d.psionic_kind)
  b.field('Order', str(d.order) ? humanize(String(d.order)) : null)
  b.field('Prerequisite', str(d.prerequisite))
  refField(b, 'Classes', 'class', strs(d.class_slugs))
  if (num(d.psi_limit) !== null) b.field('Psi limit', String(d.psi_limit))
  mdField(b, 'Focus', d.focus_md)
  b.section(
    'Modes',
    arr(d.modes)
      .filter(isRec)
      .filter((m) => str(m.name))
      .map((m) => {
        const cost = isRec(m.cost) && num(m.cost.amount) !== null ? `${m.cost.amount} ${String(m.cost.resource ?? '').replace(/-/g, ' ')}` : null
        return {
          name: String(m.name),
          desc: str(m.desc) ?? '',
          meta: [cost, str(m.duration), m.concentration === true ? 'concentration' : null].filter(Boolean).join(', '),
        }
      }),
  )
  b.section('Benefits', items(d.benefits))
}

/** Readable fields of the structured `data` of an item: magic properties and tool details. */
export function describeItemData(data: unknown): EntryView {
  const b = new Builder()
  try {
    const d: Rec = isRec(data) ? data : {}
    if (isRec(d.magic)) {
      const m = d.magic
      if (num(m.bonus) !== null) b.field('Bonus', `+${m.bonus}`)
      if (isRec(m.charges) && num(m.charges.max) !== null) {
        const c = m.charges
        const recharge = str(c.recharge)
        const bits = [
          recharge === 'none' ? 'does not recharge' : recharge === 'short' || recharge === 'long' ? `recharges on a ${recharge} rest` : recharge ? `recharges at ${recharge}` : null,
          str(c.recharge_dice) ? `regains ${c.recharge_dice}` : null,
        ].filter(Boolean)
        b.field('Charges', `${c.max}${bits.length ? ` (${bits.join(', ')})` : ''}`)
      }
      b.field('Attunement requirement', str(m.attunement_requirement))
      const spells = arr(m.spells).filter(isRec).filter((s) => str(s.slug))
      if (spells.length) {
        b.field(
          'Spells',
          spells
            .map((s) => `${slugToName(String(s.slug))}${num(s.charges) !== null ? ` (${s.charges} charges)` : ''}${num(s.level) !== null ? ` (level ${s.level})` : ''}`)
            .join(', '),
          { refs: spells.map((s) => refOf('spell', String(s.slug))) },
        )
      }
      b.yes('Cursed', m.cursed)
      b.yes('Sentient', m.sentient)
      b.yes('Consumable', m.consumable)
      const variant = str(m.variant_of)
      if (variant) b.field('Variant of', slugToName(variant), { refs: [refOf('item', variant)] })
    }
    if (isRec(d.tool)) {
      const t = d.tool
      const ability = str(t.ability)
      b.field('Tool ability', ability ? abilityName(ability) : null)
      mdField(b, 'Utilize', t.utilize_md)
      const craft = strs(t.craft)
      if (craft.length) b.field('Craft', craft.map(slugToName).join(', '), { refs: craft.map((s) => refOf('item', s)) })
    }
  } catch {
    // Odd data never breaks the screen.
  }
  return b.view()
}

/** Readable fields of the structured `data` of a spell: area, save, attack, damage and scaling. */
export function describeSpellData(data: unknown): EntryView {
  const b = new Builder()
  try {
    const d: Rec = isRec(data) ? data : {}
    b.field('Area', areaText(d.area))
    const save = str(d.save_ability)
    b.field('Saving throw', save ? `${abilityName(save)} saving throw` : null)
    const attack = str(d.attack)
    b.field('Attack', attack ? `${humanize(attack)} spell attack` : null)
    b.field('Damage', damageText(d.damage))
    if (isRec(d.scaling) && str(d.scaling.kind) && str(d.scaling.dice)) {
      b.field('Scaling', d.scaling.kind === 'cantrip' ? `${d.scaling.dice} more at higher character levels` : `${d.scaling.dice} more per slot level above`)
    }
  } catch {
    // Odd data never breaks the screen.
  }
  return b.view()
}

const SECTION_KEYS = new Set(['benefits', 'features', 'traits'])

// Keys another renderer already shows (tables and decks have their own detail).
const SKIP: Partial<Record<EntryCategory, string[]>> = {
  table: ['entries', 'dice', 'columns'],
  deck: ['cards', 'variants'],
}

function describeGeneric(category: EntryCategory, d: Rec, b: Builder) {
  const skip = new Set(['description', 'description_md', ...(SKIP[category] ?? [])])
  const put = (key: string, v: unknown) => {
    if (v === null || v === undefined) return
    const md = key.endsWith('_md')
    const label = labelOfKey(md ? key.slice(0, -3) : key)
    if (SECTION_KEYS.has(key) && items(v).length) {
      b.section(label, items(v))
      return
    }
    if (typeof v === 'string' && !md && /^[a-z]+([-_][a-z]+)*$/.test(v) && v.length <= 30) {
      b.field(label, humanize(v))
      return
    }
    const text = formatValue(v)
    if (md) b.field(label, text, { md: true })
    else if (v === false) return
    else b.field(label, text)
  }
  for (const [k, v] of Object.entries(d)) {
    if (skip.has(k)) continue
    if (k === 'extra' && isRec(v)) {
      for (const [ek, ev] of Object.entries(v)) put(ek, ev)
      continue
    }
    put(k, v)
  }
}

// Categories with a describer of their own; their free-form `extra` block is shown after it.
const OWN_VIEW = new Set<EntryCategory>([
  'class',
  'subclass',
  'feat',
  'background',
  'species',
  'language',
  'class-option',
  'condition',
  'disease',
  'action',
  'hazard',
  'trap',
  'object',
  'vehicle',
  'item-property',
  'deck',
  'deity',
  'cult',
  'boon',
  'gift',
  'bastion-facility',
  'psionic',
])

export function describeEntry(category: EntryCategory, data: unknown): EntryView {
  const b = new Builder()
  const d: Rec = isRec(data) ? data : {}
  try {
    switch (category) {
      case 'class':
        describeClass(d, b)
        break
      case 'subclass':
        describeSubclass(d, b)
        break
      case 'feat':
        describeFeat(d, b)
        break
      case 'background':
        describeBackground(d, b)
        break
      case 'species':
        describeSpecies(d, b)
        break
      case 'language':
        describeLanguage(d, b)
        break
      case 'class-option':
        describeClassOption(d, b)
        break
      case 'condition':
        describeCondition(d, b)
        break
      case 'disease':
        describeDisease(d, b)
        break
      case 'action':
        describeAction(d, b)
        break
      case 'hazard':
        describeHazard(d, b)
        break
      case 'trap':
        describeTrap(d, b)
        break
      case 'object':
        describeObject(d, b)
        break
      case 'vehicle':
        describeVehicle(d, b)
        break
      case 'item-property':
        describeItemProperty(d, b)
        break
      case 'deck':
        describeDeck(d, b)
        break
      case 'deity':
        describeDeity(d, b)
        break
      case 'cult':
        describeCult(d, b)
        break
      case 'boon':
        describeBoon(d, b)
        break
      case 'gift':
        describeGift(d, b)
        break
      case 'bastion-facility':
        describeBastionFacility(d, b)
        break
      case 'psionic':
        describePsionic(d, b)
        break
      default:
        describeGeneric(category, d, b)
    }
    // The free-form block of the typed categories.
    if (isRec(d.extra) && OWN_VIEW.has(category)) {
      for (const [k, v] of Object.entries(d.extra)) {
        const text = formatValue(v)
        if (text) b.field(labelOfKey(k), text)
      }
    }
  } catch {
    // Odd data never breaks the screen: show what was built so far.
  }
  return b.view()
}

/** One line under the name of a result: level and school, CR and type, rarity, and so on. */
export function rowSubtitle(kind: string, row: Record<string, unknown>): string {
  const bits: (string | null)[] = []
  if (kind === 'monster') {
    bits.push(str(row.size) ? humanize(String(row.size)) : null, str(row.creature_type) ? String(row.creature_type) : null)
    const cr = str(row.challenge_rating)
    if (cr) bits.push(`CR ${cr}`)
  } else if (kind === 'spell') {
    const level = num(row.level)
    bits.push(level === null ? null : level === 0 ? 'Cantrip' : `Level ${level}`, str(row.school) ? humanize(String(row.school)) : null)
  } else if (kind === 'item') {
    bits.push(str(row.category) ? humanize(String(row.category)) : null, str(row.rarity) ? humanize(String(row.rarity)) : null)
  } else {
    bits.push(str(row.subtype) ? humanize(String(row.subtype)) : null)
    const level = num(row.level)
    if (level !== null && level > 0) bits.push(`Level ${level}`)
    if (str(row.rarity)) bits.push(humanize(String(row.rarity)))
  }
  return bits.filter(Boolean).join(' - ')
}
