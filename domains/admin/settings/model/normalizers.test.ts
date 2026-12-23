import { describe, expect, it } from 'vitest'
import { normalizePositiveInteger, normalizePositiveNumber, normalizeSymbol, normalizeText } from './normalizers'

describe('normalizers', () => {
  describe('normalizeSymbol', () => {
    it('trims and converts to uppercase', () => {
      expect(normalizeSymbol('  tqqq  ')).toBe('TQQQ')
      expect(normalizeSymbol('soxl')).toBe('SOXL')
      expect(normalizeSymbol('QLD')).toBe('QLD')
    })
  })

  describe('normalizeText', () => {
    it('trims whitespace', () => {
      expect(normalizeText('  hello  ')).toBe('hello')
      expect(normalizeText('world')).toBe('world')
      expect(normalizeText('\n\ttab\n')).toBe('tab')
    })
  })

  describe('normalizePositiveNumber', () => {
    it.each([
      ['42', 42],
      ['3.14', 3.14],
      ['  100  ', 100],
      ['', null],
      ['  ', null],
      ['abc', null],
      ['12a34', null],
      ['Infinity', null],
      ['NaN', null],
      ['0', null],
      ['-1', null],
    ])('%j → %j', (raw, expected) => {
      expect(normalizePositiveNumber(raw)).toBe(expected)
    })
  })

  describe('normalizePositiveInteger', () => {
    it.each([
      ['40', 40],
      [' 2 ', 2],
      ['2.5', null],
      ['0', null],
      ['-3', null],
      ['', null],
    ])('%j → %j', (raw, expected) => {
      expect(normalizePositiveInteger(raw)).toBe(expected)
    })
  })
})
