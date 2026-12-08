import { ask } from '../components/ask'
import { ArrowCounterClockwise, Barbell, CaretDown, Check, Crosshair, Cube, Flag, Package, PencilSimple, Plus, ShieldCheck, SneakerMove, type Icon } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react"
import { Navigate, useNavigate } from 'react-router'
import { Avatar } from '../components/Avatar'
import { ExTile } from '../components/ExerciseIcon'
import { FocusSheet } from '../components/FocusSheet'
import { Sheet } from '../components/Sheet'
import { toast } from '../components/toast'
import { countdown, dayStart, deriveBag, dropHeadline, dropStatus, focusOptions, isoDate, reopenable, scheduleFor, type DropStatus } from '../core/drops'
import { goalOf, modeOf, MUSCLE_LABEL } from '../core/muscles'
import { monthKey } from '../core/progressPhotos'
import {
  addWeeks,
  chillStreak,
  computeTower,
  towerDates,
  goalAt,
  materialForHeight,
  materialForWeek,
  MILESTONES,
  nextMilestone,
  nextMonday,
  weekStart,
  type Block,
  type TowerState,
} from '../core/tower'
import type { DropKind, Muscle, Session } from '../core/types'
import { cancelDrop, createPreset, daysAgo, discardUnfinished, openDrop, reopenSession, startSession } from '../data'
import { haptics } from '../platform/haptics'
import { notifications } from '../platform/notifications'
import { storage } from '../platform/storage'
import { getDriveState } from '../sync'
import { useMonthlyPhotoDue } from './ProgressPhotos'

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export function Home() {
  const nav = useNavigate()
  const sessions = useLiveQuery(storage.listSessions)
  const goals = useLiveQuery(storage.listGoals)
  const presets = useLiveQuery(storage.listPresets)
  const exercises = useLiveQuery(storage.listExercises)
  const drops = useLiveQuery(storage.listDrops)
  const drive = useLiveQuery(getDriveState)
  const [startOpen, setStartOpen] = useState(false)
  const [focusOpen, setFocusOpen] = useState(false)
  const opening = useRef(false) // a double tap must not open two drops
  const settings = useLiveQuery(storage.getSettings)
  // An installed PWA resumes from memory, so refresh "now" when it comes back (week rollover).
  const [now, setNow] = useState(Date.now)
  useEffect(() => void notifications.askOnce(), [])
  useEffect(() => {
    const wake = () => document.visibilityState === 'visible' && setNow(Date.now())
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [])

  const finished = useMemo(() => sessions?.filter((s) => s.finished) ?? [], [sessions])
  const draft = sessions?.find((s) => !s.finished)
  const tower = useMemo(
    () => (sessions && goals ? computeTower(towerDates(finished), goals, now) : null),
    [sessions, goals, finished, now],
  )
  const fx = useTowerFx(tower)
  const photoDue = useMonthlyPhotoDue(monthKey(now))
  const reduce = useReducedMotion()

  if (!tower || !goals || !presets || !exercises) return null
  if (goals.length === 0) return <Navigate to="/welcome" replace />
  const seed = settings?.dropSeed
  if (!drops || !seed) return null // the seed is created on launch (storage.ensureDropSeed)
  const exById = new Map(exercises.map((e) => [e.id, e]))
  const { shields, cracked, week } = tower
  const lastDone = (presetId: string) => finished.findLast((s) => s.presetId === presetId)?.date
  const clean = chillStreak(tower, goals)
  const nudge = settings && clean >= 4 && modeOf(goalAt(goals, nextMonday(now))) === 'chill' && now >= (settings.chillNudgeHiddenUntil ?? 0)

  const answerNudge = async (upgrade: boolean) => {
    haptics.tap()
    if (upgrade) {
      await storage.setGoal(goalOf('steady'))
      toast('Steady starts Monday')
    }
    await storage.putSettings({ ...(await storage.getSettings()), chillNudgeHiddenUntil: addWeeks(weekStart(now), 4) })
  }

  const ws = weekStart(now)
  const days = [ws, addWeeks(ws, 1)].flatMap((w) => scheduleFor(w, goalAt(goals, w), seed))
  const status = dropStatus(drops, days, goalAt(goals, ws), now, ws)
  const openD = status.kind === 'open' ? status.drop : undefined
  const freeDraft = draft && !draft.dropId
  const reopen = sessions && reopenable(sessions, drops, now)
  const DISCARD = 'Discard your unfinished workout and start this one?'
  const today = isoDate(now)
  const upcoming = status.kind === 'next' || status.kind === 'cleared' ? status.next : undefined
  const timer =
    status.kind === 'waiting'
      ? { label: 'Expires in', to: dayStart(today, 1) }
      : upcoming
        ? { label: status.kind === 'next' ? 'In' : 'Next drop in', to: dayStart(upcoming) }
        : undefined

  const cancel = async () => {
    if (!openD) return
    haptics.tap()
    const undo = await cancelDrop(openD.id)
    toast(openD.kind === 'scheduled' ? 'Drop cancelled' : 'Drop unsummoned', 5000, { label: 'Undo', onClick: () => void undo() })
  }

  const start = async (presetId: string) => {
    if (openD && !(await ask(DISCARD, 'Discard'))) return
    if (openD) await discardUnfinished()
    const id = await startSession(presetId, () => ask(DISCARD, 'Discard'))
    if (!id) return
    haptics.tap()
    nav(`/workout/${id}`)
  }

  // One open drop at a time: a new one discards the unfinished workout (its muscles go back to the bag).
  const newDrop = async (kind: DropKind, focus?: Muscle) => {
    if (opening.current) return
    opening.current = true
    try {
      if ((openD || draft) && !(await ask(DISCARD, 'Discard'))) return
      haptics.tap()
      await discardUnfinished()
      nav(`/drop/${(await openDrop(kind, focus)).id}`, { state: { fresh: true } })
    } finally {
      opening.current = false
    }
  }

  return (
    <div className="flex h-full flex-col">
      <header className="safe-top min-h-0 shrink-0 overflow-y-auto px-5 pb-2">
        <div className="flex items-start gap-3 pt-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-[30px] leading-tight">{dropHeadline(status)}</h1>
            {timer && (
              <p className="tabular mt-1 text-sm font-bold text-muted">
                {timer.label} <Countdown to={timer.to} onDone={() => setNow(Date.now())} />
              </p>
            )}
          </div>
          <button
            aria-label={photoDue ? 'Profile and settings (monthly photo due)' : 'Profile and settings'}
            onClick={() => nav('/profile')}
            className="press relative mt-1 shrink-0"
          >
            <Avatar profile={settings?.profile} size={40} />
            {photoDue && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-3.5 rounded-full border-2 border-bg bg-attention-chip" />}
          </button>
        </div>
        <WeekCard week={week} shields={shields} cracked={cracked} />
        {nudge && (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-3 rounded-[18px] bg-attention p-4 text-on-pastel"
          >
            <div className="font-display text-lg font-black">{clean} clean weeks. Ready for Steady?</div>
            <div className="mt-3 flex gap-2 text-sm">
              <button onClick={() => answerNudge(true)} className="btn-soft btn-ink">
                Switch to Steady
              </button>
              <button onClick={() => answerNudge(false)} className="btn-soft btn-ink">
                Not now
              </button>
            </div>
          </motion.div>
        )}
        {drive?.connected && drive.error && (
          <button onClick={() => nav('/settings')} className="chip mt-3 bg-attention">
            Not synced
          </button>
        )}
      </header>

      <TowerView tower={tower} fx={reduce ? null : fx} />

      <div className="shrink-0 px-5 pt-4 pb-2">
        {reopen && (
          <button
            onClick={async () => {
              if ((openD || draft) && !(await ask('Replace the drop you just opened with your earlier workout?', 'Reopen', false))) return
              haptics.tap()
              await reopenSession(reopen.id)
              nav(`/workout/${reopen.id}`)
            }}
            className="btn-soft pill mx-auto mb-3 flex"
          >
            <ArrowCounterClockwise size={15} weight="bold" aria-hidden /> Ended by accident? Reopen it
          </button>
        )}
        {status.kind === 'open' || status.kind === 'waiting' ? (
          <CrateTile
            status={status}
            draft={draft}
            onOpen={() => (openD ? nav(draft?.dropId === openD.id ? `/workout/${draft.id}` : `/drop/${openD.id}`) : newDrop('scheduled'))}
            onCancel={cancel}
          />
        ) : (
          <button onClick={() => newDrop('summon')} className="btn-primary chunky h-16 w-full text-lg">
            Summon a drop
          </button>
        )}
        <div className="mt-2.5 flex gap-1.5">
          {status.kind === 'waiting' && <ActionButton icon={Cube} label="Summon" onClick={() => newDrop('summon')} />}
          <ActionButton icon={Crosshair} label="Focus" onClick={() => setFocusOpen(true)} />
          <ActionButton icon={Barbell} label={freeDraft ? 'Resume' : 'Workouts'} onClick={() => setStartOpen(true)} />
          <ActionButton icon={SneakerMove} label="Cardio" onClick={() => nav('/cardio')} />
        </div>
      </div>

      <FocusSheet
        open={focusOpen}
        muscles={focusOptions(deriveBag(drops, seed), settings.gear)}
        onClose={() => setFocusOpen(false)}
        onPick={(m) => {
          setFocusOpen(false)
          newDrop('focus', m)
        }}
      />

      <Sheet open={startOpen} onClose={() => setStartOpen(false)} title="Workouts">
        <div className="stagger min-h-0 space-y-2 overflow-y-auto pb-2">
          {freeDraft && (
            <button onClick={() => nav(`/workout/${draft.id}`)} className="chunky w-full rounded-[18px] bg-attention [--lip:#d9be55] p-4 text-left text-on-pastel">
              <div className="font-display text-lg font-black">Resume {presets.find((p) => p.id === draft.presetId)?.name ?? 'workout'}</div>
              <div className="text-sm font-semibold opacity-80">
                {draft.entries.filter((e) => e.done).length} of {draft.entries.length} exercises done
              </div>
            </button>
          )}
          {presets.map((p) => {
            const t = lastDone(p.id)
            const names = p.exerciseIds.map((id) => exById.get(id)?.name).filter(Boolean)
            return (
              <div key={p.id} className="row flex items-stretch">
                <button onClick={() => start(p.id)} className="press min-w-0 flex-1 p-4 text-left">
                  <div className="truncate text-lg font-black">{p.name}</div>
                  <div className="mt-0.5 truncate text-[13px] font-semibold text-muted">{names.join(' · ') || 'No exercises yet'}</div>
                  <div className="mt-2.5 flex items-center gap-1.5">
                    {p.exerciseIds.slice(0, 6).map((id) => (
                      <ExTile key={id} id={id} ex={exById.get(id)} size={30} />
                    ))}
                    <span className="ml-auto pl-2 text-xs font-bold whitespace-nowrap text-muted">{t ? daysAgo(t) : 'never done'}</span>
                  </div>
                </button>
                <button aria-label={`Edit ${p.name}`} onClick={() => nav(`/presets/${p.id}`)} className="press grid w-12 shrink-0 place-items-center text-muted">
                  <PencilSimple size={20} />
                </button>
              </div>
            )
          })}
          <button
            onClick={async () => nav(`/presets/${(await createPreset()).id}?add=1`)}
            className={`press flex w-full items-center gap-3 rounded-[18px] p-4 text-left ${
              presets.length ? 'border-2 border-dashed border-white/15 text-muted' : 'chunky bg-attention [--lip:#d9be55] text-on-pastel'
            }`}
          >
            <Plus size={22} weight="bold" />
            <span>
              <span className="block font-display text-lg font-black">{presets.length ? 'New workout' : 'Create your first workout'}</span>
              <span className="block text-sm font-semibold opacity-80">Pick exercises from the library. Under a minute.</span>
            </span>
          </button>
        </div>
      </Sheet>

    </div>
  )
}

/** A small pill under the drop: the drop stays the main thing. */
function ActionButton({ icon: Icon, label, onClick }: { icon: Icon; label: string; onClick: () => void }) {
  return (
    <button
      onClick={() => {
        haptics.tap()
        onClick()
      }}
      className="btn-soft h-9 min-h-9 min-w-0 flex-1 gap-1 rounded-full px-2 text-xs text-muted"
    >
      <Icon size={15} weight="bold" className="hop shrink-0 text-text" aria-hidden />
      {label}
    </button>
  )
}

/** Live "4h 12m 05s" until `to`; calls onDone once it passes so Home re-reads the drop status. */
function Countdown({ to, onDone }: { to: number; onDone: () => void }) {
  const [t, setT] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => {
      const n = Date.now()
      setT(n)
      if (n >= to) onDone()
    }, 1000)
    return () => clearInterval(id)
  }, [to, onDone])
  return <span className="whitespace-nowrap">{countdown(to - t)}</span>
}

