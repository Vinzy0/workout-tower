import { describe, expect, it } from 'vitest'
import {
  bagOrder,
  cancelledDropFor,
  countdown,
  dayStart,
  comboFor,
  deriveBag,
  drawDrop,
  dropHeadline,
  dropOutcome,
  dropSize,
  reopenable,
  swapOptions,
  dropStatus,
  finishDrop,
  focusOptions,
  isGolden,
  isOpen,
  isoDate,
  nextDropLine,
  outcomeLine,
  rarityFor,
  scheduleFor,
  weekdayOf,
  type Bag,
} from './drops'
import { LIBRARY } from './library'
import { GEAR, MUSCLES, type Combo, type Drop, type DropKind, type Gear, type Muscle, type Rarity, type Session } from './types'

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

  it('deals up to six unique days inside the week, in order, the same every time', () => {
    for (const seed of SEEDS)
      for (let goal = 1; goal <= 7; goal++) {
        const days = scheduleFor(MON, goal, seed)
        expect(days).toHaveLength(Math.min(goal, 6))
        expect(idx(days).every((i, k, xs) => i >= 0 && (k === 0 || i > xs[k - 1]))).toBe(true)
        expect(scheduleFor(MON, goal, seed)).toEqual(days)
      }
  })

  it('takes the first shuffled days even when they are back to back', () => {
    // The week seed shuffles to [3, 2, 6, 4, 0, 1, 5].
    expect(idx(scheduleFor(MON, 4, 'x'))).toEqual([2, 3, 4, 6])
    expect(idx(scheduleFor(MON, 7, 'x'))).toEqual([0, 1, 2, 3, 4, 6])
  })

  it('changes with the week and the seed', () => {
    const weeks = new Set(Array.from({ length: 10 }, (_, w) => {
      const start = new Date(2026, 0, 5 + 7 * w).getTime()
      return scheduleFor(start, 3, 'a').map(weekdayOf).join()
    }))
    expect(weeks.size).toBeGreaterThan(1)
    expect(new Set(SEEDS.map((s) => scheduleFor(MON, 2, s).join())).size).toBeGreaterThan(1)
    expect(scheduleFor(new Date(2026, 0, 12).getTime(), 2, 'a').every((d) => d >= '2026-01-12' && d <= '2026-01-18')).toBe(true)
  })
})

describe('dropSize', () => {
  it('follows the 2.2 table', () => {
    expect(dropSize(0, true)).toEqual({ exercises: 3, sets: 2 })
    expect(dropSize(1, true)).toEqual({ exercises: 3, sets: 2 })
    expect(dropSize(0, false)).toEqual({ exercises: 3, sets: 3 })
    expect(dropSize(3, true)).toEqual({ exercises: 3, sets: 3 })
    expect(dropSize(4, false)).toEqual({ exercises: 4, sets: 3 })
    expect(dropSize(7, false)).toEqual({ exercises: 4, sets: 3 })
    expect(dropSize(8, false)).toEqual({ exercises: 4, sets: 4 })
    expect(dropSize(52, true)).toEqual({ exercises: 4, sets: 4 })
  })
})

// IDs chosen against the real seeded RNG. #27 rolls 0 for luck and 33 for golden.
const opening = (seed = 27, kind: DropKind = 'summon', muscles: Muscle[] = []) =>
  ({ id: `rarity-test-${seed}`, kind, muscles, openedAt: MON + 60_000 })
const clear = (clearedAt: number, rarity: Rarity = 'common') => ({ id: `clear-${clearedAt}`, clearedAt, rarity })
const priorWeek = Array.from({ length: 6 }, (_, i) => clear(MON - i - 1, 'rare'))

