import { describe, expect, it } from 'vitest'
import { scheduleFor } from './drops'
import { dropNotifications, notificationTime, reminderNotifications } from './notifications'
import type { GoalChange } from './types'

const local = (day: number, hour = 0, minute = 0) => new Date(2026, 0, day, hour, minute).getTime()
const settings = { dropSeed: 'seed' }
const goal = (day: number, count: number): GoalChange => ({ id: `goal-${day}`, goal: count, at: local(day), updatedAt: local(day) })

describe('dropNotifications', () => {
  it('waits for the drop seed to exist', () => {
    expect(dropNotifications(local(7), {}, [goal(5, 4)], [])).toEqual([])
  })

  it('includes a future reminder today and excludes its time once reached', () => {
    const goals = [goal(5, 4)]
    const before = dropNotifications(local(9, 7, 29), settings, goals, [])
    expect(before[0]).toEqual({ id: 20260109, day: '2026-01-09', at: new Date(local(9, 7, 30)) })
    const at = dropNotifications(local(9, 7, 30), settings, goals, [])
    expect(at.map((n) => n.id)).not.toContain(20260109)
    expect(at.every((n) => n.at.getTime() > local(9, 7, 30))).toBe(true)
  })

  it('uses the goal in effect for each week within the 14 local dates', () => {
    const goals = [goal(5, 2), goal(12, 5), goal(19, 4)]
    const upcoming = dropNotifications(local(7, 12), { ...settings, notifyAt: '18:45' }, goals, [])
    expect(upcoming.map((n) => n.day)).toEqual([
      ...scheduleFor(local(5), 2, settings.dropSeed).filter((d) => d >= '2026-01-07'),
      ...scheduleFor(local(12), 5, settings.dropSeed),
      '2026-01-20',
    ])
    expect(upcoming.every((n) => n.at.getHours() === 18 && n.at.getMinutes() === 45)).toBe(true)
  })

  it('omits live cleared scheduled drops and keeps partial, deleted and summon days', () => {
    const upcoming = dropNotifications(local(5), settings, [goal(5, 4)], [
      { kind: 'scheduled', day: '2026-01-05', clearedAt: local(5, 7) },
      { kind: 'scheduled', day: '2026-01-09' },
      { kind: 'scheduled', day: '2026-01-10', clearedAt: local(10, 7), deleted: true },
      { kind: 'summon', day: '2026-01-11', clearedAt: local(11, 7) },
    ])
    expect(upcoming.map((n) => n.id)).toEqual([20260109, 20260110, 20260111, 20260113, 20260114, 20260116, 20260117])
  })

  it('uses a safe default for an invalid imported time and accepts midnight', () => {
    expect(notificationTime('24:30')).toBe('07:30')
    expect(notificationTime('00:00')).toBe('00:00')
  })
})

describe('reminderNotifications', () => {
  // 2026-01-05 is a Monday. Goal 3 a week from long ago.
  const goals = [goal(1, 3)]
  const seed = { dropSeed: 'seed' }
  const lift = (day: number, hour = 18) => ({ date: local(day, hour), finished: true })
  const dropDays = scheduleFor(local(5), 3, 'seed')

  it('is off with "drops only" or before the seed exists', () => {
    expect(reminderNotifications(local(5, 6), { ...seed, reminders: 'drops' }, goals, [], [])).toEqual([])
    expect(reminderNotifications(local(5, 6), {}, goals, [], [])).toEqual([])
  })

  it('follows up three times on an uncleared drop day, and goes quiet once it is cleared', () => {
    const day = dropDays[0]
    const d = Number(day.slice(-2))
    const before = reminderNotifications(local(d, 6), seed, goals, [], [lift(d - 1)], 1)
    expect(before.filter((r) => r.day === day).map((r) => r.at.getHours())).toEqual([13, 19, 21])
    const after = reminderNotifications(local(d, 6), seed, goals, [{ kind: 'scheduled', day, clearedAt: local(d, 5) }], [lift(d, 5)], 1)
    expect(after.filter((r) => r.id % 10 <= 3)).toEqual([])
  })

  it('warns twice on Sunday when the week is short, never once the goal is met', () => {
    const sunday = reminderNotifications(local(11, 6), seed, goals, [], [lift(10)], 1)
    expect(sunday.find((r) => r.id === 202601114)?.body).toBe('2 workouts to go or your tower cracks tonight.')
    expect(sunday.some((r) => r.id === 202601115)).toBe(true)
    const met = reminderNotifications(local(11, 6), seed, goals, [], [lift(6), lift(8), lift(10)], 1)
    expect(met.some((r) => r.id % 10 === 4 || r.id % 10 === 5)).toBe(false)
  })

  it('nags after two idle days on days without a drop', () => {
    const plan = reminderNotifications(local(5, 6), seed, goals, [], [lift(3)], 7)
    const idle = plan.filter((r) => r.id % 10 === 6)
    expect(idle.length).toBeGreaterThan(0)
    expect(idle.every((r) => !dropDays.includes(r.day))).toBe(true)
    expect(idle[0].title).toMatch(/^\d+ days without a workout$/)
  })

  it('only schedules future times, with unique ids', () => {
    const plan = reminderNotifications(local(7, 15), seed, goals, [], [lift(5)], 7)
    expect(plan.every((r) => r.at.getTime() > local(7, 15))).toBe(true)
    expect(new Set(plan.map((r) => r.id)).size).toBe(plan.length)
  })
})
