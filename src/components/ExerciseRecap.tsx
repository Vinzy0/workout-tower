import { motion, useInView, useReducedMotion } from 'motion/react'
import { useRef } from 'react'
import { libraryExercise } from '../core/library'
import { isCloseCall, lastBest, rangeFor, recentSets, type ExerciseProgress } from '../core/progression'
import type { Entry, Exercise, Session, SetEntry, Unit } from '../core/types'
import { fmtNum, fmtWeight, repUnitOf, toDisplay, toKg } from '../core/units'
import { CoachNote } from './CoachNote'
import { Burst } from './juice'

/** One Done-screen row: last time vs today, a verdict, and the coach's note for next time. */
export function ExerciseRecap({ entry, session, sessions, ex, unit, progress, delay = 0 }: {
  entry: Entry
  session: Session
  sessions: Session[]
  ex?: Exercise
  unit: Unit
  progress?: ExerciseProgress
  /** When this row's verdict pops (seconds), so the rows celebrate in order. */
  delay?: number
}) {
  const row = useRef<HTMLDivElement>(null)
  const seen = useInView(row, { once: true, amount: 0.6 })
  const reduce = useReducedMotion()
  const play = !reduce && seen // verdicts celebrate once the row is on screen; reduced motion: shown as-is
  const id = entry.exerciseId
  const exercise = ex ?? libraryExercise(id)
  const bodyweight = !!exercise?.bodyweight
  const [last] = recentSets(sessions, id, session.id)
  const load = (kg: number) => {
    const l = fmtWeight(toDisplay(kg, unit), bodyweight)
    return l === 'BW' ? l : `${l} ${unit}`
  }
  // "15 kg × 10, 9, 17.5 kg × 6": the weight is only repeated when it changes.
  const compact = (sets: SetEntry[]) =>
    sets.map((x, i) => (i > 0 && sets[i - 1].weight === x.weight ? String(x.reps) : `${load(x.weight)} × ${x.reps}`)).join(', ') +
    (repUnitOf(id) === 'seconds' ? ' s' : '')

  let verdict = null
  if (progress?.kind === 'pr') {
    const gain = fmtNum(toDisplay(progress.weightGain, unit))
    // A PR pops bigger, wobbles, and throws a little pixel burst.
    verdict = (
      <motion.span
        initial={reduce ? false : { scale: 0, rotate: -12 }}
        animate={play ? { scale: [null, 1.3, 0.9, 1.06, 1], rotate: [null, 8, -5, 2, 0] } : undefined}
        transition={{ delay, duration: 0.6, ease: 'easeOut' }}
        className="chip tabular relative shrink-0 bg-healthy"
      >
        {progress.weightGain > 0 && gain !== '0' ? `PR +${gain} ${unit}` : 'PR'}
        {play && <Burst delay={delay + 0.15} />}
      </motion.span>
    )
  } else if (progress) {
    const range = rangeFor(id)
    const best = range && lastBest(entry.sets, range)
    const previous = range && last && lastBest(last.sets, range)
    const close = progress.kind === 'lower' && best && previous && exercise && isCloseCall(best, previous, toKg(exercise.stepSize, unit))
    verdict = (
      <motion.span
        initial={reduce ? false : { scale: 0.6, opacity: 0 }}
        animate={play ? { scale: 1, opacity: 1 } : undefined}
        transition={{ type: 'spring', stiffness: 520, damping: 16, delay }}
        className="shrink-0 text-xs font-bold text-muted"
      >
        {progress.kind === 'matched' ? 'Held the line' : close ? 'Close one, still counts' : 'Bad day, still showed up'}
      </motion.span>
    )
  }

  return (
    <div ref={row} className="row space-y-1.5 px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-sm font-extrabold">{exercise?.name ?? 'Exercise'}</span>
        {verdict}
      </div>
      <p className="tabular text-xs font-semibold wrap-break-word text-muted">
        {last ? `Last ${compact(last.sets)}` : 'First time'} → <span className="font-extrabold text-text">Today {compact(entry.sets)}</span>
      </p>
      <CoachNote id={id} ex={exercise} sessions={sessions} unit={unit} after={session} delay={delay + 0.2} />
    </div>
  )
}
