import { describe, expect, it } from 'vitest'
import { bagOrder, deriveBag, drawDrop, dropSize, isoDate, scheduleFor, type Bag } from './drops'
import { LIBRARY } from './library'
import { GEAR, MUSCLES, type Drop, type Gear, type Muscle } from './types'

// 2026-01-05 is a Monday.
const MON = new Date(2026, 0, 5).getTime()
const WEEK = Array.from({ length: 7 }, (_, i) => isoDate(new Date(2026, 0, 5 + i).getTime()))
const SEEDS = Array.from({ length: 40 }, (_, i) => `seed${i}`)
const byId = new Map(LIBRARY.map((l) => [l.id, l]))

type Cleared = Pick<Drop, 'id' | 'muscles' | 'wild' | 'clearedAt' | 'deleted'>

/** Draws drops back to back, clearing each before the next. `focus[i]` focuses drop i on the first eligible muscle. */
function play(seed: string, sizes: number[], gear: Gear[] = GEAR, focus: boolean[] = []) {
  const cleared: Cleared[] = []
  return sizes.map((size, i) => {
    const before = deriveBag(cleared, seed)
    const f = focus[i] ? MUSCLES.find((m) => before.slots.includes(m) && !before.cooldown.includes(m)) : undefined
    const id = `${seed}-d${i}`
    const d = drawDrop(before, id, size, { gear, focus: f })
    cleared.push({ id, muscles: d.muscles, wild: d.wild, clearedAt: 1000 + i })
    return { before, ...d, after: deriveBag(cleared, seed) }
  })
}

const SIZES = [3, 3, 3, 3, 4, 4, 3, 4, 4, 4, 3, 3, 4, 4, 4, 4, 3, 4, 4, 4, 4, 3, 3, 3, 4, 4, 4, 4, 4, 4]