/**
 * The one primary action when a drop is waiting or open. A scheduled drop is butter (needs you: it expires);
 * a summoned or focus drop never expires, so it is a neutral tile. An open drop can be cancelled.
 */
function CrateTile({ status, draft, onOpen, onCancel }: {
  status: Extract<DropStatus, { kind: 'open' | 'waiting' }>
  draft?: Session
  onOpen: () => void
  onCancel: () => void
}) {
  const drop = status.kind === 'open' ? status.drop : undefined
  const session = drop && draft?.dropId === drop.id ? draft : undefined
  const summoned = drop && drop.kind !== 'scheduled'
  const sub = session
    ? `${session.entries.filter((e) => e.done).length} of ${session.entries.length} exercises done`
    : drop
      ? `${drop.exerciseIds.length} exercises · ${summoned ? 'no expiry' : 'ready to start'}`
      : 'Open it before midnight'
  const title = session ? 'Resume drop' : summoned ? (drop.focus ? `${MUSCLE_LABEL[drop.focus]} focus` : 'Summoned drop') : 'Open drop'
  const Icon = summoned ? Cube : Package
  return (
    <div
      className={`chunky flex w-full items-stretch rounded-[18px] ${
        summoned ? 'bg-surface text-text [--lip:#26262b]' : 'bg-attention text-on-pastel [--lip:#d9be55]'
      }`}
    >
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 p-4 text-left">
        <Icon size={32} weight="duotone" className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-lg font-black">{title}</span>
          <span className="block truncate text-sm font-semibold opacity-80">{sub}</span>
        </span>
        {status.bonus && <span className="chip bg-attention-chip">Bonus</span>}
      </button>
      {drop && (
        <button onClick={onCancel} className={`btn-soft pill my-auto mr-3 shrink-0 ${summoned ? '' : 'btn-ink'}`}>
          {summoned ? 'Unsummon' : 'Cancel'}
        </button>
      )}
    </div>
  )
}

