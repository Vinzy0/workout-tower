import { describe, expect, it } from 'vitest'
import { cardioPlan, cardioSessions, fmtDistance, metTarget, toDistance, toMeters, type CardioLog } from './cardio'
import { dropStatus, scheduleFor } from './drops'
import { dropNotifications } from './notifications'
import { computeTower, weekStart } from './tower'
import { buildWidgetState } from './widget'
import type { GoalChange, Session } from './types'

const log = (minutes: number, km: number): CardioLog => ({ seconds: minutes * 60, meters: km * 1000 })

describe('cardioPlan', () => {
  it('starts at 20 min / 2.0 km, or 1.25 mi', () => {
    expect(cardioPlan([], 'km')).toEqual({ minutes: 20, distance: 2 })
    expect(cardioPlan([], 'mi')).toEqual({ minutes: 20, distance: 1.25 })
  })

  it('adds 0.1 to last time at the same minutes', () => {
    expect(cardioPlan([log(25, 2.4)], 'km')).toEqual({ minutes: 25, distance: 2.5 })
    expect(cardioPlan([log(20, 2)], 'mi')).toEqual({ minutes: 20, distance: 1.35 })
  })

  it('adds 2 min at the same pace after two targets met in a row', () => {
    // 2.0 meets the first-time target, 2.1 meets "2.1 at 20 min"
    expect(cardioPlan([log(20, 2), log(20, 2.1)], 'km')).toEqual({ minutes: 22, distance: 2.3 })
  })

  it('a target only counts as met within its minutes', () => {
    expect(metTarget(log(20, 2.1), { minutes: 20, distance: 2.1 }, 'km')).toBe(true)
    expect(metTarget(log(24, 2.1), { minutes: 20, distance: 2.1 }, 'km')).toBe(false)
    expect(metTarget(log(20, 2.05), { minutes: 20, distance: 2.1 }, 'km')).toBe(false)
  })

  it('coaches when stuck for three sessions', () => {
    expect(cardioPlan([log(20, 2), log(20, 2), log(20, 2)], 'km')).toEqual({
      minutes: 20, distance: 2.1, note: "You've walked 2.0 km in 20 min three times. Go for 2.1 km today.",
    })
    expect(cardioPlan([log(20, 2), log(20, 2), log(20, 2.1)], 'km').note).toBeUndefined()
  })

  it('never calls out a dip while every target is met (the +2 min target can round to a hair slower pace)', () => {
    expect(cardioPlan([log(20, 2), log(20, 2.1), log(22, 2.3), log(24, 2.5)], 'km')).toEqual({ minutes: 26, distance: 2.7 })
  })

  it('sliding wins over stuck and aims to match the session before the dip', () => {
    expect(cardioPlan([log(20, 2.2), log(20, 2.1), log(20, 2)], 'km')).toEqual({
      minutes: 20, distance: 2.2, note: 'Your pace has dipped two sessions running. Match your earlier 2.2 km in 20 min today.',
    })
  })
})

it('converts and formats distances in 0.05 steps', () => {
  expect(toDistance(2000, 'mi')).toBe(1.25)
  expect(toMeters(1.25, 'mi')).toBe(2012)
  expect(fmtDistance(2, 'km')).toBe('2.0 km')
  expect(fmtDistance(2.05, 'km')).toBe('2.05 km')
})

it('a finished cardio session adds to the weekly tower count', () => {
  const at = new Date(2026, 0, 6, 18).getTime()
  const goals: GoalChange[] = [{ id: 'g', goal: 2, at: new Date(2026, 0, 5).getTime(), updatedAt: 0 }]
  const lift: Session = { id: 'a', presetId: 'p', date: at, finished: true, entries: [], updatedAt: at }
  const cardio: Session = { id: 'b', presetId: '', kind: 'cardio', cardio: { seconds: 1200, meters: 2000 }, date: at + 1, finished: true, entries: [], updatedAt: at }
  const sessions = [lift, cardio]
  expect(cardioSessions(sessions).map((s) => s.id)).toEqual(['b'])
  const tower = computeTower(sessions.filter((s) => s.finished).map((s) => s.date), goals, at + 2)
  expect(tower.week.count).toBe(2)
  expect(tower.week.done).toBe(true)
})

it('cardio never stands in for a drop: the scheduled drop waits and its reminder still fires', () => {
  const ws = weekStart(new Date(2026, 0, 7).getTime())
  const goals: GoalChange[] = [{ id: 'g', goal: 3, at: ws, updatedAt: 0 }]
  const day = scheduleFor(ws, 3, 'seed')[0]
  const now = new Date(`${day}T06:00:00`).getTime()
  const cardio: Session = { id: 'c', presetId: '', kind: 'cardio', cardio: { seconds: 1200, meters: 2000 }, date: now - 60_000, finished: true, entries: [], updatedAt: now }
  // A cardio session never creates or clears a Drop, and these read only drops.
  expect(dropStatus([], scheduleFor(ws, 3, 'seed'), 3, now, ws).kind).toBe('waiting')
  expect(dropNotifications(now, { dropSeed: 'seed' }, goals, []).map((n) => n.day)).toContain(day)
  const widget = buildWidgetState(now, { dropSeed: 'seed' }, goals, [], [cardio])
  expect(widget.schedule.find((d) => d.day === day)).toEqual({ day, cleared: false })
})
