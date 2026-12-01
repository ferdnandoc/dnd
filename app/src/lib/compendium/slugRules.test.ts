import { describe, expect, it } from 'vitest'
import { normalizeName, slugForRecord, slugProblems, type PackSlugInfo } from './slugRules'

const srd: PackSlugInfo = { id: 'p1', slug_prefix: '', edition: '2024' }
const phb: PackSlugInfo = { id: 'p2', slug_prefix: 'phb24_', edition: '2024' }
const phb14: PackSlugInfo = { id: 'p3', slug_prefix: 'phb14_', edition: '2014' }

describe('slugForRecord', () => {
  it('slugifies the name in a pack without prefix', () => {
    expect(slugForRecord('Fire Bolt', undefined, srd, '2024')).toBe('fire-bolt')
  })
  it('adds -2014 for the old edition in a pack without prefix', () => {
    expect(slugForRecord('Fire Bolt', undefined, srd, '2014')).toBe('fire-bolt-2014')
  })
  it('puts the pack prefix in front', () => {
    expect(slugForRecord('Hex', undefined, phb, '2024')).toBe('phb24_hex')
  })
  it('does not add the edition suffix when the pack has a prefix', () => {
    expect(slugForRecord('Fireball', undefined, phb14, '2014')).toBe('phb14_fireball')
  })
  it('keeps an explicit slug as it came', () => {
    expect(slugForRecord('X', 'custom-slug', srd, '2024')).toBe('custom-slug')
    expect(slugForRecord('X', 'custom-slug', srd, '2014')).toBe('custom-slug')
    expect(slugForRecord('X', 'custom-slug', phb, '2024')).toBe('custom-slug')
  })
  it('strips accents', () => {
    expect(slugForRecord('Mãos Flamejantes', undefined, srd, '2024')).toBe('maos-flamejantes')
  })
})

describe('slugProblems', () => {
  it('requires the pack prefix', () => {
    expect(slugProblems('hex', phb)).toEqual(['Slug must start with phb24_'])
    expect(slugProblems('phb24_hex', phb)).toEqual([])
  })
  it('reports an invalid slug', () => {
    expect(slugProblems('Fire Ball', srd)).toEqual(['Invalid slug'])
    expect(slugProblems('', srd)).toEqual(['Invalid slug'])
    expect(slugProblems('fireball', srd)).toEqual([])
  })
  it('reports both problems when both apply', () => {
    expect(slugProblems('Hex', phb)).toEqual(['Slug must start with phb24_', 'Invalid slug'])
  })
})

describe('normalizeName', () => {
  it('lowercases, strips accents and collapses spaces', () => {
    expect(normalizeName(' Bola  de FOGO ')).toBe('bola de fogo')
    expect(normalizeName('Mãos')).toBe('maos')
  })
})
