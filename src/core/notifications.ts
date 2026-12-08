import { isoDate, scheduleFor } from './drops'
import { addWeeks, computeTower, goalAt, towerDates, weekStart } from './tower'
import type { Drop, GoalChange, Session, Settings } from './types'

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

export type Reminder = { id: number; day: string; at: Date; title: string; body: string }

const DAY_MS = 86400000
const startOfDay = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * Nudges for the next `days` days, planned from today's state as if nothing else happens. The app
 * re-plans after every workout, so a cleared drop or a met goal silences the matching nudges.
 * Per day: drop-day follow-ups (13:00, 19:00, 21:30), a weekly pace nudge (12:00, or 10:00 and
 * 18:00 on Sunday when the tower would crack), and an idle nudge (17:30) after 2+ days off.
 * Ids are YYYYMMDD * 10 + slot, so they never collide with the drop-landed ids (YYYYMMDD).
 */
export function reminderNotifications(
  now: number,
  { dropSeed, reminders }: Pick<Settings, 'dropSeed' | 'reminders'>,
  goals: GoalChange[],
  drops: Pick<Drop, 'kind' | 'day' | 'clearedAt' | 'deleted'>[],
  sessions: Pick<Session, 'date' | 'finished' | 'deleted' | 'kind'>[],
  days = 7,
): Reminder[] {
  if (!dropSeed || reminders === 'drops') return []
  const tower = computeTower(towerDates(sessions), goals, now)
  const thisWeek = weekStart(now)
  const cleared = new Set(drops.filter((d) => d.kind === 'scheduled' && !d.deleted && d.clearedAt != null).map((d) => d.day))
  const lifts = sessions.filter((s) => s.finished && !s.deleted && s.kind !== 'cardio').map((s) => s.date)
  const last = lifts.length ? Math.max(...lifts) : undefined
  const out: Reminder[] = []
  const t = new Date(now)
  for (let i = 0; i < days; i++) {
    const date = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i)
    const day = isoDate(date.getTime())
    const ws = weekStart(date.getTime())
    const goal = ws === thisWeek ? tower.week.goal : goalAt(goals, ws)
    const dropDay = !cleared.has(day) && scheduleFor(ws, goal, dropSeed).includes(day)
    const push = (slot: number, h: number, m: number, title: string, body: string) => {
      const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m)
      if (at.getTime() > now) out.push({ id: Number(day.replaceAll('-', '')) * 10 + slot, day, at, title, body })
    }
    if (dropDay) {
      push(1, 13, 0, 'Your drop is still waiting', 'Open it before midnight or it expires.')
      push(2, 19, 0, '5 hours left on today’s drop', 'One workout keeps your tower climbing.')
      push(3, 21, 30, 'Last call: your drop expires at midnight', 'A short session still counts.')
    }
    const left = goal - (ws === thisWeek ? tower.week.count : 0)
    const daysLeft = 7 - ((date.getDay() + 6) % 7) // including this day
    if (left > 0 && daysLeft === 1) {
      push(4, 10, 0, 'Last day of the week', `${plural(left, 'workout')} to go or your tower cracks tonight.`)
      push(5, 18, 0, `Your tower cracks at midnight`, `Still ${plural(left, 'workout')} short this week. Summon a drop now.`)
    } else if (left > 0 && !dropDay) {
      push(4, 12, 0, `${plural(left, 'workout')} left this week`, `${plural(daysLeft, 'day')} to go. Summon a drop and knock one out.`)
    }
    const idle = last == null ? 0 : Math.round((date.getTime() - startOfDay(last)) / DAY_MS)
    if (idle >= 2 && !dropDay) push(6, 17, 30, `${idle} days without a workout`, 'Your tower is waiting. Even 20 minutes counts.')
  }
  return out
}