// ---------- Tower ----------

type Fx = { landed: boolean; cracked: boolean; repaired: boolean; collapsed: number; fillFrom: number | null }
type Seen = { height: number; shieldBlocks: number; past: number; cracked: boolean; weekStart: number; count: number }

const snap = (t: TowerState): Seen => ({
  height: t.height,
  shieldBlocks: t.blocks.filter((b) => b.kind === 'shield').length,
  past: t.pastTowers.length,
  cracked: t.cracked,
  weekStart: t.week.start,
  count: t.week.count,
})

/** Diffs the computed tower against what this device last showed, to pick which animations to play. */
function useTowerFx(t: TowerState | null): Fx | null {
  const [fx, setFx] = useState<Fx | null>(null)
  const key = t && JSON.stringify(snap(t))
  useEffect(() => {
    if (!t) return
    let off = false
    const now = snap(t)
    storage.getKv<Seen>('seen').then((prev) => {
      if (off) return
      storage.setKv('seen', now)
      if (!prev) return
      const collapsed = now.past > prev.past ? (t.pastTowers.at(-1)?.height ?? 0) : 0
      const f: Fx = {
        collapsed,
        landed: !collapsed && now.height > prev.height,
        cracked: !prev.cracked && now.cracked,
        repaired: !collapsed && prev.cracked && !now.cracked,
        fillFrom: now.weekStart === prev.weekStart && now.count > prev.count ? prev.count : null,
      }
      setFx(f)
      if (collapsed) {
        haptics.heavy()
        toast(`Tower collapsed at ${collapsed} weeks. Saved to past towers.`, 3500)
      } else if (now.shieldBlocks > prev.shieldBlocks) toast('Shield used')
      if (f.cracked) {
        haptics.heavy()
        toast('Missed a week. Your tower cracked.', 3000)
      }
      if (f.repaired) toast('Crack repaired')
    })
    return () => {
      off = true
    }
  }, [key])
  return fx
}

