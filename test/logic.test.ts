import { describe, it, expect } from 'vitest'
import { coveragePercent, daysSince, parsePage, parseRepo, parseSort, ratePercent, safeSearchQuery } from '../src/logic'

describe('input validation', () => {
  it('accepts standard public repository identifiers', () => {
    expect(parseRepo('bigskysoftware/htmx')).toBe('bigskysoftware/htmx')
    expect(parseRepo(undefined)).toBe('bigskysoftware/htmx')
  })
  it('rejects invalid repository paths', () => {
    expect(() => parseRepo('example.com/a')).toThrow()
    expect(() => parseRepo('../../etc/passwd')).toThrow()
  })
  it('clamps invalid page numbers', () => {
    expect(parsePage('2')).toBe(2)
    expect(parsePage('-3')).toBe(1)
    expect(parsePage('51')).toBe(1)
  })
  it('uses an allowed sort', () => {
    expect(parseSort('stale')).toBe('stale')
    expect(parseSort('invalid')).toBe('updated')
  })
})

describe('dashboard metrics', () => {
  it('calculates inactivity in whole days', () => {
    expect(daysSince('2026-12-10T00:00:00Z', Date.parse('2026-12-17T00:00:00Z'))).toBe(7)
  })
  it('keeps computed fractions in range', () => {
    expect(ratePercent(50, 100)).toBe(50)
    expect(ratePercent(300, 100)).toBe(100)
    expect(coveragePercent(5, 281)).toBeCloseTo(1.779, 2)
    expect(coveragePercent(5, 0)).toBe(0)
  })
  it('builds GitHub search query with deterministic sorting', () => {
    expect(safeSearchQuery('bigskysoftware/htmx', 'issue', 'bug', 'stale')).toContain('sort:updated-asc')
  })
})
