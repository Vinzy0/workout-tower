import { describe, expect, it } from 'vitest'
import { deriveBag, drawDrop, focusOptions, rotationFor, seasonOf } from './drops'
import { poolFor } from './library'
import { pick, rng } from './rng'
import { recapFor } from './seasonRecap'
import { addWeeks } from './tower'
import { GEAR, MUSCLES, type Drop, type Gear, type Session } from './types'

const EPOCH = new Date(2026, 0, 5).getTime() // Monday
const SEED = 'seasons'

describe('seasonOf', () => {
  it('starts the first season on the local Monday of the earliest non-deleted open, even if it was never cleared', () => {
    const drops = [
      { openedAt: addWeeks(EPOCH, 4) },
      { openedAt: new Date(2026, 0, 11, 23, 59).getTime() },
      { openedAt: addWeeks(EPOCH, -6), deleted: true },
    ]
    expect(seasonOf(drops, addWeeks(EPOCH, 6) - 1)).toEqual({ epoch: EPOCH, index: 0, week: 6, start: EPOCH })
    expect(seasonOf(drops, addWeeks(EPOCH, 6))).toEqual({ epoch: EPOCH, index: 1, week: 1, start: addWeeks(EPOCH, 6) })
    expect(seasonOf(drops, addWeeks(EPOCH, 14))).toMatchObject({ index: 2, week: 3 })
  })

  it('previews season one, week one with no live drops', () => {
    expect(seasonOf([{ openedAt: 0, deleted: true }], EPOCH + 1)).toEqual({ epoch: EPOCH, index: 0, week: 1, start: EPOCH })
  })
})

describe('rotationFor', () => {
  it('uses the season seed and keeps the compound and other slots distinct', () => {
    const back = poolFor('back')
    const rand = rng(`${SEED}|season|0|back`)
    expect(rotationFor('back', SEED, 0)).toEqual([
      pick(back.filter((e) => e.compound), rand),
      pick(back.filter((e) => !e.compound), rand),
    ])
    for (const muscle of MUSCLES) {
      const pool = poolFor(muscle)
      const rotation = rotationFor(muscle, SEED, 7)
      expect(rotationFor(muscle, SEED, 7)).toEqual(rotation)
      expect(new Set(rotation)).toHaveProperty('size', 2)
      expect(rotation.filter((e) => e.compound)).toHaveLength(pool.every((e) => e.compound) ? 2 : Number(pool.some((e) => e.compound)))
    }
  })

  it('prioritizes each slot, repeats forced picks, and uses an unused alternative whenever one exists', () => {
    const gearSets: Gear[][] = [GEAR, [], ['dumbbells'], ['dumbbells', 'bench'], ['pulldown'], ['pullupBar']]
    for (const gear of gearSets) for (const muscle of MUSCLES) {
      const pool = poolFor(muscle, gear)
      let previous = rotationFor(muscle, SEED, 0, gear)
      for (let s = 1; s <= 6; s++) {
        const rotation = rotationFor(muscle, SEED, s, gear)
        expect(rotation).toHaveLength(Math.min(2, pool.length))
        for (const e of rotation) expect(pool).toContain(e)
        if (pool.length > 1) {
          const hasCompound = pool.some((e) => e.compound)
          const firstSlot = pool.filter((e) => e.compound === hasCompound)
          const otherSlot = pool.filter((e) => e !== rotation[0] && (!pool.some((item) => !item.compound) || !e.compound))
          expect(firstSlot).toContain(rotation[0])
          expect(otherSlot).toContain(rotation[1])
          expect(rotation[0]).not.toBe(rotation[1])
          if (firstSlot.some((e) => !previous.includes(e))) expect(previous).not.toContain(rotation[0])
          if (otherSlot.some((e) => !previous.includes(e))) expect(previous).not.toContain(rotation[1])
        }
        previous = rotation
      }
    }
    expect(rotationFor('chest', SEED, 1)[1].name).toBe('DB fly')
    expect(rotationFor('chest', SEED, 0, []).map((e) => e.name)).toEqual(['Push-up'])
    expect(rotationFor('biceps', SEED, 0, [])).toEqual([])
  })
})

