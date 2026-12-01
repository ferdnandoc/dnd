import { describe, expect, it } from 'vitest'
import { buildPrefixQuery } from './search'

describe('buildPrefixQuery', () => {
  it('joins prefix tokens with &', () => {
    expect(buildPrefixQuery('Bola de Fogo!')).toBe('bola:* & de:* & fogo:*')
  })
  it('returns null for empty or blank text', () => {
    expect(buildPrefixQuery('')).toBeNull()
    expect(buildPrefixQuery('  ')).toBeNull()
    expect(buildPrefixQuery('!!! ---')).toBeNull()
  })
  it('removes accents', () => {
    expect(buildPrefixQuery('Mãos')).toBe('maos:*')
    expect(buildPrefixQuery('Ação do Coração')).toBe('acao:* & do:* & coracao:*')
  })
  it('splits on characters outside a-z0-9', () => {
    expect(buildPrefixQuery("Thieves' Cant")).toBe('thieves:* & cant:*')
    expect(buildPrefixQuery('fire-bolt')).toBe('fire:* & bolt:*')
    expect(buildPrefixQuery('1d6')).toBe('1d6:*')
  })
  it('never lets tsquery syntax through', () => {
    expect(buildPrefixQuery("a | b & c:* ! (d) <-> e'; drop")).toBe('a:* & b:* & c:* & d:* & e:* & drop:*')
  })
  it('keeps at most 8 tokens', () => {
    const q = buildPrefixQuery('a b c d e f g h i j')!
    expect(q.split(' & ')).toHaveLength(8)
  })
})
