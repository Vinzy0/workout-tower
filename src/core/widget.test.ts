import { describe, expect, it } from 'vitest'
import { scheduleFor } from './drops'
import type { GoalChange } from './types'
import { buildWidgetState } from './widget'

const local = (day: number, hour = 0) => new Date(2026, 0, day, hour).getTime()
const settings = { dropSeed: 'seed' }
const goal = (day: number, count: number): GoalChange => ({ id: `goal-${day}`, goal: count, at: local(day), updatedAt: local(day) })

describe('buildWidgetState', () => {
  it('uses the goal in effect for the current and next week', () => {
    const now = local(7, 12)
    const days = [...scheduleFor(local(5), 2, settings.dropSeed), ...scheduleFor(local(12), 5, settings.dropSeed)]
    expect(buildWidgetState(now, settings, [goal(5, 2), goal(12, 5)], [], [])).toEqual({
      height: 0,
      week: { done: 0, goal: 2 },
      schedule: days.map((day) => ({ day, cleared: false })),
      updatedAt: now,
    })
  })

  it('marks scheduled clears and keeps dates from partial, deleted and future clears waiting', () => {
    const { schedule } = buildWidgetState(local(11, 12), settings, [goal(5, 4)], [
      { kind: 'scheduled', day: '2026-01-05', clearedAt: local(5, 8) },
      { kind: 'scheduled', day: '2026-01-09', clearedAt: local(9, 8), deleted: true },
      { kind: 'scheduled', day: '2026-01-10' },
      { kind: 'scheduled', day: '2026-01-11', clearedAt: local(11, 13) },
      { kind: 'summon', day: '2026-01-11', clearedAt: local(11, 8) },
    ], [])
    expect(schedule.slice(0, 4)).toEqual([
      { day: '2026-01-05', cleared: true },
      { day: '2026-01-09', cleared: false },
      { day: '2026-01-10', cleared: false },
      { day: '2026-01-11', cleared: false },
    ])
  })

  it('includes a drop cleared today when there is no scheduled drop today', () => {
    const { schedule } = buildWidgetState(local(6, 12), settings, [goal(5, 4)], [
      { kind: 'scheduled', day: '2026-01-05', clearedAt: local(6, 8) },
    ], [])
    expect(schedule.slice(0, 3)).toEqual([
      { day: '2026-01-05', cleared: true },
      { day: '2026-01-06', cleared: true },
      { day: '2026-01-09', cleared: false },
    ])
  })

  it('derives tower height and weekly progress from live finished sessions even before a drop seed exists', () => {
    const now = local(12, 12)
    const sessions = [
      { date: local(5, 8), finished: true },
      { date: local(7, 8), finished: true },
      { date: local(12, 7), finished: true },
      { date: local(12, 8), finished: false },
      { date: local(12, 9), finished: true, deleted: true },
      { date: local(12, 13), finished: true },
    ]
    expect(buildWidgetState(now, {}, [goal(5, 2)], [], sessions)).toEqual({ height: 1, week: { done: 1, goal: 2 }, schedule: [], updatedAt: now })
  })
})