const LEVEL = 64 // block height; gap below each block is 18px

function TowerView({ tower, fx }: { tower: TowerState; fx: Fx | null }) {
  const ghostRef = useRef<HTMLDivElement>(null)
  const { blocks, height, best, week, cracked } = tower
  // Empty slots above the current week, up to the next milestone (or your best), so you see what's next.
  const here = height + 1
  const target = Math.min(here + 12, Math.max(best, nextMilestone(here), here + 3))
  const future = Array.from({ length: target - here }, (_, i) => target - i) // top → bottom
  const showBest = best > height

  useLayoutEffect(() => {
    ghostRef.current?.scrollIntoView({ block: 'center' })
  }, [])

  return (
    <div className="relative min-h-0 flex-1">
      <div className="no-scrollbar h-full overflow-y-auto">
        <div className="flex min-h-full flex-col justify-end gap-[18px] px-[18px] pt-10">
          {future.map((n, i) => (
            <div key={n}>
              {showBest && n === best && <BestLine best={best} />}
              <FutureSlot n={n} fade={0.35 + (0.65 * (i + 1)) / future.length} />
            </div>
          ))}
          {showBest && best === here && <BestLine best={best} />}
          <Ghost ref={ghostRef} n={height + 1} week={week} fillFrom={fx?.fillFrom ?? null} done={week.done} />
          {blocks
            .map((b, i) => (
              <TowerBlock
                key={`${b.kind}-${b.weekStart}`}
                b={b}
                top={i === blocks.length - 1}
                cracked={cracked && i === blocks.length - 1}
                fx={fx}
              />
            ))
            .reverse()}
          <Ground start={blocks[0]?.weekStart} />
        </div>
      </div>
      <AnimatePresence>{fx?.collapsed ? <Collapse key="c" n={fx.collapsed} /> : null}</AnimatePresence>
    </div>
  )
}

