import { ArrowSquareOut } from '@phosphor-icons/react'
import { groupColor, groupOf, libraryExercise } from '../core/library'
import { recentSets, targetFor } from '../core/progression'
import type { Exercise, Session, SetEntry, Unit } from '../core/types'
import { fmtWeight, repUnitOf, snapWeight, toDisplay, toKg } from '../core/units'
import { daysAgo } from '../data'
import { CoachNote } from './CoachNote'
import { ExTile } from './ExerciseIcon'

export function ExerciseCard({ id, ex, sessions, unit, sets }: {
  id: string
  ex?: Pick<Exercise, 'name' | 'bodyweight' | 'equipment' | 'stepSize'>
  sessions: Session[]
  unit: Unit
  sets?: number
}) {
  const lib = libraryExercise(id)
  const exercise = ex ?? lib
  const recent = recentSets(sessions, id)
  const [last] = recent
  const target = exercise && targetFor(id, recent, toKg(exercise.stepSize, unit))
  const choices = target?.choices
  const countUnit = repUnitOf(id)
  const formatSet = (displayWeight: number, reps: number) => {
    const load = fmtWeight(displayWeight, !!exercise?.bodyweight)
    const suffix = countUnit === 'seconds' ? ' s' : ''
    return `${load === 'BW' ? load : `${load} ${unit}`} × ${reps}${suffix}`
  }
  const setText = ({ weight, reps }: SetEntry) => formatSet(toDisplay(weight, unit), reps)
  const targetText = ({ weight, reps }: SetEntry) =>
    formatSet(exercise ? snapWeight(weight, exercise.stepSize, unit) : toDisplay(weight, unit), reps)

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        {sets !== undefined && <ExTile id={id} ex={exercise} size={52} />}
        <div className="min-w-0">
          <span className="chip" style={{ background: groupColor(id) }}>{groupOf(id)}</span>
          <h2 className={`mt-0.5 leading-tight wrap-break-word ${sets !== undefined ? 'text-lg' : 'text-[22px]'}`}>{exercise?.name ?? 'Exercise'}</h2>
          {sets !== undefined && target && (
            <p className="tabular text-[13px] font-bold text-muted">
              {sets} {sets === 1 ? 'set' : 'sets'} × {target.range.repMin} to {target.range.repMax} {countUnit}
            </p>
          )}
        </div>
      </div>
      <div className="tabular space-y-0.5 text-[13px] font-semibold wrap-break-word text-muted">
        {last ? (
          <p>Last time {daysAgo(last.date)}: {last.sets.map(setText).join(', ')}</p>
        ) : target ? (
          <p>First time. {countUnit === 'seconds' ? 'Pick a weight you can hold for' : 'Pick a weight you can do for'} {target.range.repMin} to {target.range.repMax} {countUnit}.</p>
        ) : <p>First time. Starting from your defaults.</p>}
        {choices && (
          <p className="font-extrabold text-text">Target: {targetText(choices[0])} <span className="font-semibold text-muted">or</span> {targetText(choices[1])}</p>
        )}
      </div>
      <CoachNote id={id} ex={exercise} sessions={sessions} unit={unit} />
      {(lib?.easier || lib?.video) && (
        <div className="flex flex-wrap items-center gap-x-3 text-xs font-semibold">
          {lib.easier && <p className="text-muted">Easier: {lib.easier}</p>}
          {lib.video && (
            <a
              href={lib.video}
              target="_blank"
              rel="noopener"
              aria-label={`How to do ${lib.name} (opens in a new tab)`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-h-8 items-center gap-1 rounded-sm text-text underline underline-offset-[3px] hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:transition-transform motion-safe:duration-100 motion-safe:active:scale-95"
            >
              How to <ArrowSquareOut size={18} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
    </div>
  )
}
