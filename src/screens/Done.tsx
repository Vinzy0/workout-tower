import { ArrowCounterClockwise, Camera, Check, ImageSquare } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { autoBackup } from '../backup'
import { reopenSession } from '../data'
import { BattlePlayback } from '../components/BattlePlayback'
import { Confetti } from '../components/Confetti'
import { ExerciseRecap } from '../components/ExerciseRecap'
import { CountUp, FillBar } from '../components/juice'
import { toast } from '../components/toast'
import { dropOutcome, outcomeLine, reopenable } from '../core/drops'
import { workoutProgress } from '../core/progression'
import { performed } from '../core/stats'
import { computeTower, towerDates } from '../core/tower'
import { fmtNum, toDisplay } from '../core/units'
import { useGame } from '../game/useGame'
import { pickPhoto, resize } from '../platform/camera'
import { haptics } from '../platform/haptics'
import { sound } from '../platform/sound'
import { storage } from '../platform/storage'

/** After Finish: celebrate, show the numbers, and offer a photo for the diary. */
export function Done() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const reduce = useReducedMotion()
  const s = useLiveQuery(() => storage.getSession(id), [id])
  const sessions = useLiveQuery(storage.listSessions)
  const exercises = useLiveQuery(storage.listExercises)
  const goals = useLiveQuery(storage.listGoals)
  // null = no drop, undefined = loading. Keyed on `id` so it never shows a stale null: rendering before the drop
  // loads would pop the battle in late and shove the page (and its count-ups) down.
  const drop = useLiveQuery(async () => {
    const dropId = (await storage.getSession(id))?.dropId
    return dropId ? ((await storage.getDrop(dropId)) ?? null) : null
  }, [id])
  const preset = useLiveQuery(async () => (s ? storage.getPreset(s.presetId) : undefined), [s?.presetId])
  const { game, settings } = useGame()
  const unit = settings?.unit ?? 'kg'
  const photo = useLiveQuery(() => storage.getPhoto(id), [id])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    sound.fanfare()
    autoBackup() // Android app: copy to Documents/Tower so data survives an uninstall
    haptics.tap()
  }, [])

  const tower = useMemo(
    () => (sessions && goals ? computeTower(towerDates(sessions), goals, Date.now()) : null),
    [sessions, goals],
  )
  const byId = useMemo(() => new Map(exercises?.map((e) => [e.id, e])), [exercises])
  const progress = useMemo(() => (s && sessions ? workoutProgress(s, sessions) : []), [s, sessions])
  if (!s || !sessions || !exercises || !tower || drop === undefined || (s.dropId && !game)) return null

  const done = performed(s)
  const out = drop && dropOutcome(drop, s)
  const battle = drop && game ? game.battles.find((b) => b.dropId === drop.id) : undefined
  const dropPulls = drop && game ? game.pulls.filter((p) => p.dropId === drop.id) : []
  const hasPR = progress.some((p) => p.kind === 'pr')
  const hasWeightPR = progress.some((p) => p.kind === 'pr' && p.weightGain > 0)
  const confettiCount = hasWeightPR ? 96 : hasPR ? 56 : 30
  const sets = done.reduce((n, e) => n + e.sets.length, 0)
  const volume = done.reduce((v, e) => v + e.sets.reduce((a, x) => a + x.weight * x.reps, 0), 0)
  const minutes = s.startedAt ? Math.max(1, Math.round((s.date - s.startedAt) / 60000)) : null
  const { week, height } = tower
  // Undo an accidental Finish (an hour, or all day for a drop ended early).
  const canReopen = reopenable(sessions, drop ? [drop] : [], Date.now())?.id === s.id

  const shoot = async (from: 'camera' | 'library') => {
    const raw = await pickPhoto(from)
    if (!raw) return
    setBusy(true)
    try {
      const [full, thumb] = await Promise.all([resize(raw, 1280), resize(raw, 240, true)])
      await storage.putPhoto(id, full, thumb)
      autoBackup()
      sound.shutter()
      haptics.success()
    } catch {
      toast('Could not read that photo')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="safe-top safe-bottom flex h-full flex-col px-[18px]">
      <Confetti count={confettiCount} big={hasWeightPR} />
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto pt-4 text-center">
        <motion.div
          initial={reduce ? false : { scale: 0, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.1 }}
          className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-healthy text-on-pastel"
          style={{ boxShadow: '0 6px 0 #8fbf88' }}
        >
          <Check size={44} weight="bold" />
        </motion.div>
        <h1 className="mt-5 text-[34px] leading-tight">Workout done</h1>
        <p className="font-bold text-muted">
          {s.dropId ? 'Drop' : (preset?.name ?? 'Workout')} · {new Date(s.date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
        </p>

        {out?.cleared && <span className="chip mt-3 bg-healthy px-2.5 py-1 text-sm">{outcomeLine(out)}</span>}
        {out?.cleared && drop?.clearedAt != null && !drop.deleted && (
          <p className="mt-1 text-sm font-bold text-muted">Loot earned · {drop.rarity}</p>
        )}
        {out?.cleared && dropPulls.length > 0 && (
          <p className="mt-0.5 text-xs font-bold text-muted">
            {dropPulls
              .map((p) => `${p.card.name} (${p.isNew ? 'New!' : p.bonusLevel ? '+1 level' : '+1 star'})`)
              .join(' · ')}
          </p>
        )}
        {out && !out.cleared && <p className="mt-3 text-sm font-bold text-muted">{outcomeLine(out)}</p>}
        {canReopen && (
          <button
            onClick={async () => {
              haptics.tap()
              await reopenSession(s.id)
              nav(`/workout/${s.id}`, { replace: true })
            }}
            className="btn-soft pill mt-3"
          >
            <ArrowCounterClockwise size={15} weight="bold" aria-hidden /> Not done? Reopen it
          </button>
        )}

        {out?.cleared && battle && (
          <div className="mt-4 w-full">
            <BattlePlayback battle={battle} secondaryTrainingAction />
          </div>
        )}
        {out?.cleared && !battle && dropPulls.length > 1 && (
          <p className="row mt-4 w-full px-3.5 py-2.5 text-xs font-bold text-muted">
            Victory lap · bonus pull claimed
          </p>
        )}

        <div className="stagger mt-5 grid w-full grid-cols-3 gap-2">
          {(
            [
              [sets, sets === 1 ? 'set' : 'sets'],
              [Math.round(toDisplay(volume, unit)), `${unit} moved`],
              [minutes ?? done.length, minutes ? 'minutes' : 'exercises'],
            ] as const
          ).map(([v, l], i) => (
            <div key={l} className="row py-3">
              <div className="tabular font-display text-2xl font-black">
                <CountUp value={v} format={fmtNum} delay={0.25 + i * 0.06} />
              </div>
              <div className="text-xs font-bold text-muted">{l}</div>
            </div>
          ))}
        </div>

        <div className="row mt-2 w-full p-3 text-left">
          <div className="mb-2 flex justify-between text-sm font-extrabold">
            <span>{week.done ? `Block stacked · week ${height} streak` : `${week.goal - week.count} more this week`}</span>
            <span className="tabular text-muted">
              {week.count}/{week.goal}
            </span>
          </div>
          <FillBar pct={Math.min(100, (week.count / week.goal) * 100)} from={((week.count - 1) / week.goal) * 100} delay={0.45} />
        </div>

        {done.length > 0 && (
          <div className="stagger mt-3 w-full space-y-1.5 text-left">
            {done.map((e, i) => (
              <ExerciseRecap
                key={e.exerciseId}
                delay={0.15 + Math.min(i, 4) * 0.06}
                entry={e}
                session={s}
                sessions={sessions}
                ex={byId.get(e.exerciseId)}
                unit={unit}
                progress={progress.find((p) => p.exerciseId === e.exerciseId)}
              />
            ))}
          </div>
        )}

        <div className="mt-4 w-full">
          {photo ? (
            <motion.div initial={reduce ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative">
              <img src={photo} alt="Today's workout" className="max-h-[34vh] w-full rounded-3xl object-cover" />
              <button onClick={() => shoot('camera')} className="chip absolute right-3 bottom-3 bg-text px-3 py-1.5 text-sm text-bg">
                Retake
              </button>
            </motion.div>
          ) : (
            <div className="flex justify-center gap-2">
              <button disabled={busy} onClick={() => shoot('camera')} className="btn-soft pill">
                <Camera size={15} weight="bold" aria-hidden /> {busy ? 'Saving…' : 'Add a photo'}
              </button>
              <button disabled={busy} onClick={() => shoot('library')} className="btn-soft pill">
                <ImageSquare size={15} weight="bold" aria-hidden /> From gallery
              </button>
            </div>
          )}
        </div>
      </div>
      <button onClick={() => nav('/', { replace: true })} className="btn-primary chunky mt-3 h-14 w-full shrink-0 text-base">
        Continue
      </button>
    </div>
  )
}
