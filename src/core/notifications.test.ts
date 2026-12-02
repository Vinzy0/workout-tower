import { describe, expect, it } from 'vitest'
import { scheduleFor } from './drops'
import { dropNotifications, notificationTime } from './notifications'
import type { GoalChange } from './types'

const local = (day: number, hour = 0, minute = 0) => new Date(2026, 0, day, hour, minute).getTime()
const settings = { dropSeed: 'seed' }
const goal = (day: number, count: number): GoalChange => ({ id: `goal-${day}`, goal: count, at: local(day), updatedAt: local(day) })

describe('dropNotifications', () => {
  it('waits for the drop seed to exist', () => {
    expect(dropNotifications(local(7), {}, [goal(5, 4)], [])).toEqual([])
  })

  it('includes a future reminder today and excludes its time once reached', () => {
    const goals = [goal(5, 4)] // Wednesday is scheduled in Grind.
    const before = dropNotifications(local(7, 7, 29), settings, goals, [])
    expect(before[0]).toEqual({ id: 20260107, day: '2026-01-07', at: new Date(local(7, 7, 30)) })
    const at = dropNotifications(local(7, 7, 30), settings, goals, [])
    expect(at.map((n) => n.id)).not.toContain(20260107)
    expect(at.every((n) => n.at.getTime() > local(7, 7, 30))).toBe(true)
  })

  it('uses the goal in effect for each week within the 14 local dates', () => {
    const goals = [goal(5, 2), goal(12, 5), goal(19, 4)]
    const upcoming = dropNotifications(local(7, 12), { ...settings, notifyAt: '18:45' }, goals, [])
    expect(upcoming.map((n) => n.day)).toEqual([
      ...scheduleFor(local(5), 2, settings.dropSeed).filter((d) => d >= '2026-01-07'),
      ...scheduleFor(local(12), 5, settings.dropSeed),
      '2026-01-19',
    ])
    expect(upcoming.every((n) => n.at.getHours() === 18 && n.at.getMinutes() === 45)).toBe(true)
  })

  it('omits live cleared scheduled drops and keeps partial, deleted and summon days', () => {
    const upcoming = dropNotifications(local(5), settings, [goal(5, 4)], [
      { kind: 'scheduled', day: '2026-01-05', clearedAt: local(5, 7) },
      { kind: 'scheduled', day: '2026-01-07' },
      { kind: 'scheduled', day: '2026-01-09', clearedAt: local(9, 7), deleted: true },
      { kind: 'summon', day: '2026-01-11', clearedAt: local(11, 7) },
    ])
    expect(upcoming.map((n) => n.id)).toEqual([20260107, 20260109, 20260111, 20260112, 20260114, 20260116, 20260118])
  })

  it('uses a safe default for an invalid imported time and accepts midnight', () => {
    expect(notificationTime('24:30')).toBe('07:30')
    expect(notificationTime('00:00')).toBe('00:00')
  })
})
