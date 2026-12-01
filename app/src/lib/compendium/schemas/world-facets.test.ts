import { describe, expect, it } from 'vitest'
import { FACETS } from '../facets'
import type { CompendiumKind } from '../kinds'
import { ACTION_TIMES } from './action'
import { BOON_KINDS } from './boon'
import { CONDITION_KINDS } from './condition'
import { CULT_KINDS } from './cult'
import { DISEASE_KINDS } from './disease'
import { FACILITY_KINDS } from './bastion-facility'
import { GIFT_KINDS } from './gift'
import { HAZARD_KINDS } from './hazard'
import { PROPERTY_KINDS } from './item-property'
import { OBJECT_KINDS } from './object'
import { PSIONIC_KINDS } from './psionic'
import { TABLE_KINDS } from './table'
import { VEHICLE_KINDS } from './vehicle'
import { SEVERITIES } from './world-shared'

// The facet options of the browser must list exactly what the schemas accept.
const subtypeValues = (kind: CompendiumKind) => {
  const f = FACETS[kind].find((d) => d.kind === 'enum' && d.column === 'subtype')
  return f && f.kind === 'enum' ? f.options.map((o) => o.value) : []
}

describe('subtype facets match the schema enums', () => {
  const cases: [CompendiumKind, readonly string[]][] = [
    ['condition', CONDITION_KINDS],
    ['disease', DISEASE_KINDS],
    ['action', ACTION_TIMES],
    ['hazard', HAZARD_KINDS],
    ['trap', SEVERITIES],
    ['object', OBJECT_KINDS],
    ['vehicle', VEHICLE_KINDS],
    ['item-property', PROPERTY_KINDS],
    ['table', TABLE_KINDS],
    ['cult', CULT_KINDS],
    ['boon', BOON_KINDS],
    ['gift', GIFT_KINDS],
    ['bastion-facility', FACILITY_KINDS],
    ['psionic', PSIONIC_KINDS],
  ]
  for (const [kind, values] of cases) {
    it(kind, () => {
      expect(subtypeValues(kind)).toEqual([...values])
    })
  }
})
