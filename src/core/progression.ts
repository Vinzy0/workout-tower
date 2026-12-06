import { libraryExercise } from './library'
import { performed } from './stats'
import type { Session, SetEntry, Unit } from './types'
import { fmtNum, repUnitOf, snapWeight, toKg } from './units'

export type RepRange = { repMin: number; repMax: number }
export type WorkoutSets = { date: number; sets: SetEntry[] }

export function rangeFor(exerciseId: string): RepRange | undefined {
  const lib = libraryExercise(exerciseId)
  if (lib && lib.repMin < lib.repMax) return { repMin: lib.repMin, repMax: lib.repMax }
}

const inRange = ({ reps }: SetEntry, { repMin, repMax }: RepRange) => reps >= repMin && reps <= repMax
const compareSets = (a: SetEntry, b: SetEntry) => a.weight - b.weight || a.reps - b.reps

/** Every performed workout for this exercise (newest first). */
function exerciseHistory(sessions: Session[], exerciseId: string, excludeId?: string): WorkoutSets[] {
  return sessions
    .filter((s) => s.finished && !s.deleted && s.id !== excludeId)
    .sort((a, b) => b.date - a.date)
    .flatMap((s) => {
      const entry = performed(s).find((e) => e.exerciseId === exerciseId)
      return entry ? [{ date: s.date, sets: entry.sets }] : []
    })
}

/** The two most recent performed workouts for this exercise (newest first). */
export function recentSets(sessions: Session[], exerciseId: string, excludeId?: string): WorkoutSets[] {
  return exerciseHistory(sessions, exerciseId, excludeId).slice(0, 2)
}

/** Heaviest in-range set, falling back to the heaviest set. Break ties with more reps. */
export function lastBest(sets: SetEntry[], range: RepRange): SetEntry | undefined {
  let best: SetEntry | undefined
  let bestInRange: SetEntry | undefined
  for (const set of sets) {
    if (!best || compareSets(set, best) > 0) best = set
    if (inRange(set, range) && (!bestInRange || compareSets(set, bestInRange) > 0)) bestInRange = set
  }
  return bestInRange ?? best
}

export function targetFor(exerciseId: string, recent: WorkoutSets[], stepSize: number):
  | { range: RepRange; choices?: [SetEntry, SetEntry] }
  | undefined {
  const range = rangeFor(exerciseId)
  if (!range) return undefined
  const best = recent[0] && lastBest(recent[0].sets, range)
  if (!best) return { range }
  const { repMin, repMax } = range
  const weightUp =
    recent.length >= 2 &&
    recent.slice(0, 2).every(({ sets }) => sets.some((s) => s.weight === best.weight && s.reps >= repMax))
  const heavier = { weight: best.weight + stepSize, reps: repMin }
  if (weightUp) return { range, choices: [heavier, { weight: best.weight, reps: repMax }] }
  return { range, choices: [{ weight: best.weight, reps: Math.min(repMax, best.reps + 1) }, heavier] }
}

/** The primary target snapped to what the weight wheel can show, so a new set can start there. Undefined the first time. */
export function targetSet(sessions: Session[], exerciseId: string, stepSize: number, unit: Unit): SetEntry | undefined {
  const primary = targetFor(exerciseId, recentSets(sessions, exerciseId), toKg(stepSize, unit))?.choices?.[0]
  if (primary) return { weight: toKg(snapWeight(primary.weight, stepSize, unit), unit), reps: primary.reps }
}

export function isPR(sets: SetEntry[], previous: SetEntry | undefined, range: RepRange | undefined): boolean {
  return !!previous && !!range && sets.some((s) => inRange(s, range) && compareSets(s, previous) > 0)
}

export type ExerciseProgress = { exerciseId: string } & (
  | { kind: 'pr'; weightGain: number }
  | { kind: 'matched' | 'lower' }
)

/** The Finish results for performed exercises with a library range and a previous effort. */
export function workoutProgress(session: Session, sessions: Session[]): ExerciseProgress[] {
  return performed(session).flatMap<ExerciseProgress>(({ exerciseId, sets }) => {
    const range = rangeFor(exerciseId)
    if (!range) return []
    const [last] = recentSets(sessions, exerciseId, session.id)
    const previous = last && lastBest(last.sets, range)
    const best = lastBest(sets, range)
    if (!previous || !best) return []
    if (isPR([best], previous, range)) return [{ exerciseId, kind: 'pr', weightGain: best.weight - previous.weight }]
    return [{ exerciseId, kind: compareSets(best, previous) === 0 ? 'matched' : 'lower' }]
  })
}