describe('rarityFor', () => {
  it.each(['uncommon', 'uncommon', 'rare', 'epic', 'legendary', 'legendary'].map((rarity, i) => [i, rarity] as const))(
    'uses the weekly floor after %i clears (%s)', (count, rarity) => {
      const thisWeek = Array.from({ length: count }, (_, i) => clear(MON + i))
      expect(rarityFor(opening(), thisWeek).rarity).toBe(rarity)
    },
  )

  it('counts only live clears in the local week up to the open time', () => {
    const drop = opening()
    const history = [
      clear(MON - 1), clear(MON), { ...clear(MON + 1), deleted: true },
      { ...clear(MON + 2), clearedAt: undefined, partial: true },
      { ...clear(MON + 3), clearedAt: undefined }, clear(drop.openedAt + 1),
      { ...clear(drop.openedAt), id: drop.id },
    ]
    expect(rarityFor(drop, history).rarity).toBe('uncommon')
    expect(rarityFor(drop, [...history, clear(MON + 4)]).rarity).toBe('rare')
  })

  it('raises the floor for the last six below epic across weeks, ignoring older and deleted clears', () => {
    const olderEpic = clear(MON - 7, 'epic')
    const deletedEpic = { ...clear(MON, 'epic'), deleted: true }
    expect(rarityFor(opening(), [olderEpic, ...priorWeek, deletedEpic]).rarity).toBe('epic')
  })

  it('does not apply pity with only five clears or with epic or legendary in the most recent six', () => {
    expect(rarityFor(opening(), priorWeek.slice(1)).rarity).toBe('uncommon')
    for (const rarity of ['epic', 'legendary'] as const) {
      expect(rarityFor(opening(), [...priorWeek, clear(MON, rarity)]).rarity).toBe('uncommon')
    }
  })

  it.each([
    [51, 'scheduled', 'uncommon'], // 76 + 5 = 81
    [82, 'scheduled', 'rare'], // 77 + 5 = 82
    [82, 'summon', 'uncommon'], // 77
    [82, 'focus', 'uncommon'], // 77
    [25, 'summon', 'uncommon'], // 81
    [122, 'summon', 'rare'], // 82
    [4, 'scheduled', 'rare'], // 91 + 5 = 96
    [111, 'scheduled', 'epic'], // 92 + 5 = 97
    [26, 'summon', 'rare'], // 96
    [128, 'summon', 'epic'], // 97
  ] as const)('uses the seeded threshold for #%i (%s → %s)', (seed, kind, rarity) => {
    expect(rarityFor(opening(seed, kind), []).rarity).toBe(rarity)
  })

  it('adds one combo tier after luck and caps at legendary, retaining the combo', () => {
    const drop = opening(128, 'scheduled', ['quads', 'hams', 'core'])
    const thirdClear = [clear(MON), clear(MON + 1)]
    expect(rarityFor(drop, [])).toMatchObject({ rarity: 'legendary', combo: 'leg-day' })
    expect(rarityFor(drop, thirdClear)).toMatchObject({ rarity: 'legendary', combo: 'leg-day' })
  })

  it('sets the golden floor before luck and combo, and leaves a legendary floor intact', () => {
    expect(isGolden('rarity-test-370')).toBe(true) // gold roll 4
    expect(isGolden('rarity-test-11')).toBe(false) // gold roll 5
    expect(rarityFor(opening(11), [])).toMatchObject({ rarity: 'uncommon', golden: false })
    expect(rarityFor(opening(370), [])).toMatchObject({ rarity: 'epic', golden: true })
    expect(rarityFor(opening(370, 'summon', ['back', 'shoulders', 'chest']), [])).toMatchObject({ rarity: 'legendary', golden: true })
    expect(rarityFor(opening(240), [])).toMatchObject({ rarity: 'legendary', golden: true }) // luck roll 99
    expect(rarityFor(opening(370), [0, 1, 2, 3].map((i) => clear(MON + i)))).toMatchObject({ rarity: 'legendary', golden: true })
  })
})

