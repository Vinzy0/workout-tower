import { describe, expect, it } from 'vitest'
import { coachAfter, coachNote, isCloseCall, isPR, lastBest, recentSets, targetFor, targetSet, workoutProgress } from './progression'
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

const runs = (...bests: [number, number][]) => bests.map(([w, r], i) => session(i + 1, [entry(squat, w, r)]))

describe('targetSet', () => {
  it('starts a new set at the primary target, snapped to the wheel in the current unit', () => {
    expect(targetSet(runs([15, 10]), squat, 2.5, 'kg')).toEqual(set(15, 11))
    expect(targetSet(runs([15, 12], [15, 12]), squat, 2.5, 'kg')).toEqual(set(17.5, 8))
    expect(targetSet(runs([15, 10]), squat, 2.5, 'lb')).toEqual(set(toKg(32.5, 'lb'), 11))
  })

  it('is undefined the first time and for exercises without a range', () => {
    expect(targetSet([], squat, 2.5, 'kg')).toBeUndefined()
    expect(targetSet([session(1, [entry('custom', 10, 10)])], 'custom', 2.5, 'kg')).toBeUndefined()
  })
})

describe('isCloseCall', () => {
  it('is kind about one rep or one step down, not about bigger drops', () => {
    expect(isCloseCall(set(15, 9), set(15, 10), 2.5)).toBe(true)
    expect(isCloseCall(set(15, 8), set(15, 10), 2.5)).toBe(false)
    expect(isCloseCall(set(12.5, 10), set(15, 10), 2.5)).toBe(true)
    expect(isCloseCall(set(10, 10), set(15, 10), 2.5)).toBe(false)
  })
})

describe('coachNote', () => {
  it('says nothing while you keep moving or have too little history', () => {
    expect(coachNote(runs([15, 10]), squat, 2.5)).toBeUndefined()
    expect(coachNote(runs([15, 10], [15, 11], [15, 12], [17.5, 8]), squat, 2.5)).toBeUndefined()
    expect(coachNote(runs([15, 10], [15, 10], [15, 10]), squat, 2.5)).toBeUndefined() // only 2 sessions without a beat
    expect(coachNote(runs([15, 10], [15, 10], [15, 10], [15, 10]), 'custom', 2.5)).toBeUndefined()
  })

  it('calls out 3 sessions without beating the best, with the next rep or step to chase', () => {
    expect(coachNote(runs([15, 10], [15, 10], [15, 9], [15, 10]), squat, 2.5)).toMatchObject({
      kind: 'stuck',
      text: "You haven't beaten 15 kg × 10 in 3 sessions. Push for 11 on your first set today.",
    })
    expect(coachNote(runs([15, 12], [15, 12], [15, 12], [15, 12]), squat, 2.5)?.text).toBe(
      "You haven't beaten 15 kg × 12 in 3 sessions. Go for 17.5 kg × 8 today.",
    )
  })

  it('asks to take back the next step when stuck below the best after a slide', () => {
    expect(coachNote(runs([15, 10], [15, 10], [12.5, 10], [10, 10], [10, 11]), squat, 2.5)?.text).toBe(
      "You haven't beaten 15 kg × 10 in 4 sessions. Take back 12.5 kg today, even for 8 reps.",
    )
  })

  it('counts climbing back to a heavier in-range weight as moving, so a comeback is not a stall', () => {
    expect(coachNote(runs([20, 10], [10, 10], [12.5, 10], [15, 10]), squat, 2.5)).toBeUndefined()
  })

  it('suggests about 10% lighter, rounded down to the step, after 5 stuck sessions', () => {
    const note = coachNote(runs([15, 10], [15, 10], [15, 9], [15, 10], [15, 10], [15, 10]), squat, 2.5)
    expect(note).toMatchObject({
      kind: 'reset',
      text: "You haven't beaten 15 kg × 10 in 5 sessions. Drop to 12.5 kg and climb back. You'll pass 15 kg within a few weeks.",
    })
    expect(coachNote(runs([17.5, 10], [17.5, 10], [17.5, 10], [17.5, 10], [17.5, 10], [17.5, 10]), squat, 2.5)?.text).toContain('Drop to 15 kg')
  })

  it('points at the easier variant when there is no load to drop', () => {
    const pullups = [1, 2, 3, 4, 5, 6].map((d) => session(d, [entry('lib-pull-up', 0, 6)]))
    expect(coachNote(pullups, 'lib-pull-up', 2.5)?.text).toBe(
      "You haven't beaten 0 kg × 6 in 5 sessions. Make it easier for a few sessions: Slow 5 s lowering only (negatives). Then climb back.",
    )
  })

  it('calls out a slide first, even over a long stall', () => {
    const slide = runs([20, 10], [20, 10], [20, 10], [20, 10], [17.5, 10], [15, 10])
    expect(coachNote(slide, squat, 2.5)).toEqual({
      kind: 'sliding',
      text: "You've dropped from 20 kg to 15 kg. Take back 17.5 kg today, even for 8 reps.",
    })
    expect(coachNote(runs([20, 10], [17.5, 10], [17.5, 10]), squat, 2.5)).toBeUndefined()
  })

  it('uses the caller formatting, seconds for plank, and "next time" wording', () => {
    const planks = [1, 2, 3, 4].map((d) => session(d, [entry('lib-plank-reps-seconds', 0, 45)]))
    const fmt = (kg: number) => (kg === 0 ? 'BW' : `+${kg} kg`)
    expect(coachNote(planks, 'lib-plank-reps-seconds', 2.5, fmt, 'next time')?.text).toBe(
      "You haven't beaten BW × 45 in 3 sessions. Push for 46 seconds on your first set next time.",
    )
  })
})

describe('coachAfter', () => {
  const stuck = runs([15, 10], [15, 10], [15, 10], [15, 10])

  it('celebrates a broken stall or a stopped slide', () => {
    expect(coachAfter(session(9, [entry(squat, 15, 11)]), stuck, squat, 2.5)).toEqual({
      kind: 'broken',
      text: 'Stall broken! You beat your best today. Keep climbing.',
    })
    expect(coachAfter(session(9, [entry(squat, 17.5, 8)]), runs([20, 10], [17.5, 10], [15, 10]), squat, 2.5)?.kind).toBe('broken')
  })

  it('evaluates with today included, speaking about next time, and ignores the stored copy of today', () => {
    const today = session(9, [entry(squat, 15, 10)])
    expect(coachAfter(today, [...stuck, today], squat, 2.5)).toEqual({
      kind: 'stuck',
      text: "You haven't beaten 15 kg × 10 in 4 sessions. Push for 11 on your first set next time.",
    })
    expect(coachAfter(session(9, [entry(squat, 15, 11)]), runs([15, 10]), squat, 2.5)).toBeUndefined()
  })

  it('cheers a PR over last session even while still under the all-time best', () => {
    const history = runs([15, 10], [12.5, 10], [12.5, 10], [10, 10])
    expect(coachAfter(session(9, [entry(squat, 10, 11)]), history, squat, 2.5)).toEqual({
      kind: 'broken',
      text: 'Up on last time, nice. Keep climbing toward your best, 15 kg × 10.',
    })
  })
})
