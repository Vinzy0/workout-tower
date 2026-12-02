import { isoDate, scheduleFor } from './drops'
import { addWeeks, goalAt, weekStart } from './tower'
import type { Drop, GoalChange, Settings } from './types'

export function notificationTime(value?: string): string {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '07:30'
}

/** The 14 local calendar dates starting today, excluding elapsed times and cleared scheduled drops. */
export function dropNotifications(
  now: number,
  { dropSeed, notifyAt }: Pick<Settings, 'dropSeed' | 'notifyAt'>,
  goals: GoalChange[],
  drops: Pick<Drop, 'kind' | 'day' | 'clearedAt' | 'deleted'>[],
): { id: number; day: string; at: Date }[] {
  if (!dropSeed) return []
  const t = new Date(now)
  const end = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 14).getTime()
  const firstDay = isoDate(now)
  const endDay = isoDate(end)
  const clock = notificationTime(notifyAt)
  const cleared = new Set(drops.filter((d) => d.kind === 'scheduled' && !d.deleted && d.clearedAt != null).map((d) => d.day))

  const notifications: { id: number; day: string; at: Date }[] = []
  for (let week = weekStart(now); week < end; week = addWeeks(week, 1)) {
    for (const day of scheduleFor(week, goalAt(goals, week), dropSeed)) {
      if (day < firstDay || day >= endDay || cleared.has(day)) continue
      const at = new Date(`${day}T${clock}:00`)
      if (at.getTime() > now) notifications.push({ id: Number(day.replaceAll('-', '')), day, at })
    }
  }
  return notifications
}