describe('comboFor', () => {
  const combos: [Combo, Muscle[]][] = [
    ['upper-jackpot', ['shoulders', 'chest', 'back']],
    ['leg-day', ['core', 'quads', 'hams']],
    ['the-pump', ['triceps', 'shoulders', 'biceps']],
  ]

  it.each(combos)('matches %s only with all its muscles and adds one tier', (combo, muscles) => {
    expect(comboFor(muscles)).toBe(combo)
    expect(comboFor(muscles.slice(1))).toBeUndefined()
    expect(rarityFor(opening(27, 'summon', muscles), [])).toMatchObject({ rarity: 'rare', combo })
  })

  it('uses the first listed match, once, regardless of muscle order', () => {
    const [upper, legs, pump] = combos.map(([, muscles]) => muscles)
    expect(comboFor([...pump, ...legs])).toBe('leg-day')
    expect(rarityFor(opening(27, 'summon', [...pump, ...legs, ...upper]), [])).toMatchObject({ rarity: 'rare', combo: 'upper-jackpot' })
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

// ---------- Drop UI state (Sprint 5) ----------

const at = (day: number, h = 12) => new Date(2026, 0, 5 + day, h).getTime() // day 0 = Monday 2026-01-05
const mk = (p: Partial<Drop>): Drop => ({
  id: 'x',
  kind: 'summon',
  day: WEEK[0],
  openedAt: at(0),
  muscles: ['chest', 'back', 'quads'],
  exerciseIds: ['a', 'b', 'c'],
  sets: 2,
  rarity: 'common',
  updatedAt: 0,
  ...p,
})
const session = (entries: [string, number, boolean][]): Session => ({
  id: 's',
  presetId: '',
  date: 0,
  finished: true,
  entries: entries.map(([exerciseId, n, done]) => ({ exerciseId, sets: Array.from({ length: n }, () => ({ weight: 10, reps: 10 })), done })),
  updatedAt: 0,
})

describe('isOpen', () => {
  it('is opened and not finished', () => {
    expect(isOpen(mk({}))).toBe(true)
    expect(isOpen(mk({ clearedAt: 1 }))).toBe(false)
    expect(isOpen(mk({ partial: true }))).toBe(false)
    expect(isOpen(mk({ deleted: true }))).toBe(false)
  })
})

describe('dropStatus', () => {
  // Scheduled Mon and Wed this week, Tue next week.
  const days = [WEEK[0], WEEK[2], isoDate(at(8))]
  const status = (drops: Drop[], day: number, goal = 2) => dropStatus(drops, days, goal, at(day), MON)

  it('a scheduled day with nothing opened: drop waiting', () => {
    expect(status([], 0)).toEqual({ kind: 'waiting', bonus: false })
    expect(dropHeadline(status([], 0))).toBe('Drop waiting')
  })

  it('an open drop wins, newest first', () => {
    const a = mk({ id: 'a', openedAt: at(0, 8) })
    const b = mk({ id: 'b', openedAt: at(0, 9) })
    const s = status([a, b], 1)
    expect(s.kind === 'open' && s.drop.id).toBe('b')
    expect(dropHeadline(s)).toBe('Drop summoned')
    expect(dropHeadline(status([{ ...b, kind: 'scheduled' }], 1))).toBe('Drop waiting')
  })

  it('cleared today: drop cleared, with the next scheduled day', () => {
    const s = status([mk({ kind: 'scheduled', clearedAt: at(0, 13) })], 0)
    expect(s).toEqual({ kind: 'cleared', next: WEEK[2] })
    expect(dropHeadline(s)).toBe('Drop cleared')
    expect(nextDropLine(s.kind === 'cleared' ? s.next : undefined)).toBe('Next drop Wednesday')
  })

  it('a scheduled drop already opened today (or a non-scheduled day): next drop, rolling into next week', () => {
    expect(status([mk({ kind: 'scheduled', partial: true })], 0)).toEqual({ kind: 'next', next: WEEK[2] })
    expect(dropHeadline(status([], 1))).toBe('Next drop Wednesday')
    expect(dropHeadline(status([], 4))).toBe('Next drop Tuesday')
  })

  it('a discarded (deleted) scheduled drop is waiting again', () => {
    expect(status([mk({ kind: 'scheduled', deleted: true })], 0).kind).toBe('waiting')
  })

  it('scheduled drops past the weekly number are Bonus', () => {
    const cleared = [mk({ id: '1', clearedAt: at(0, 9) }), mk({ id: '2', clearedAt: at(1) })]
    expect(status(cleared, 2)).toEqual({ kind: 'waiting', bonus: true })
    expect(dropHeadline(status(cleared, 2))).toBe('Bonus drop waiting')
    expect(status(cleared, 2, 3)).toEqual({ kind: 'waiting', bonus: false })
    // Last week's clears do not count.
    expect(status([mk({ clearedAt: at(-3) }), mk({ id: '2', clearedAt: at(1) })], 2)).toEqual({ kind: 'waiting', bonus: false })
    // An open scheduled drop is Bonus too; an open summon is not.
    const open = mk({ id: 'o', kind: 'scheduled', day: WEEK[2], openedAt: at(2) })
    expect(status([...cleared, open], 2)).toMatchObject({ kind: 'open', bonus: true })
    expect(status([...cleared, { ...open, kind: 'summon' }], 2)).toMatchObject({ kind: 'open', bonus: false })
  })
})

describe('weekdayOf', () => {
  it('names the local weekday', () => {
    expect(WEEK.map(weekdayOf)).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
  })
})

describe('dropOutcome and finishDrop', () => {
  const d = mk({})

  it('cleared when every drop exercise was done', () => {
    const s = session([['a', 2, true], ['b', 1, true], ['c', 3, true]])
    expect(dropOutcome(d, s)).toEqual({ done: 3, total: 3, cleared: true })
    expect(finishDrop(d, s, 99)).toMatchObject({ clearedAt: 99 })
    expect(finishDrop(d, s, 99).partial).toBeUndefined()
    expect(outcomeLine(dropOutcome(d, s))).toBe('Drop cleared')
  })

  it('partial when one is skipped: counts but no clear', () => {
    const s = session([['a', 2, true], ['b', 1, true], ['c', 1, false]])
    expect(dropOutcome(d, s)).toEqual({ done: 2, total: 3, cleared: false })
    expect(finishDrop(d, s, 99)).toMatchObject({ partial: true })
    expect(finishDrop(d, s, 99).clearedAt).toBeUndefined()
    expect(outcomeLine(dropOutcome(d, s))).toBe('2/3 cleared. Finish all 3 next time for loot.')
  })

  it('nothing marked done: every exercise with sets counts (same as performed())', () => {
    expect(dropOutcome(d, session([['a', 1, false], ['b', 1, false], ['c', 1, false]])).cleared).toBe(true)
  })

  it('an exercise missing from the session is not done', () => {
    expect(dropOutcome(d, session([['a', 1, true], ['b', 1, true]]))).toEqual({ done: 2, total: 3, cleared: false })
  })
})

describe('focusOptions', () => {
  const bag = (slots: Bag['slots'], cooldown: Muscle[] = []): Bag => ({ seed: 's', next: 1, slots, cooldown })

  it('lists muscles left in the bag, minus cooldown', () => {
    expect(focusOptions(bag(['core', 'wildcard', 'chest', 'back'], ['back']))).toEqual(['chest', 'core'])
  })

  it('skips muscles with no exercise for the owned gear', () => {
    expect(focusOptions(bag(['biceps', 'chest']), [])).toEqual(['chest'])
  })

  it('an empty bag (or only the wildcard) offers the next bag', () => {
    expect(focusOptions(bag([]))).toEqual(MUSCLES)
    expect(focusOptions(bag(['wildcard'], ['chest']))).toEqual(MUSCLES.filter((m) => m !== 'chest'))
  })

  it('every option can be drawn as a focus drop', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const b = { ...deriveBag([], seed), cooldown: ['chest', 'back', 'quads'] as Muscle[] }
      for (const m of focusOptions(b)) expect(drawDrop(b, `${seed}-f`, 3, { focus: m }).muscles[0]).toBe(m)
    }
  })
})

describe('countdown', () => {
  it('shows days and minutes, then hours to seconds, then minutes and seconds', () => {
    expect(countdown(((2 * 24 + 4) * 60 + 12) * 60000)).toBe('2d 4h 12m')
    expect(countdown(((4 * 60 + 12) * 60 + 5) * 1000)).toBe('4h 12m 05s')
    expect(countdown((12 * 60 + 5) * 1000)).toBe('12m 05s')
    expect(countdown(-5000)).toBe('0m 00s')
  })

  it('dayStart is local midnight', () => {
    expect(dayStart(WEEK[0])).toBe(MON)
    expect(dayStart(WEEK[6], 1)).toBe(new Date(2026, 0, 12).getTime())
  })
})

describe('cancelledDropFor', () => {
  const drawn = drawDrop(deriveBag([], 'seed0'), 'c1', 3)
  const cancelled = mk({ id: 'c1', kind: 'summon', muscles: drawn.muscles, exerciseIds: drawn.exerciseIds, openedAt: at(0, 9), deleted: true })
  const opts = { today: WEEK[0] }

  it('brings back the newest cancelled drop of the same kind', () => {
    const older = { ...cancelled, id: 'c0', openedAt: at(0, 8) }
    expect(cancelledDropFor([older, cancelled], [], 'summon', opts)?.id).toBe('c1')
    expect(cancelledDropFor([cancelled], [], 'focus', opts)).toBeUndefined()
    expect(cancelledDropFor([cancelled], [], 'summon', { ...opts, focus: 'chest' })).toBeUndefined()
  })

  it('not once another drop cleared after it, or once it finished', () => {
    expect(cancelledDropFor([cancelled], [mk({ id: 'z', clearedAt: at(0, 10) })], 'summon', opts)).toBeUndefined()
    expect(cancelledDropFor([cancelled], [mk({ id: 'z', clearedAt: at(0, 8) })], 'summon', opts)?.id).toBe('c1')
    expect(cancelledDropFor([{ ...cancelled, partial: true }], [], 'summon', opts)).toBeUndefined()
  })

  it('a scheduled drop only on its own day', () => {
    const s = { ...cancelled, kind: 'scheduled' as const }
    expect(cancelledDropFor([s], [], 'scheduled', opts)?.id).toBe('c1')
    expect(cancelledDropFor([s], [], 'scheduled', { today: WEEK[1] })).toBeUndefined()
  })

  it('not when an exercise no longer fits your gear', () => {
    expect(cancelledDropFor([cancelled], [], 'summon', { ...opts, gear: [] })).toBeUndefined()
  })
})

describe('reopenable', () => {
  const H = 3600000
  const now = new Date(2026, 0, 7, 20).getTime()
  const done = (id: string, date: number, extra = {}) => ({ id, date, finished: true, ...extra })

  it('offers the latest lifting workout for an hour, never cardio', () => {
    const sessions = [done('a', now - 3 * H), done('b', now - 30 * 60000), done('c', now - 10 * 60000, { kind: 'cardio' as const })]
    expect(reopenable(sessions, [], now)?.id).toBe('b')
    expect(reopenable(sessions, [], now + H)).toBeUndefined()
  })

  it('keeps a drop ended early reopenable for a day', () => {
    const sessions = [done('a', now - 3 * H, { dropId: 'd' })]
    expect(reopenable(sessions, [{ id: 'd', partial: true }], now)?.id).toBe('a')
    expect(reopenable(sessions, [{ id: 'd', clearedAt: now - 3 * H }], now)).toBeUndefined()
    expect(reopenable(sessions, [{ id: 'd', partial: true }], now + 20 * H)?.id).toBe('a')
    expect(reopenable(sessions, [{ id: 'd', partial: true }], now + 22 * H)).toBeUndefined()
  })

  it('is off once the workout in progress has something done, not before', () => {
    const sessions = [done('a', now - 60000)]
    const draft = (d: boolean) => ({ id: 'b', date: now, finished: false, entries: [{ done: d }] })
    expect(reopenable([...sessions, draft(false)], [{ id: 'x' }], now)?.id).toBe('a')
    expect(reopenable([...sessions, draft(true)], [{ id: 'x' }], now)).toBeUndefined()
  })
})

describe('swapOptions', () => {
  it('offers the same muscle only, minus what the drop already has and what the gear rules out', () => {
    const opts = swapOptions('lib-db-fly', ['lib-db-fly'], ['dumbbells'])
    expect(opts.length).toBeGreaterThan(0)
    expect(opts.every((e) => e.muscle === 'chest' && e.id !== 'lib-db-fly' && e.needs.every((g) => g === 'dumbbells'))).toBe(true)
    expect(swapOptions('custom-id', [], ['dumbbells'])).toEqual([])
  })
})
