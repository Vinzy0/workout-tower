import { describe, expect, it } from 'vitest'
import { pick, rng, shuffle } from './rng'

const take = (r: () => number, n: number) => Array.from({ length: n }, r)

describe('rng', () => {
  it('gives the same sequence for the same seed', () => {
    expect(take(rng('abc|bag|0'), 20)).toEqual(take(rng('abc|bag|0'), 20))
  })

  it('gives different sequences for nearby seeds', () => {
    expect(take(rng('abc|bag|0'), 5)).not.toEqual(take(rng('abc|bag|1'), 5))
    expect(take(rng(''), 5)).not.toEqual(take(rng(' '), 5))
  })

  it('stays in [0, 1) and spreads out', () => {
    const xs = take(rng('spread'), 10000)
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length
    expect(mean).toBeGreaterThan(0.48)
    expect(mean).toBeLessThan(0.52)
  })

  // Bags and schedules are re-derived from past drops: if this changes, everyone's history reshuffles.
  it('never changes its output', () => {
    expect(shuffle([0, 1, 2, 3, 4, 5, 6], rng('tower'))).toEqual([4, 6, 3, 5, 1, 2, 0])
  })
})

describe('shuffle and pick', () => {
  it('shuffles a copy into a permutation, the same way for the same seed', () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9]
    const a = shuffle(xs, rng('s'))
    expect(xs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect([...a].sort()).toEqual(xs)
    expect(shuffle(xs, rng('s'))).toEqual(a)
  })

  it('puts every item everywhere across seeds', () => {
    const firsts = new Set(Array.from({ length: 200 }, (_, i) => shuffle([0, 1, 2, 3, 4, 5, 6], rng(`f${i}`))[0]))
    expect(firsts.size).toBe(7)
  })

  it('picks a seeded item from the list', () => {
    const xs = ['a', 'b', 'c']
    expect(xs).toContain(pick(xs, rng('p')))
    expect(pick(xs, rng('p'))).toBe(pick(xs, rng('p')))
    expect(new Set(Array.from({ length: 100 }, (_, i) => pick(xs, rng(`p${i}`)))).size).toBe(3)
  })
})
