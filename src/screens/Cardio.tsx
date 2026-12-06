import { Check, Flask } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion, useReducedMotion } from 'motion/react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { autoBackup } from '../backup'
import { FillBar } from '../components/juice'
import { TopBar } from '../components/ui'
import { ValueCard } from '../components/ValueCard'
import {
  cardioLine, cardioPlan, cardioSessions, DIST_STEP, distUnitOf, fmtDist, fmtDistance, metTarget, toMeters,
  type CardioLog, type CardioPlan,
} from '../core/cardio'
import { computeTower } from '../core/tower'
import { daysAgo, saveCardio } from '../data'
import { nextPotion, POTION_TEXT, type Potion } from '../game/team'
import { useGame } from '../game/useGame'
import { haptics } from '../platform/haptics'
import { storage } from '../platform/storage'

const MINUTES = Array.from({ length: 180 }, (_, i) => i + 1)
const DISTANCES = Array.from({ length: 30 / DIST_STEP + 1 }, (_, i) => Math.round(i * DIST_STEP * 100) / 100)

/** 'brewing' = a potion from earlier cardio is already waiting; null = no battle coming (victory lap). */
type Finished = { log: CardioLog; plan: CardioPlan; potion: Potion | 'brewing' | null; at: number }

/** Log a treadmill session: two wheels, one button. Counts for the tower and brews a potion, never stands in for a drop. */
export function Cardio() {
  const nav = useNavigate()
  const reduce = useReducedMotion()
  const sessions = useLiveQuery(storage.listSessions)
  const goals = useLiveQuery(storage.listGoals)
  const { game, settings, drops, cardioAt } = useGame()
  const du = distUnitOf(settings?.unit ?? 'kg')
  const logs = useMemo(() => (sessions ? cardioSessions(sessions) : undefined), [sessions])
  const plan = useMemo(() => (logs ? cardioPlan(logs.map((s) => s.cardio), du) : undefined), [logs, du])
  const [picked, setPicked] = useState<{ minutes?: number; distance?: number }>({})
  const [done, setDone] = useState<Finished | null>(null)
  const saving = useRef(false)

  if (!sessions || !goals || !logs || !plan || !game) return null
  const minutes = picked.minutes ?? plan.minutes
  const distance = picked.distance ?? plan.distance
  const last = logs.at(-1)

  const finish = async () => {
    if (saving.current) return
    saving.current = true
    try {
      // Potions don't stack: one already brewed since the last cleared drop means this one adds nothing (team.ts).
      const lastClear = Math.max(-Infinity, ...(drops ?? []).flatMap((d) => (!d.deleted && !d.partial && d.clearedAt != null ? [d.clearedAt] : [])))
      const brewing = (cardioAt ?? []).some((t) => t > lastClear)
      const log = { seconds: minutes * 60, meters: toMeters(distance, du) }
      const { date } = await saveCardio(log)
      autoBackup()
      haptics.success()
      setDone({ log, plan, potion: game.victoryLap ? null : brewing ? 'brewing' : nextPotion(game.battles), at: date })
    } finally {
      saving.current = false
    }
  }

  if (done) {
    const { week } = computeTower(sessions.filter((s) => s.finished).map((s) => s.date), goals, done.at)
    const rise = (i: number) => (reduce ? {} : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.2, delay: 0.06 * i } })
    return (
      <div className="safe-top safe-bottom flex h-full flex-col px-[18px]">
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto pt-10 text-center">
          <motion.div
            initial={reduce ? false : { scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.05 }}
            className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-healthy text-on-pastel"
            style={{ boxShadow: '0 6px 0 #8fbf88' }}
          >
            <Check size={44} weight="bold" />
          </motion.div>
          <h1 className="mt-5 text-[34px] leading-tight">Cardio done</h1>
          <p className="tabular font-bold text-muted">Treadmill · {cardioLine(done.log, du)}</p>
          {metTarget(done.log, done.plan, du) && (
            <motion.span
              initial={reduce ? false : { scale: 0, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 520, damping: 16, delay: 0.3 }}
              className="chip mt-3 bg-healthy px-2.5 py-1 text-sm"
            >
              Beat your target
            </motion.span>
          )}

          <motion.div {...rise(2)} className="row mt-6 w-full p-3 text-left">
            <div className="mb-2 flex justify-between text-sm font-extrabold">
              <span>+1 this week</span>
              <span className="tabular text-muted">{week.count}/{week.goal}</span>
            </div>
            <FillBar pct={Math.min(100, (week.count / week.goal) * 100)} from={((week.count - 1) / week.goal) * 100} delay={0.35} />
          </motion.div>

          {done.potion && (
            <motion.div {...rise(3)} className="row mt-2 flex w-full items-center gap-3 p-3 text-left">
              <BrewingFlask />
              {done.potion === 'brewing' ? (
                <div className="min-w-0">
                  <div className="font-extrabold">Potion already brewing</div>
                  <div className="text-xs font-bold text-muted">One potion per battle. It's waiting for your next drop.</div>
                </div>
              ) : (
                <div className="min-w-0">
                  <div className="font-extrabold">Potion brewed: {POTION_TEXT[done.potion.kind].name}</div>
                  <div className="text-xs font-bold text-muted">{POTION_TEXT[done.potion.kind].effect} in your next campaign battle</div>
                </div>
              )}
            </motion.div>
          )}
        </div>
        <button onClick={() => nav('/', { replace: true })} className="btn-primary chunky mt-3 h-14 w-full shrink-0 text-base">
          Back to Home
        </button>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-[18px]">
        <h1 className="text-[30px] leading-tight">Treadmill</h1>
        <p className="tabular mt-1 text-sm font-bold text-muted">
          Last time: {last ? `${cardioLine(last.cardio, du)} · ${daysAgo(last.date)}` : 'first time'}
        </p>
        <p className="tabular text-sm font-extrabold">Target: {plan.minutes} min · {fmtDistance(plan.distance, du)}</p>
        {plan.note && (
          <p className="mt-3 rounded-[14px] bg-attention px-3 py-2 text-[13px] leading-snug font-bold text-on-pastel">{plan.note}</p>
        )}
        <div className="mt-6 grid grid-cols-2 gap-2">
          <ValueCard values={MINUTES} value={minutes} onChange={(m) => setPicked((p) => ({ ...p, minutes: m }))} format={String} caption="minutes" title="Treadmill" />
          <ValueCard values={DISTANCES} value={distance} onChange={(d) => setPicked((p) => ({ ...p, distance: d }))} format={fmtDist} caption={du} title="Treadmill" />
        </div>
        <p className="mt-3 text-center text-xs font-bold text-muted">Hold a number and drag to change it.</p>
      </div>
      <div className="safe-bottom shrink-0 px-[18px] pt-3">
        <button onClick={finish} disabled={distance <= 0} className="btn-primary chunky h-14 w-full text-base disabled:opacity-50">
          Finish
        </button>
      </div>
    </div>
  )
}


/** The potion card's flask: a short wobble with pixel bubbles rising out of it (~1.5 s), then it sits still. */
function BrewingFlask() {
  const reduce = useReducedMotion()
  return (
    <span className="relative shrink-0">
      <motion.span
        className="block text-muted"
        style={{ originY: 1 }}
        initial={reduce ? false : { rotate: 0 }}
        animate={{ rotate: [0, -10, 9, -6, 4, 0] }}
        transition={{ delay: 0.4, duration: 1.2, ease: 'easeInOut' }}
      >
        <Flask size={24} />
      </motion.span>
      {!reduce &&
        [-4, 3, -1, 5, -3].map((dx, i) => (
          <motion.span
            key={i}
            aria-hidden
            className="pointer-events-none absolute top-1 left-1/2 -ml-[2px] size-[5px] rounded-[1px] bg-healthy"
            initial={{ opacity: 0, x: 0, y: 0 }}
            animate={{ opacity: [0, 1, 0], x: dx, y: -22 - (i % 2) * 6, scale: [0.6, 1, 0.7] }}
            transition={{ delay: 0.45 + i * 0.2, duration: 0.75, ease: 'easeOut' }}
          />
        ))}
    </span>
  )
}