/** A small dip worth kind words: same weight within 1 rep of last best, or at most one step lighter (or heavier). */
export function isCloseCall(best: SetEntry, previous: SetEntry, stepSize: number): boolean {
  if (best.weight === previous.weight) return previous.reps - best.reps <= 1
  return previous.weight - best.weight <= stepSize + 1e-6
}

export type CoachNote = { kind: 'sliding' | 'reset' | 'stuck'; text: string; best?: string }
type WeightText = (kg: number) => string
const kgText: WeightText = (kg) => `${fmtNum(kg)} kg`

/**
 * A call-out when an exercise has stalled (stepSize in kg, `when` = "today" before a workout, "next time" after).
 * sliding: best weight went down in each of the last 2 sessions. stuck: the last 3+ sessions didn't beat the best
 * (a heavier in-range set than the session before also counts as moving). reset: stuck for 5+. Priority in that order.
 */
export function coachNote(sessions: Session[], exerciseId: string, stepSize: number, fmt = kgText, when = 'today'): CoachNote | undefined {
  const range = rangeFor(exerciseId)
  if (!range) return undefined
  const tries = exerciseHistory(sessions, exerciseId).slice(0, 12).reverse() // oldest first
  const bests = tries.flatMap(({ sets }) => lastBest(sets, range) ?? [])
  if (bests.length !== tries.length || bests.length < 2) return undefined
  const { repMin, repMax } = range
  const countWord = repUnitOf(exerciseId)
  const seconds = countWord === 'seconds'
  const setText = (x: SetEntry) => `${fmt(x.weight)} × ${x.reps}`

  const [a, b, c] = bests.slice(-3)
  if (c && c.weight < b.weight && b.weight < a.weight) {
    return { kind: 'sliding', text: `You've dropped from ${fmt(a.weight)} to ${fmt(c.weight)}. Take back ${fmt(b.weight)} ${when}, even for ${repMin} ${countWord}.` }
  }

  let top = bests[0]
  let stall = 0
  for (let i = 1; i < bests.length; i++) {
    const climbed = inRange(bests[i], range) && bests[i].weight > bests[i - 1].weight
    if (climbed || isPR(tries[i].sets, top, range)) {
      top = bests[i]
      stall = 0
    } else stall++
  }
  const intro = `You haven't beaten ${setText(top)} in ${stall} sessions.`

  if (stall >= 5) {
    const lighter = Math.round(Math.min(Math.floor((top.weight * 0.9) / stepSize + 1e-6) * stepSize, top.weight - stepSize) * 1000) / 1000
    if (lighter >= 0) {
      return { kind: 'reset', text: `${intro} Drop to ${fmt(lighter)} and climb back. You'll pass ${fmt(top.weight)} within a few weeks.`, best: setText(top) }
    }
    const easier = libraryExercise(exerciseId)?.easier
    if (easier) return { kind: 'reset', text: `${intro} Make it easier for a few sessions: ${easier}. Then climb back.`, best: setText(top) }
  }

  if (stall >= 3) {
    const latest = bests[bests.length - 1]
    const push = latest.weight < top.weight
      ? `Take back ${fmt(latest.weight + stepSize)} ${when}, even for ${repMin} ${countWord}.`
      : top.reps < repMax
      ? `Push for ${top.reps + 1}${seconds ? ' seconds' : ''} on your first set ${when}.`
      : `Go for ${setText({ weight: top.weight + stepSize, reps: repMin })} ${when}.`
    return { kind: 'stuck', text: `${intro} ${push}`, best: setText(top) }
  }
}

/** The Done screen's note: the call-out with today included, or a warm word when today ended a stall or a slide. */
export function coachAfter(session: Session, sessions: Session[], exerciseId: string, stepSize: number, fmt = kgText):
  | { kind: CoachNote['kind'] | 'broken'; text: string }
  | undefined {
  const others = sessions.filter((x) => x.id !== session.id)
  const after = coachNote([...others, { ...session, finished: true }], exerciseId, stepSize, fmt, 'next time')
  // A PR over last session reads oddly next to "you haven't beaten X", so cheer the step and name the target.
  const upOnLast = workoutProgress(session, sessions).some((p) => p.exerciseId === exerciseId && p.kind === 'pr')
  if (after?.best && upOnLast) return { kind: 'broken', text: `Up on last time, nice. Keep climbing toward your best, ${after.best}.` }
  if (after) return { kind: after.kind, text: after.text }
  const before = coachNote(others, exerciseId, stepSize, fmt)
  if (before?.kind === 'sliding') return { kind: 'broken', text: 'Slide stopped. Nice work, keep building from here.' }
  if (before) return { kind: 'broken', text: 'Stall broken! You beat your best today. Keep climbing.' }
}