function jitter(n: number) {
  return ((n * 37) % 9) - 4
}

function TowerBlock({ b, top, cracked, fx }: { b: Block; top: boolean; cracked: boolean; fx: Fx | null }) {
  if (b.kind === 'shield') {
    return (
      <div className={`slab slab-shield mx-auto flex h-7 w-[80%] items-center justify-center gap-1.5 text-xs ${cracked ? 'slab-cracked' : ''}`}>
        <ShieldCheck size={14} weight="fill" /> shield
      </div>
    )
  }
  const mat = materialForWeek(b.count)
  const land = top && fx?.landed
  return (
    <div className="relative" style={{ transform: `translateX(${jitter(b.n)}px)` }}>
      <motion.div
        key={land ? 'landing' : 'still'} // fx arrives after first paint: remount so the drop starts from the sky
        initial={land ? { y: -420, opacity: 0 } : false}
        animate={
          land
            ? { y: [null, 0, 0, 0, 0], opacity: 1, scaleY: [1, 1, 0.8, 1.05, 1], scaleX: [1, 1, 1.1, 0.97, 1] }
            : { y: 0, opacity: 1 }
        }
        transition={land ? { duration: 0.85, times: [0, 0.5, 0.62, 0.8, 1], ease: ['easeIn', 'easeOut', 'easeInOut', 'easeOut'], opacity: { duration: 0.12 } } : undefined}
        onAnimationComplete={() => land && haptics.heavy()}
        className={`slab slab-${mat} mx-auto flex w-[88%] items-center justify-center font-display text-3xl font-black ${
          cracked ? 'slab-cracked' : ''
        } ${cracked && fx?.cracked ? 'shake' : ''}`}
        style={{ height: LEVEL, transformOrigin: 'bottom' }}
      >
        {b.n}
        {top && fx?.repaired && (
          <motion.div
            className="slab-cracked absolute inset-0"
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.9, delay: 0.2 }}
          />
        )}
      </motion.div>
      {land && <Dust />}
      {MILESTONES.has(b.n) && (
        <span className="chip absolute -top-2 right-[4%] flex items-center gap-1 bg-attention">
          <Flag size={11} weight="fill" /> {b.n} weeks
        </span>
      )}
    </div>
  )
}

