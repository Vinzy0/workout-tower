import { motion, useReducedMotion } from 'motion/react'
import { coachAfter, coachNote } from '../core/progression'
import type { Exercise, Session, Unit } from '../core/types'
import { fmtWeight, snapWeight, toKg } from '../core/units'

/** The coach's call-out for one exercise: butter when it needs you, sage when today broke a stall. `after` = the finished session (Done screen). */
export function CoachNote({ id, ex, sessions, unit, after, delay = 0 }: {
  id: string
  ex?: Pick<Exercise, 'bodyweight' | 'stepSize'>
  sessions: Session[]
  unit: Unit
  after?: Session
  delay?: number
}) {
  const reduce = useReducedMotion()
  if (!ex) return null
  const fmt = (kg: number) => {
    const load = fmtWeight(snapWeight(kg, ex.stepSize, unit), ex.bodyweight)
    return load === 'BW' ? load : `${load} ${unit}`
  }
  const step = toKg(ex.stepSize, unit)
  const note = after ? coachAfter(after, sessions, id, step, fmt) : coachNote(sessions, id, step, fmt)
  if (!note) return null
  // A broken stall slides in with a happy wiggle; everything else just fades up, calm.
  const broken = note.kind === 'broken'
  return (
    <motion.p
      {...(!reduce &&
        (broken
          ? { initial: { opacity: 0, x: -16 }, whileInView: { opacity: 1, x: 0, rotate: [0, 0, -2, 1.5, -1, 0] }, transition: { delay, duration: 0.6, ease: 'easeOut' } }
          : { initial: { opacity: 0, y: 6 }, whileInView: { opacity: 1, y: 0 }, transition: { delay, duration: 0.2, ease: [0.2, 0.8, 0.2, 1] } }))}
      viewport={{ once: true }}
      className={`rounded-[14px] px-3 py-2 text-left text-[13px] leading-snug font-bold text-on-pastel ${broken ? 'bg-healthy' : 'bg-attention'}`}
    >
      {note.text}
    </motion.p>
  )
}
