import { groupColor, groupOf, libraryExercise } from '../core/library'
import { recentSets, targetFor } from '../core/progression'
import type { Exercise, Session, SetEntry, Unit } from '../core/types'
import { fmtWeight, repUnitOf, toDisplay, toKg } from '../core/units'
import { daysAgo } from '../data'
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
  const setText = ({ weight, reps }: SetEntry) => {
    const load = fmtWeight(toDisplay(weight, unit), !!exercise?.bodyweight)
    const suffix = countUnit === 'seconds' ? ' s' : ''
    return `${load === 'BW' ? load : `${load} ${unit}`} × ${reps}${suffix}`
  }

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
          <p className="font-extrabold text-text">Target: {setText(choices[0])} <span className="font-semibold text-muted">or</span> {setText(choices[1])}</p>
        )}
        {sets !== undefined && lib?.easier && <p className="text-xs">Easier: {lib.easier}</p>}
      </div>
    </div>
  )
}