describe('seasonal draws', () => {
  it('uses only the rotation for ordinary and focus draws and replays the same bag across a rollover', () => {
    for (const gear of [GEAR, [], ['pulldown']] satisfies Gear[][]) {
      const past = drawDrop(deriveBag([], SEED), 'past', 3, { gear })
      const drop = { ...past, id: 'past', clearedAt: EPOCH }
      const bag = deriveBag([drop], SEED)
      expect(bag).toEqual(past.bag)
      const focus = focusOptions(bag, gear)[0]
      for (const chosen of [undefined, focus]) for (let i = 0; i < 20; i++) {
        const id = `next-${i}`
        const draw = drawDrop(bag, id, 4, { gear, focus: chosen, season: 1 })
        const before = drawDrop(bag, id, 4, { gear, focus: chosen, season: 0 })
        expect(draw.bag).toEqual(before.bag)
        expect(draw.muscles).toEqual(before.muscles)
        expect(draw.wild).toEqual(before.wild)
        if (chosen) expect(draw.muscles[0]).toBe(chosen)
        draw.muscles.forEach((muscle, n) => {
          expect(rotationFor(muscle, SEED, 1, gear).map((e) => e.id)).toContain(draw.exerciseIds[n])
        })
        expect(deriveBag([drop, { ...draw, id, clearedAt: addWeeks(EPOCH, 6) }], SEED)).toEqual(draw.bag)
      }
    }
  })
})

describe('recapFor', () => {
  const end = addWeeks(EPOCH, 6)
  const drop = (id: string, extra: Partial<Drop> = {}): Drop => ({
    id, kind: 'summon', openedAt: EPOCH, clearedAt: EPOCH + 1, day: '2026-01-05',
    muscles: ['chest', 'back'], exerciseIds: ['press', 'row'], sets: 3, rarity: 'common', updatedAt: EPOCH, ...extra,
  })
  const session = (id: string, date: number, setCounts: [press: number, row: number], extra: Partial<Session> = {}): Session => ({
    id, dropId: id, date, presetId: '', finished: true, updatedAt: date,
    entries: setCounts.map((sets, i) => ({ exerciseId: i === 0 ? 'press' : 'row', sets: Array.from({ length: sets }, () => ({ reps: 10, weight: 2 })), done: false })),
    ...extra,
  })

  it('counts completed work at finish, includes partials, and ignores drafts, free sessions and deletes', () => {
    const partial = session('partial', end - 1, [1, 3])
    partial.entries[0].done = true
    const drops = [
      drop('clear', { sessionId: 'clear', clearedAt: EPOCH, prs: ['press', 'row'] }),
      drop('partial', { clearedAt: undefined, partial: true, prs: ['press'] }),
      drop('next', { clearedAt: end }),
      drop('open', { clearedAt: undefined }),
      drop('deleted', { deleted: true, prs: ['press'] }),
      drop('deleted-session', { clearedAt: undefined, partial: true, prs: ['press'] }),
    ]
    const sessions = [
      session('clear', EPOCH, [2, 1]), session('other-device', EPOCH, [3, 3], { dropId: 'clear' }),
      partial, session('next', end, [1, 1]),
      session('open', EPOCH, [3, 3], { finished: false }), session('deleted', EPOCH, [3, 3]),
      session('deleted-session', EPOCH, [3, 3], { deleted: true }), session('free', EPOCH, [2, 2], { dropId: undefined }),
    ]
    expect(recapFor(EPOCH, 0, drops, sessions)).toEqual({
      cleared: 1, sets: 4, prs: 3, mostTrained: ['chest'],
      leastTrained: MUSCLES.filter((m) => m !== 'chest' && m !== 'back'), musclesTrained: 2,
    })
    expect(recapFor(EPOCH, 1, drops, sessions)).toMatchObject({ cleared: 1, sets: 2, prs: 0, mostTrained: ['chest', 'back'] })
  })

  it('returns an empty recap for a season without completed work', () => {
    expect(recapFor(EPOCH, 2, [drop('old')], [])).toEqual({
      cleared: 0, sets: 0, prs: 0, mostTrained: [], leastTrained: [], musclesTrained: 0,
    })
  })
})