describe('isoDate', () => {
  it('formats local dates', () => {
    expect(isoDate(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05')
    expect(isoDate(new Date(2026, 11, 31).getTime())).toBe('2026-12-31')
  })
})

describe('scheduleFor', () => {
  const idx = (days: string[]) => days.map((d) => WEEK.indexOf(d))

  it('deals `goal` days inside the week, in order, the same every time', () => {
    for (const seed of SEEDS)
      for (let goal = 1; goal <= 7; goal++) {
        const days = scheduleFor(MON, goal, seed)
        expect(days).toHaveLength(goal)
        expect(idx(days).every((i, k, xs) => i >= 0 && (k === 0 || i > xs[k - 1]))).toBe(true)
        expect(scheduleFor(MON, goal, seed)).toEqual(days)
      }
  })

  it('never puts two drops on adjacent days up to 4 a week', () => {
    for (const seed of SEEDS)
      for (let w = 0; w < 10; w++)
        for (const goal of [2, 3, 4]) {
          const days = scheduleFor(new Date(2026, 0, 5 + 7 * w).getTime(), goal, seed)
          const i = days.map((d) => new Date(`${d}T00:00`).getTime())
          expect(i.every((t, k) => k === 0 || t - i[k - 1] > 36e5 * 25), `${seed} w${w} goal ${goal}: ${days}`).toBe(true)
        }
  })

  it('4 a week can only be Mon, Wed, Fri, Sun; 5 a week fills in', () => {
    expect(idx(scheduleFor(MON, 4, 'x'))).toEqual([0, 2, 4, 6])
    for (const seed of SEEDS) expect(new Set(scheduleFor(MON, 5, seed)).size).toBe(5)
  })

  it('changes with the week and the seed', () => {
    const weeks = new Set(Array.from({ length: 10 }, (_, w) => idx(scheduleFor(new Date(2026, 0, 5 + 7 * w).getTime(), 3, 'a')).join()))
    expect(weeks.size).toBeGreaterThan(1)
    expect(new Set(SEEDS.map((s) => scheduleFor(MON, 2, s).join())).size).toBeGreaterThan(1)
    expect(scheduleFor(new Date(2026, 0, 12).getTime(), 2, 'a').every((d) => d >= '2026-01-12' && d <= '2026-01-18')).toBe(true)
  })
})

describe('dropSize', () => {
  it('follows the 2.2 table', () => {
    expect(dropSize(0, true)).toEqual({ exercises: 3, sets: 1 })
    expect(dropSize(1, true)).toEqual({ exercises: 3, sets: 1 })
    expect(dropSize(0, false)).toEqual({ exercises: 3, sets: 2 })
    expect(dropSize(1, false)).toEqual({ exercises: 3, sets: 2 })
    expect(dropSize(2, false)).toEqual({ exercises: 3, sets: 2 })
    expect(dropSize(3, true)).toEqual({ exercises: 3, sets: 2 })
    expect(dropSize(4, false)).toEqual({ exercises: 3, sets: 3 })
    expect(dropSize(7, false)).toEqual({ exercises: 3, sets: 3 })
    expect(dropSize(8, false)).toEqual({ exercises: 4, sets: 3 })
    expect(dropSize(52, true)).toEqual({ exercises: 4, sets: 3 })
  })
})

describe('bagOrder', () => {
  it('is the 8 muscles plus a wildcard, reshuffled per bag', () => {
    expect([...bagOrder('s', 0)].sort()).toEqual([...MUSCLES, 'wildcard'].sort())
    expect(bagOrder('s', 0)).toEqual(bagOrder('s', 0))
    expect(bagOrder('s', 0)).not.toEqual(bagOrder('s', 1))
  })
})

describe('drawDrop', () => {
  it('deals n different muscles, none from the previous drop, each with a matching pool exercise and at least one compound', () => {
    let crossings = 0
    for (const seed of SEEDS) {
      const run = play(seed, SIZES)
      run.forEach((d, i) => {
        expect(d.muscles).toHaveLength(SIZES[i])
        expect(new Set(d.muscles).size).toBe(SIZES[i])
        expect(d.muscles.filter((m) => d.before.cooldown.includes(m))).toEqual([])
        const ex = d.exerciseIds.map((id) => byId.get(id)!)
        expect(ex.map((e) => e.muscle)).toEqual(d.muscles)
        expect(ex.every((e) => e.pool)).toBe(true)
        expect(ex.some((e) => e.compound)).toBe(true)
        // A leftover skipped for cooldown while the next bag was opened.
        if (d.bag.slots.some((s) => d.before.cooldown.includes(s as Muscle)) && d.bag.next > d.before.next) crossings++
      })
    }
    expect(crossings).toBeGreaterThan(0)
  })

  it('deals every muscle once per bag', () => {
    for (const seed of SEEDS) {
      const run = play(seed, SIZES)
      const { next: k, slots } = run[run.length - 1].after
      const drawn = run.flatMap((d) => d.muscles)
      expect(drawn).toHaveLength(9 * k - slots.length) // every drawn muscle used up exactly one slot
      for (const m of MUSCLES) {
        const left = slots.filter((s) => s === m).length
        expect(left).toBeLessThanOrEqual(2) // leftovers never pile up
        expect(drawn.filter((x) => x === m).length).toBeGreaterThanOrEqual(k - left)
      }
    }
  })

  it('leaves the bag exactly as replaying the cleared drops does', () => {
    for (const seed of SEEDS) {
      const focus = SIZES.map((_, i) => i % 3 === 1)
      for (const d of play(seed, SIZES, GEAR, focus)) expect(d.after).toEqual(d.bag)
    }
  })

  it('replays only cleared, non-deleted drops in clearedAt order', () => {
    const run = play('s', [3, 3, 4])
    const drops: Cleared[] = run.map((d, i) => ({ id: `d${i}`, muscles: d.muscles, clearedAt: 10 + i }))
    const bag = deriveBag(drops, 's')
    expect(deriveBag([...drops].reverse(), 's')).toEqual(bag)
    const extra: Cleared[] = [
      { id: 'open', muscles: ['chest'] },
      { id: 'gone', muscles: ['back'], clearedAt: 99, deleted: true },
    ]
    expect(deriveBag([...drops, ...extra], 's')).toEqual(bag)
  })

  it('survives an unknown muscle in synced data', () => {
    expect(deriveBag([{ id: 'x', muscles: ['arms' as Muscle], clearedAt: 1 }], 's').slots).toEqual([])
  })

  // Bag 0 for this seed: triceps, wildcard, core, biceps, hams, shoulders, chest, back, quads.
  const SEED0 = '0000000000000000'
  const clear = (id: string, d: { muscles: Muscle[]; wild?: Muscle }, clearedAt: number): Cleared => ({ id, muscles: d.muscles, wild: d.wild, clearedAt })

  it('deleting a cleared drop from History gives back its wildcard, not a regular slot', () => {
    const a = drawDrop(deriveBag([], SEED0), 'A', 3)
    const b = drawDrop(a.bag, 'B', 3)
    expect(a.wild).toBeDefined()
    expect(b).toMatchObject({ muscles: ['biceps', 'hams', 'chest'], wild: undefined })
    const after = deriveBag([{ ...clear('A', a, 1), deleted: true }, clear('B', b, 2)], SEED0)
    expect(after.slots).toEqual(['triceps', 'wildcard', 'core', 'shoulders', 'back', 'quads'])
    expect(drawDrop(after, 'C', 3).muscles).toEqual(['triceps', 'quads', 'core'])
  })

  it('counts both of two offline clears that drew the same regular slot', () => {
    const base = deriveBag([], SEED0)
    const p = drawDrop(base, 'P', 3)
    const q = drawDrop(base, 'Q', 3) // other phone, same bag
    expect(p.muscles[0]).toBe('triceps')
    expect(q.muscles[0]).toBe('triceps')
    const merged = deriveBag([clear('P', p, 1), clear('Q', q, 2)], SEED0)
    // Q's triceps took bag 1's triceps slot: 6 slots spent over 2 bags, one wildcard per drop that drew one.
    expect(merged.next).toBe(2)
    expect(merged.slots).toHaveLength(18 - 6)
    expect(merged.slots.filter((s) => s === 'triceps')).toEqual([])
    expect(merged.slots.filter((s) => s === 'wildcard')).toHaveLength(2 - [p.wild, q.wild].filter(Boolean).length)
    expect(merged.cooldown).toEqual(q.muscles)
  })

  it('does not change the bag it is given and is deterministic', () => {
    const bag = deriveBag([], 's')
    const a = drawDrop(bag, 'd1', 4)
    expect(bag).toEqual({ seed: 's', next: 0, slots: [], cooldown: [] })
    expect(drawDrop(bag, 'd1', 4)).toEqual(a)
  })

  it('skips cooldown leftovers into the next bag, then draws them first', () => {
    const bag: Bag = { seed: 's', next: 5, slots: ['chest'], cooldown: ['chest', 'back', 'core'] }
    const a = drawDrop(bag, 'a', 3)
    expect(a.muscles.filter((m) => ['chest', 'back', 'core'].includes(m))).toEqual([])
    expect(a.bag.next).toBe(6)
    expect(a.bag.slots[0]).toBe('chest')
    expect(drawDrop(a.bag, 'b', 3).muscles[0]).toBe('chest')
  })

  it('resolves the wildcard to a muscle not in the drop and not on cooldown', () => {
    const cooldown: Muscle[] = ['quads', 'hams', 'core']
    const got = new Set<Muscle>()
    for (let i = 0; i < 60; i++) {
      const d = drawDrop({ seed: 's', next: 1, slots: ['chest', 'wildcard', 'back'], cooldown }, `w${i}`, 3)
      expect(d.muscles.slice(0, 1)).toEqual(['chest'])
      expect(['chest', ...cooldown]).not.toContain(d.muscles[1])
      expect(new Set(d.muscles).size).toBe(3)
      got.add(d.muscles[1])
    }
    expect([...got].sort()).toEqual(['back', 'biceps', 'shoulders', 'triceps'])
  })

  it('swaps in a compound when the draw has none', () => {
    for (let i = 0; i < 30; i++) {
      const d = drawDrop({ seed: 's', next: 1, slots: ['biceps', 'core', 'shoulders'], cooldown: [] }, `c${i}`, 3)
      expect(d.muscles).toEqual(['biceps', 'core', 'shoulders'])
      expect(byId.get(d.exerciseIds[2])!.compound).toBe(true)
    }
  })

  it('focus takes the chosen muscle first and rejects an ineligible one', () => {
    const bag: Bag = { seed: 's', next: 1, slots: ['chest', 'back', 'quads', 'core'], cooldown: ['hams'] }
    const d = drawDrop(bag, 'f', 3, { focus: 'quads' })
    expect(d.muscles).toEqual(['quads', 'chest', 'back'])
    expect(d.bag.slots).toEqual(['core'])
    expect(() => drawDrop(bag, 'f', 3, { focus: 'hams' })).toThrow()
  })
})

describe('gear', () => {
  it('skips muscles with no exercise for the owned gear and keeps their slots', () => {
    const gear: Gear[] = ['pullupBar'] // biceps has nothing without dumbbells
    for (const seed of SEEDS.slice(0, 10)) {
      const run = play(seed, SIZES, gear)
      const last = run[run.length - 1].after
      for (const d of run) {
        expect(d.muscles).not.toContain('biceps')
        expect(d.exerciseIds.every((id) => byId.get(id)!.needs.every((g) => gear.includes(g)))).toBe(true)
      }
      expect(last.slots.filter((s) => s === 'biceps')).toHaveLength(last.next)
    }
  })

  it('deals short instead of breaking cooldown when too few muscles are left', () => {
    // No gear: back and biceps have nothing, so 6 muscles minus a cooldown of 4 leaves 2.
    expect(play('s', [4, 4, 4, 4], []).map((d) => d.muscles.length)).toEqual([4, 2, 4, 2])
  })
})
