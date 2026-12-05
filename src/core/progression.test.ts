import { describe, expect, it } from 'vitest'
import { isPR, lastBest, recentSets, targetFor, workoutProgress } from './progression'
import type { Session } from './types'
import { snapWeight, toKg, weightValues } from './units'

const squat = 'lib-goblet-squat'
const range = { repMin: 8, repMax: 12 }
const set = (weight: number, reps: number) => ({ weight, reps })
const attempt = (date: number, weight: number, reps: number) => ({ date, sets: [set(weight, reps)] })
const entry = (exerciseId: string, weight: number, reps: number, done = true) => ({ exerciseId, sets: [set(weight, reps)], done })
const session = (date: number, entries: Session['entries']): Session => ({ id: String(date), presetId: 'p', date, finished: true, entries, updatedAt: date })

describe('recentSets', () => {
  it('uses the two latest finished and performed sessions across drops and presets', () => {
    const history = [
      session(1, [entry(squat, 10, 9)]),
      session(2, [entry(squat, 12.5, 9, false)]), // performed fallback when no entry was marked done
      { ...session(3, [entry(squat, 15, 10)]), presetId: '', dropId: 'drop' },
      session(4, [entry(squat, 20, 11, false), entry('other', 20, 11)]),
      { ...session(5, [entry(squat, 20, 11)]), deleted: true },
      { ...session(6, [entry(squat, 20, 11)]), finished: false },
    ]
    expect(recentSets(history, squat)).toEqual([attempt(3, 15, 10), attempt(2, 12.5, 9)])
    expect(recentSets([...history].reverse(), squat)).toEqual([attempt(3, 15, 10), attempt(2, 12.5, 9)])
    expect(recentSets(history, 'unseen')).toEqual([])
  })
})

describe('lastBest', () => {
  it('chooses the heaviest in-range set and breaks weight ties with reps', () => {
    expect(lastBest([set(15, 12), set(17.5, 8), set(17.5, 11), set(20, 7), set(25, 13)], range)).toEqual(set(17.5, 11))
  })

  it('falls back to the heaviest set when all sets are outside the range', () => {
    expect(lastBest([set(15, 156), set(20, 5), set(20, 7)], range)).toEqual(set(20, 7))
    expect(lastBest([], range)).toBeUndefined()
  })
})

describe('targetFor', () => {
  it('offers another rep first and a weight increase as the alternative', () => {
    expect(targetFor(squat, [attempt(1, 15, 10)], 2.5)).toEqual({ range, choices: [set(15, 11), set(17.5, 8)] })
  })

  it('recommends weight first after two sessions at or over max at the same weight', () => {
    const last = attempt(2, 15, 12)
    expect(targetFor(squat, [last, attempt(1, 15, 13)], 2.5)?.choices).toEqual([set(17.5, 8), set(15, 12)])
    expect(targetFor(squat, [last, attempt(1, 15, 12), attempt(0, 10, 8)], 2.5)?.choices).toEqual([set(17.5, 8), set(15, 12)])
    // Secondary stays at max even if lastBest is an in-range set below max alongside an over-max set at the same weight
    expect(targetFor(squat, [{ date: 2, sets: [set(15, 13), set(15, 10)] }, attempt(1, 15, 12)], 2.5)?.choices).toEqual([
      set(17.5, 8),
      set(15, 12),
    ])
    expect(targetFor(squat, [last, attempt(1, 12.5, 12)], 2.5)?.choices).toEqual([set(15, 12), set(17.5, 8)])
    expect(targetFor(squat, [last, attempt(1, 15, 11)], 2.5)?.choices).toEqual([set(15, 12), set(17.5, 8)])
    expect(targetFor(squat, [last], 2.5)?.choices).toEqual([set(15, 12), set(17.5, 8)])
  })

  it('uses the fallback set while capping the same-weight target at max', () => {
    expect(targetFor(squat, [attempt(1, 15, 156)], 2.5)?.choices).toEqual([set(15, 12), set(17.5, 8)])
  })

  it('uses added load for bodyweight, seconds for plank, and converted lb increments', () => {
    expect(targetFor('lib-pull-up', [attempt(2, 0, 10), attempt(1, 0, 10)], 2.5)?.choices).toEqual([set(2.5, 5), set(0, 10)])
    expect(targetFor('lib-pull-up', [attempt(1, 5, 7)], 2.5)?.choices).toEqual([set(5, 8), set(7.5, 5)])
    expect(targetFor('lib-plank-reps-seconds', [attempt(1, 0, 45)], 2.5)?.choices).toEqual([set(0, 46), set(2.5, 30)])
    expect(targetFor('lib-plank-reps-seconds', [attempt(2, 0, 60), attempt(1, 0, 60)], 2.5)?.choices).toEqual([set(2.5, 30), set(0, 60)])
    const stepLb = toKg(2.5, 'lb')
    expect(targetFor(squat, [attempt(1, toKg(20, 'lb'), 10)], stepLb)?.choices).toEqual([
      set(toKg(20, 'lb'), 11),
      set(toKg(20, 'lb') + stepLb, 8),
    ])
  })

  it('gives first-time range guidance and skips custom and retired exercises', () => {
    expect(targetFor(squat, [], 2.5)).toEqual({ range })
    expect(targetFor('custom', [attempt(1, 15, 10)], 2.5)).toBeUndefined()
    expect(targetFor('lib-renegade-row', [attempt(1, 15, 8)], 2.5)).toBeUndefined()
  })

  it('rounds displayed target loads to the nearest selectable wheel value in the current unit and increment', () => {
    const choices = targetFor(squat, [attempt(1, 15, 10)], toKg(2.5, 'lb'))?.choices
    const lbWheel = weightValues(2.5, 'lb')
    const displayed = choices?.map((c) => ({ weight: snapWeight(c.weight, 2.5, 'lb'), reps: c.reps }))
    expect(displayed).toEqual([set(32.5, 11), set(35, 8)])
    for (const c of displayed ?? []) expect(lbWheel).toContain(c.weight)

    expect(snapWeight(15 + toKg(5, 'lb'), 5, 'lb')).toBe(40)
    expect(snapWeight(152.5, 2.5, 'kg')).toBe(150)
  })
})