/** A puff of dust either side of a block the moment it lands (0.85 s × 0.5 into the drop). */
function Dust() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[-10px]">
      {[-1, 1].flatMap((side) =>
        [0, 1, 2].map((i) => (
          <motion.span
            key={`${side}${i}`}
            className="absolute bottom-0 size-3 rounded-full bg-[#55555a]"
            style={{ [side < 0 ? 'left' : 'right']: '7%' }}
            initial={{ opacity: 0, scale: 0.4, x: 0, y: 0 }}
            animate={{ opacity: [0, 0.8, 0], scale: [0.4, 1.2 - i * 0.2, 1.4 - i * 0.2], x: side * (14 + i * 14), y: -4 - i * 5 }}
            transition={{ delay: 0.42, duration: 0.55, ease: 'easeOut' }}
          />
        )),
      )}
    </div>
  )
}

/** Current week: one slab. Dashed outline where it's empty, solid material rising from the bottom. */
function Ghost({
  ref,
  n,
  week,
  fillFrom,
  done,
}: {
  ref: Ref<HTMLDivElement>
  n: number
  week: TowerState['week']
  fillFrom: number | null
  done: boolean
}) {
  const p = (c: number) => (done ? 0 : Math.min(100, (c / week.goal) * 100))
  const to = p(week.count)
  const reduce = useReducedMotion()
  // Start at the last-seen fill, then transition to the real value on the next frame.
  const [shown, setShown] = useState(p(fillFrom ?? week.count))
  useEffect(() => {
    if (reduce) return
    const id = requestAnimationFrame(() => setShown(to))
    return () => cancelAnimationFrame(id)
  }, [reduce, to])
  const fill = reduce ? to : shown
  const t = reduce ? undefined : 'clip-path .8s cubic-bezier(.2,.8,.2,1) .2s'
  return (
    <div ref={ref} className="relative mx-auto w-[88%]" style={{ height: LEVEL }}>
      <div
        className="absolute inset-0 rounded-2xl border-[2.5px] border-dashed border-faint"
        style={{ clipPath: `inset(0% 0% ${fill}% 0%)`, transition: t }}
      />
      <div
        className={`fill slab-${materialForWeek(week.count)} absolute inset-0 rounded-2xl`}
        style={{ clipPath: `inset(${100 - fill}% 0% 0% 0%)`, transition: t, backgroundImage: 'none' }}
      />
      {/* One sticker-style number, readable on both the empty and the filled part. */}
      <span
        className="absolute inset-0 grid place-items-center font-display text-3xl font-black text-text"
        style={{ WebkitTextStroke: '7px #0d0d0f', paintOrder: 'stroke fill' }}
      >
        {n}
      </span>
    </div>
  )
}

function FutureSlot({ n, fade }: { n: number; fade: number }) {
  return (
    <div
      className="relative mx-auto grid w-[88%] place-items-center rounded-2xl border-2 border-dashed border-white/10 font-display text-2xl font-black text-white/15"
      style={{ height: LEVEL, opacity: fade }}
    >
      {n}
      {MILESTONES.has(n) && (
        <span className="chip absolute -top-2 right-[4%] flex items-center gap-1 bg-attention">
          <Flag size={11} weight="fill" /> {n} weeks
        </span>
      )}
    </div>
  )
}

function BestLine({ best }: { best: number }) {
  return (
    <div className="mb-[18px] flex items-center gap-2 text-xs font-extrabold text-muted">
      <span className="h-0 flex-1 border-t-2 border-dashed border-faint" />
      Best · {best} weeks
      <span className="h-0 flex-1 border-t-2 border-dashed border-faint" />
    </div>
  )
}

