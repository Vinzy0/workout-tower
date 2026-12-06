import { isoDate, scheduleFor } from './drops'
import { addWeeks, computeTower, goalAt, weekStart } from './tower'
import type { Drop, GoalChange, Session, Settings } from './types'

export function buildWidgetState(
  now: number,
  { dropSeed }: Pick<Settings, 'dropSeed'>,
  goals: GoalChange[],
  drops: Pick<Drop, 'kind' | 'day' | 'clearedAt' | 'deleted'>[],
  sessions: Pick<Session, 'date' | 'finished' | 'deleted'>[],
) {
  const week = weekStart(now)
  const today = isoDate(now)
  const clearedScheduled = new Set<string>()
  let clearedToday = false
  for (const { kind, day, clearedAt, deleted } of drops) {
    if (deleted || clearedAt == null || clearedAt > now) continue
    if (kind === 'scheduled') clearedScheduled.add(day)
    if (isoDate(clearedAt) === today) clearedToday = true
  }

  const schedule = dropSeed
    ? [week, addWeeks(week, 1)].flatMap((start) =>
        scheduleFor(start, goalAt(goals, start), dropSeed).map((day) => ({ day, cleared: clearedScheduled.has(day) })),
      )
    : []
  // On a day with no scheduled drop, Home can still show a drop cleared that day.
  if (clearedToday && !schedule.some(({ day }) => day === today)) {
    schedule.push({ day: today, cleared: true })
    schedule.sort((a, b) => a.day.localeCompare(b.day))
  }

  const dates = sessions.filter((s) => s.finished && !s.deleted).map((s) => s.date)
  const tower = computeTower(dates, goals, now)
  // Every finished session counts toward the week, whatever its kind.
  return { height: tower.height, week: { done: tower.week.count, goal: tower.week.goal }, schedule, updatedAt: now }
}