describe('isPR', () => {
  it('accepts a heavier in-range set or more in-range reps at the same weight', () => {
    expect(isPR([set(17.5, 8)], set(15, 12), range)).toBe(true)
    expect(isPR([set(15, 12)], set(15, 11), range)).toBe(true)
    expect(isPR([set(15, 11), set(12.5, 12)], set(15, 11), range)).toBe(false)
  })

  it('rejects 1 kg × 156 as well as heavier sets outside either range limit', () => {
    expect(isPR([set(1, 156)], set(1, 10), range)).toBe(false)
    expect(isPR([set(1, 156)], set(0.5, 10), range)).toBe(false)
    expect(isPR([set(20, 7), set(20, 13)], set(15, 10), range)).toBe(false)
  })

  it('requires both a prior set and a range', () => {
    expect(isPR([set(15, 10)], undefined, range)).toBe(false)
    expect(isPR([set(15, 10)], set(12.5, 10), undefined)).toBe(false)
  })
})

describe('workoutProgress', () => {
  it('judges only performed exercises (including partial drops) and excludes the current session by id', () => {
    const last = session(1, [entry(squat, 15, 10), entry('lib-pull-up', 0, 10)])
    const done = { ...session(2, [entry(squat, 17.5, 8), entry('lib-pull-up', 2.5, 5, false)]), presetId: '', dropId: 'drop' }
    expect(workoutProgress(done, [last, done])).toEqual([{ exerciseId: squat, kind: 'pr', weightGain: 2.5 }])
  })

  it('uses the latest other finished session even when its timestamp is ahead of Finish', () => {
    const older = session(1, [entry(squat, 20, 10)])
    const synced = session(10, [entry(squat, 25, 10)])
    const done = session(5, [entry(squat, 22.5, 10)])
    expect(recentSets([older, synced, done], squat, done.id)).toEqual([attempt(10, 25, 10), attempt(1, 20, 10)])
    expect(workoutProgress(done, [older, synced, done])).toEqual([{ exerciseId: squat, kind: 'lower' }])
  })

  it('detects reps and added-load PRs (including plank and preset workouts) without counting out-of-range heavier sets', () => {
    const last = session(1, [entry('lib-pull-up', 0, 10), entry('lib-plank-reps-seconds', 0, 45), entry(squat, 15, 10)])
    const done = session(2, [
      entry('lib-pull-up', 2.5, 5),
      entry('lib-plank-reps-seconds', 0, 55),
      { exerciseId: squat, sets: [set(15, 11), set(20, 6)], done: true },
    ])
    expect(workoutProgress(done, [last])).toEqual([
      { exerciseId: 'lib-pull-up', kind: 'pr', weightGain: 2.5 },
      { exerciseId: 'lib-plank-reps-seconds', kind: 'pr', weightGain: 0 },
      { exerciseId: squat, kind: 'pr', weightGain: 0 },
    ])
  })

  it('reports a match or a lower effort and omits first attempts and exercises without ranges', () => {
    const last = session(1, [entry(squat, 15, 10), entry('lib-pull-up', 0, 10), entry('custom', 5, 10), entry('lib-renegade-row', 5, 8)])
    const done = session(2, [entry(squat, 15, 10), entry('lib-pull-up', 0, 9), entry('custom', 10, 10), entry('lib-renegade-row', 10, 8), entry('lib-plank-reps-seconds', 0, 45)])
    expect(workoutProgress(done, [last])).toEqual([{ exerciseId: squat, kind: 'matched' }, { exerciseId: 'lib-pull-up', kind: 'lower' }])
  })
})