/** This week, folded to one row by default (tap to open the days). The choice is remembered on this device. */
function WeekCard({ week, shields, cracked }: { week: TowerState['week']; shields: number; cracked: boolean }) {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem('weekOpen') === '1'
    } catch {
      return false
    }
  })
  const reduce = useReducedMotion()
  const left = Math.max(0, week.goal - week.count)
  const today = (new Date().getDay() + 6) % 7
  const toggle = () => {
    haptics.tap()
    setOpen((o) => {
      try {
        localStorage.setItem('weekOpen', o ? '0' : '1')
      } catch {
        // private mode: just don't remember
      }
      return !o
    })
  }
  return (
    <div className="row mt-5">
      <button onClick={toggle} aria-expanded={open} className="flex h-14 w-full items-center gap-3 px-4 text-left">
        <span className="font-display text-base font-black">This week</span>
        <span className="flex flex-1 items-center gap-1" aria-hidden>
          {DAYS.map((_, i) => (
            <span
              key={i}
              className={`size-2 rounded-full ${week.days[i] ? 'bg-healthy-chip' : i === today ? 'bg-text/60' : 'bg-[#2c2c31]'}`}
            />
          ))}
        </span>
        {cracked ? (
          <span className="chip bg-attention">Cracked</span>
        ) : week.done ? (
          <span className="chip bg-healthy">Done</span>
        ) : null}
        <span className="tabular text-sm font-bold text-muted">
          {week.count} of {week.goal}
        </span>
        <CaretDown size={16} weight="bold" className={`text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduce ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4">
              <div className="bar">
                <div className="bg-healthy" style={{ width: `${Math.min(100, (week.count / week.goal) * 100)}%` }} />
              </div>
              <div className="mt-3 flex justify-between">
                {DAYS.map((d, i) => (
                  <span
                    key={i}
                    className={`grid h-9 w-9 place-items-center rounded-full text-xs font-extrabold ${
                      week.days[i] ? 'bg-healthy text-on-pastel' : 'bg-[#26262b] text-muted'
                    } ${i === today ? 'ring-2 ring-text/70 ring-offset-2 ring-offset-surface' : ''}`}
                  >
                    {week.days[i] ? <Check size={16} weight="bold" /> : d}
                  </span>
                ))}
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-muted">
                <span className="flex-1">
                  {cracked
                    ? "Cracked. Hit this week's goal to repair it."
                    : left
                      ? `${left} more to stack the next block`
                      : 'Block stacked. Anything extra is a bonus.'}
                </span>
                <ShieldCheck size={14} weight={shields ? 'fill' : 'regular'} className={shields ? 'text-people' : ''} aria-hidden />
                <span className="tabular">{shields} {shields === 1 ? 'shield' : 'shields'}</span>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Collapse({ n }: { n: number }) {
  const count = Math.min(n, 10)
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: count }, (_, i) => (
        <motion.div
          key={i}
          className={`slab slab-${materialForHeight(n - i)} absolute left-[6%] w-[88%]`}
          style={{ height: LEVEL, bottom: 24 + (count - 1 - i) * 82 }}
          initial={{ y: 0, x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: 900, x: (i % 2 ? 1 : -1) * (60 + i * 12), rotate: (i % 2 ? 1 : -1) * (20 + i * 6), opacity: 0.2 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, delay: i * 0.06, ease: [0.5, 0, 0.9, 0.5] }}
        />
      ))}
    </div>
  )
}

/** The ground the tower stands on: a grass strip over soil, with when this tower started. */
function Ground({ start }: { start?: number }) {
  return (
    <div className="-mx-[18px] -mt-1">
      <div className="mx-3 h-3.5 rounded-t-xl bg-[#8FBF88]" style={{ boxShadow: 'inset 0 3px 0 rgba(255,255,255,.28)' }} />
      <div
        className="grid h-14 place-items-center bg-[#26211d] text-xs font-extrabold text-[#9a8b7c]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 12% 40%, #3a322b 0 3px, transparent 4px), radial-gradient(circle at 34% 75%, #3a322b 0 2px, transparent 3px), radial-gradient(circle at 70% 35%, #3a322b 0 3px, transparent 4px), radial-gradient(circle at 88% 70%, #3a322b 0 2px, transparent 3px)',
        }}
      >
        {start
          ? `Tower started ${new Date(start).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
          : 'Your tower starts here'}
      </div>
    </div>
  )
}
