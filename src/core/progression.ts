import { libraryExercise } from './library'
import { performed } from './stats'
import type { Session, SetEntry } from './types'

export type RepRange = { repMin: number; repMax: number }
export type WorkoutSets = { date: number; sets: SetEntry[] }

export function rangeFor(exerciseId: string): RepRange | undefined {
  const lib = libraryExercise(exerciseId)
  if (lib && lib.repMin < lib.repMax) return { repMin: lib.repMin, repMax: lib.repMax }
}

const inRange = ({ reps }: SetEntry, { repMin, repMax }: RepRange) => reps >= repMin && reps <= repMax
const compareSets = (a: SetEntry, b: SetEntry) => a.weight - b.weight || a.reps - b.reps

/** The two most recent performed workouts for this exercise (newest first). */
export function recentSets(sessions: Session[], exerciseId: string, before?: Pick<Session, 'id' | 'date'>): WorkoutSets[] {
  const finished = sessions
    .filter((s) => s.finished && !s.deleted && (!before || (s.id !== before.id && s.date <= before.date)))
    .sort((a, b) => b.date - a.date)
  const recent: WorkoutSets[] = []
  for (const s of finished) {
    const entry = performed(s).find((e) => e.exerciseId === exerciseId)
    if (entry) {
      recent.push({ date: s.date, sets: entry.sets })
      if (recent.length === 2) break
    }
  }
  return recent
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
    const [last] = recentSets(sessions, exerciseId, session)
    const previous = last && lastBest(last.sets, range)
    const best = lastBest(sets, range)
    if (!previous || !best) return []
    if (isPR([best], previous, range)) return [{ exerciseId, kind: 'pr', weightGain: best.weight - previous.weight }]
    return [{ exerciseId, kind: compareSets(best, previous) === 0 ? 'matched' : 'lower' }]
  })
}
