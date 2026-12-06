// Treadmill cardio: targets and coach notes. Pure, derived from finished cardio sessions.
import type { Session, Unit } from './types'

export type DistUnit = 'km' | 'mi'
export type CardioLog = { seconds: number; meters: number }
export type CardioTarget = { minutes: number; distance: number } // distance in the DistUnit
export type CardioPlan = CardioTarget & { note?: string }

const METERS: Record<DistUnit, number> = { km: 1000, mi: 1609.344 }
const FIRST: Record<DistUnit, CardioTarget> = { km: { minutes: 20, distance: 2 }, mi: { minutes: 20, distance: 1.25 } }
export const DIST_STEP = 0.05
const BUMP = 0.1 // + this distance at the same time
const MORE_MINUTES = 2 // after two targets met in a row

export const distUnitOf = (unit: Unit): DistUnit => (unit === 'lb' ? 'mi' : 'km')
const snap = (d: number) => Math.round(Math.round(d / DIST_STEP) * DIST_STEP * 100) / 100
export const toDistance = (meters: number, du: DistUnit) => snap(meters / METERS[du])
export const toMeters = (distance: number, du: DistUnit) => Math.round(distance * METERS[du])
export const minutesOf = (log: CardioLog) => Math.max(1, Math.round(log.seconds / 60))
/** 2 -> '2.0 km', 2.05 -> '2.05 km'. */
export const fmtDist = (distance: number) => distance.toFixed(Math.round(distance * 100) % 10 === 0 ? 1 : 2)
export const fmtDistance = (distance: number, du: DistUnit) => `${fmtDist(distance)} ${du}`
export const cardioLine = (log: CardioLog, du: DistUnit) => `${minutesOf(log)} min · ${fmtDistance(toDistance(log.meters, du), du)}`

const isCardio = (s: Session): s is Session & { cardio: CardioLog } => s.kind === 'cardio' && !!s.cardio && s.finished && !s.deleted

/** Finished cardio sessions, oldest first. */
export const cardioSessions = (sessions: readonly Session[]) => sessions.filter(isCardio).sort((a, b) => a.date - b.date)

/** Finish times of cardio sessions, for potions (deriveGame). */
export const cardioTimes = (sessions: readonly Session[]) => cardioSessions(sessions).map((s) => s.date)

/** Reached the target distance within the target time. */
export function metTarget(log: CardioLog, target: CardioTarget, du: DistUnit): boolean {
  return toDistance(log.meters, du) >= target.distance - 1e-9 && minutesOf(log) <= target.minutes
}

const pace = (log: CardioLog) => log.meters / Math.max(1, log.seconds)
const slower = (a: CardioLog, b: CardioLog) => pace(a) < pace(b) * (1 - 1e-9)
const notFaster = (a: CardioLog, b: CardioLog) => pace(a) <= pace(b) * (1 + 1e-9)

function planAfter(history: readonly CardioLog[], du: DistUnit, metLastTwo: boolean, metLast = false): CardioPlan {
  const [a, b, last] = [history.at(-3), history.at(-2), history.at(-1)]
  if (!last) return FIRST[du]
  const minutes = minutesOf(last)
  const distance = toDistance(last.meters, du)
  const d = (x: CardioLog) => fmtDistance(toDistance(x.meters, du), du)

  // Sliding: pace worse two sessions running. Aim to match the session before the dip.
  // Hitting the target never counts as a dip: +2 min targets can round to a hair slower pace.
  if (!metLast && a && b && slower(b, a) && slower(last, b)) {
    return {
      minutes: minutesOf(a), distance: toDistance(a.meters, du),
      note: `Your pace has dipped two sessions running. Match your earlier ${d(a)} in ${minutesOf(a)} min today.`,
    }
  }

  const target: CardioTarget = metLastTwo
    ? { minutes: minutes + MORE_MINUTES, distance: snap((distance / minutes) * (minutes + MORE_MINUTES)) }
    : { minutes, distance: snap(distance + BUMP) }

  // Stuck: three sessions with no pace improvement.
  if (!metLast && a && b && notFaster(b, a) && notFaster(last, b)) {
    const go = target.minutes === minutes ? fmtDistance(target.distance, du) : `${fmtDistance(target.distance, du)} in ${target.minutes} min`
    const same = [a, b].every((x) => minutesOf(x) === minutes && toDistance(x.meters, du) === distance)
    const opener = same ? `You've walked ${d(last)} in ${minutes} min three times.` : 'Your pace has held flat for three sessions.'
    return { ...target, note: `${opener} Go for ${go} today.` }
  }
  return target
}

/** Today's target and coach note from past cardio logs (oldest first). Replays history to know which targets were met. */
export function cardioPlan(history: readonly CardioLog[], du: DistUnit): CardioPlan {
  let plan = planAfter([], du, false)
  const met: boolean[] = []
  for (let i = 0; i < history.length; i++) {
    met.push(metTarget(history[i], plan, du))
    plan = planAfter(history.slice(0, i + 1), du, met.length >= 2 && met[i] && met[i - 1], met[i])
  }
  return plan
}
