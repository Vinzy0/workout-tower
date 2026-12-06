import { coachAfter, coachNote } from '../core/progression'
import type { Exercise, Session, Unit } from '../core/types'
import { fmtWeight, snapWeight, toKg } from '../core/units'

/** The coach's call-out for one exercise: butter when it needs you, sage when today broke a stall. `after` = the finished session (Done screen). */
export function CoachNote({ id, ex, sessions, unit, after }: {
  id: string
  ex?: Pick<Exercise, 'bodyweight' | 'stepSize'>
  sessions: Session[]
  unit: Unit
  after?: Session
}) {
  if (!ex) return null
  const fmt = (kg: number) => {
    const load = fmtWeight(snapWeight(kg, ex.stepSize, unit), ex.bodyweight)
    return load === 'BW' ? load : `${load} ${unit}`
  }
  const step = toKg(ex.stepSize, unit)
  const note = after ? coachAfter(after, sessions, id, step, fmt) : coachNote(sessions, id, step, fmt)
  if (!note) return null
  return (
    <p className={`rounded-[14px] px-3 py-2 text-left text-[13px] leading-snug font-bold text-on-pastel ${note.kind === 'broken' ? 'bg-healthy' : 'bg-attention'}`}>
      {note.text}
    </p>
  )
}
