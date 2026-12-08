import { ask } from '../components/ask'
import { ArrowsClockwise, CaretLeft, Check, Plus, Trash } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ExerciseCard } from '../components/ExerciseCard'
import { Sheet } from '../components/Sheet'
import { swapOptions } from '../core/drops'
import { toast } from '../components/toast'
import { groupColor } from '../core/library'
import { EquipmentGlyph } from '../components/ExerciseIcon'
import { ValueCard } from '../components/ValueCard'
import type { Entry, Exercise, Session, Unit } from '../core/types'
import { equipmentOf, fmtWeight, REPS, repUnitOf, toDisplay, toKg, weightLabel, weightValues } from '../core/units'
import { finishSession, nextSet, swapInDrop } from '../data'
import { haptics } from '../platform/haptics'
import { storage } from '../platform/storage'
import { syncAfterWorkout } from '../sync'

export function Workout() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const stored = useLiveQuery(async () => (await storage.getSession(id)) ?? null, [id])
  const exercises = useLiveQuery(storage.listExercises)
  const history = useLiveQuery(storage.listSessions)
  const settings = useLiveQuery(storage.getSettings)
  const unit = settings?.unit ?? 'kg'
  const picker = settings?.picker
  const presetName = useLiveQuery(async () => (stored ? (await storage.getPreset(stored.presetId))?.name : undefined), [stored?.presetId])
  const drop = useLiveQuery(async () => (stored?.dropId ? storage.getDrop(stored.dropId) : undefined), [stored?.dropId])
  const [swapFor, setSwapFor] = useState<string | null>(null)
  const [s, setS] = useState<Session | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const finishing = useRef(false)

  // Local copy is the UI's source of truth; every change is autosaved.
  useEffect(() => {
    if (stored && !s) setS(stored)
    if (stored === null || stored?.deleted) nav('/', { replace: true })
  }, [stored, s, nav])

  if (!s || !exercises || !history) return null
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const doneCount = s.entries.filter((e) => e.done).length
  const allDone = s.entries.length > 0 && doneCount === s.entries.length

  const update = (fn: (s: Session) => Session) => {
    if (finishing.current) return
    setS((prev) => {
      const next = fn(prev!)
      storage.putDraftSession(next)
      return next
    })
  }
  const updateEntry = (exerciseId: string, fn: (e: Entry) => Entry) =>
    update((x) => ({ ...x, entries: x.entries.map((e) => (e.exerciseId === exerciseId ? fn(e) : e)) }))

  const finish = async () => {
    if (finishing.current) return
    finishing.current = true
    setSaving(true)
    try {
      await finishSession(s)
      haptics.success()
      syncAfterWorkout() // runs inside this tap so a token refresh is allowed
      nav(`/done/${s.id}`, { replace: true })
    } catch {
      finishing.current = false
      setSaving(false)
      toast('Could not finish the workout. Try again.')
    }
  }

  // Swap a drop exercise not done yet for another of the same muscle that your gear allows.
  const optionsFor = (id: string) => (drop ? swapOptions(id, drop.exerciseIds, settings?.gear) : [])
  const swap = async (toId: string) => {
    const fromId = swapFor
    setSwapFor(null)
    if (!drop || !fromId) return
    const ex = await swapInDrop(drop.id, fromId, toId)
    if (!ex) return
    haptics.tap()
    const entry: Entry = { exerciseId: toId, sets: [nextSet(history, ex, { exerciseId: toId, sets: [], done: false }, unit)], done: false }
    update((x) => ({ ...x, entries: x.entries.map((e) => (e.exerciseId === fromId ? entry : e)) }))
    setSel(toId)
  }

  const discard = async () => {
    if (!(await ask('Discard this workout?', 'Discard'))) return
    await storage.deleteSession(s.id)
    nav('/', { replace: true })
  }

  // Open on the first unfinished exercise instead of an empty screen.
  const current = sel ?? (s.entries.find((e) => !e.done) ?? s.entries[0])?.exerciseId ?? null
  const entry = s.entries.find((e) => e.exerciseId === current)
  const ex = current ? byId.get(current) : undefined
  const pct = s.entries.length ? (doneCount / s.entries.length) * 100 : 0
  const bottom = picker !== 'side'
  const pick = (id: string) => {
    haptics.tap()
    setSel(id)
  }

  const editor =
    entry && ex ? (
      <SetEditor
        key={ex.id}
        ex={ex}
        entry={entry}
        unit={unit}
        history={history}
        onChange={(fn) => updateEntry(ex.id, fn)}
        onSwap={!entry.done && optionsFor(ex.id).length ? () => setSwapFor(ex.id) : undefined}
        onDone={(done) => {
          updateEntry(ex.id, (e) => ({ ...e, done }))
          if (done) {
            haptics.success()
            const next = s.entries.find((e) => !e.done && e.exerciseId !== ex.id)
            if (next) setTimeout(() => setSel(next.exerciseId), 350)
          }
        }}
      />
    ) : (
      <div className="grid h-full place-items-center px-4 text-center font-bold text-muted">
        {bottom ? 'Tap an exercise below to log it' : 'Tap an exercise to log it'}
      </div>
    )

  return (
    <div className="flex h-full flex-col">
      <header className="safe-top px-[10px]">
        <div className="flex items-center gap-1">
          <button aria-label="Back" onClick={() => nav('/')} className="press grid h-11 w-11 place-items-center rounded-xl">
            <CaretLeft size={22} />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-2xl">{s.dropId ? 'Drop' : (presetName ?? 'Workout')}</h1>
          <span className="tabular text-sm font-bold text-muted">
            {doneCount} of {s.entries.length} done
          </span>
          <button aria-label="Discard workout" onClick={discard} className="press grid h-11 w-11 place-items-center rounded-xl text-muted">
            <Trash size={20} />
          </button>
        </div>
        <div className="bar mx-2 mt-1" style={{ height: 10 }}>
          <div className="bg-healthy" style={{ width: `${pct}%` }} />
        </div>
      </header>

      {bottom ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2">{editor}</div>
          <ExercisePicker axis="x" entries={s.entries} byId={byId} selected={current} onSelect={pick} />
        </>
      ) : (
        <div className="flex min-h-0 flex-1 pt-2">
          <ExercisePicker axis="y" entries={s.entries} byId={byId} selected={current} onSelect={pick} />
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto pr-4 pl-1">{editor}</div>
        </div>
      )}

      <div className="safe-bottom px-[18px] pt-2">
        {/* Finish shows only once every exercise is done, so it can't be hit by accident mid-workout. */}
        {allDone && (
          <button onClick={finish} disabled={saving} className="btn-primary chunky mb-1 h-14 w-full text-base">
            {saving ? 'Saving…' : 'Finish workout'}
          </button>
        )}
        <div className="flex justify-center">
          <button
            onClick={() => {
              toast(s.dropId ? 'Saved. Resume from Home.' : 'Saved. Resume from Workouts on Home.')
              nav('/')
            }}
            className="btn-soft pill"
          >
            Leave for now
          </button>
        </div>
      </div>

      <Sheet open={swapFor !== null} onClose={() => setSwapFor(null)} title={`Swap ${swapFor ? (byId.get(swapFor)?.name ?? '') : ''}`}>
        <div className="min-h-0 space-y-1.5 overflow-y-auto pb-2">
          {swapFor && optionsFor(swapFor).map((o) => (
            <button key={o.id} onClick={() => swap(o.id)} className="row press flex w-full items-center gap-3 px-4 py-3.5 text-left">
              <span className="min-w-0 flex-1 truncate text-base font-extrabold">{o.name}</span>
              {o.compound && <span className="text-xs font-bold text-muted">Compound</span>}
            </button>
          ))}
        </div>
        <p className="py-3 text-center text-xs font-semibold text-muted">Same muscle, only what your equipment allows.</p>
      </Sheet>
    </div>
  )
}

/**
 * Exercise tiles as a snap-scrolling strip. axis "y" = column on the left,
 * axis "x" = strip along the bottom (thumb zone) with a ▼ over the selected one.
 */
function ExercisePicker({
  axis,
  entries,
  byId,
  selected,
  onSelect,
}: {
  axis: 'x' | 'y'
  entries: Entry[]
  byId: Map<string, Exercise>
  selected: string | null
  onSelect: (id: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const x = axis === 'x'
  const ITEM = x ? 92 : 104

  useEffect(() => {
    const i = entries.findIndex((e) => e.exerciseId === selected)
    if (i >= 0) ref.current?.scrollTo(x ? { left: i * ITEM, behavior: 'smooth' } : { top: i * ITEM, behavior: 'smooth' })
  }, [selected, entries.length, x, ITEM]) // not on every set change, or the list jumps back while you scroll it

  const spacer = (
    <div
      className="shrink-0"
      style={x ? { width: `calc(50% - ${ITEM / 2}px)`, scrollSnapAlign: 'none' } : { height: `calc(50% - ${ITEM / 2}px)`, scrollSnapAlign: 'none' }}
    />
  )
  return (
    <div className={x ? 'relative shrink-0 pt-3' : 'relative min-h-0 w-[104px] shrink-0'}>
      {x && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 left-1/2 z-10 h-0 w-0 -translate-x-1/2 border-x-[9px] border-t-[11px] border-x-transparent border-t-text"
        />
      )}
      <div
        ref={ref}
        className={`no-scrollbar flex ${x ? 'wheel-x flex-row' : 'wheel h-full flex-col'}`}
        style={{
          maskImage: x
            ? 'linear-gradient(90deg, transparent, #000 16%, #000 84%, transparent)'
            : 'linear-gradient(transparent, #000 22%, #000 78%, transparent)',
        }}
      >
        {spacer}
        {entries.map((e) => {
          const ex = byId.get(e.exerciseId)
          const on = e.exerciseId === selected
          return (
            <button
              key={e.exerciseId}
              onClick={() => onSelect(e.exerciseId)}
              className="no-select flex shrink-0 flex-col items-center justify-center gap-1.5"
              style={x ? { width: ITEM, height: 108 } : { height: ITEM }}
            >
              <span
                className={`relative grid h-16 w-16 place-items-center rounded-[20px] text-3xl transition-all duration-200 ${
                  on ? '' : 'scale-90 opacity-60'
                }`}
                style={{
                  background: groupColor(e.exerciseId),
                  boxShadow: on ? '0 0 0 3px #0d0d0f, 0 0 0 6px #ecebe8' : 'inset 0 -4px 0 rgba(0,0,0,.18)',
                }}
              >
                <EquipmentGlyph equipment={ex ? equipmentOf(ex) : 'dumbbell'} size={32} />
                {e.done && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 600, damping: 15 }}
                    className="absolute -right-1.5 -bottom-1.5 grid h-[24px] w-[24px] place-items-center rounded-full bg-healthy text-on-pastel"
                    style={{ border: '3px solid #0d0d0f' }}
                  >
                    <Check size={11} weight="bold" />
                  </motion.span>
                )}
              </span>
              <span
                className={`line-clamp-2 text-center text-[11px] leading-tight font-extrabold ${on ? 'text-text' : 'text-muted'}`}
                style={{ width: ITEM - 6 }}
              >
                {ex?.name ?? 'Deleted'}
              </span>
            </button>
          )
        })}
        {spacer}
      </div>
    </div>
  )

}

/** One set at a time: the active set gets the big cards, earlier sets sit above as chips you can tap. */
function SetEditor({
  ex,
  entry,
  unit,
  history,
  onChange,
  onDone,
  onSwap,
}: {
  ex: Exercise
  entry: Entry
  unit: Unit
  history: Session[]
  onChange: (fn: (e: Entry) => Entry) => void
  onDone: (done: boolean) => void
  onSwap?: () => void
}) {
  const values = useMemo(() => weightValues(ex.stepSize, unit), [ex.stepSize, unit])
  const reduce = useReducedMotion()
  const [active, setActive] = useState(entry.sets.length - 1)
  const a = Math.max(0, Math.min(active, entry.sets.length - 1))
  const set = entry.sets[a]
  const setAt = (i: number, patch: Partial<Entry['sets'][number]>) =>
    onChange((e) => ({ ...e, sets: e.sets.map((x, j) => (j === i ? { ...x, ...patch } : x)) }))
  const short = (x: Entry['sets'][number]) => `${fmtWeight(toDisplay(x.weight, unit), ex.bodyweight)}×${x.reps}`

  const addSet = () => {
    haptics.tap()
    onChange((e) => ({ ...e, sets: [...e.sets, nextSet(history, ex, e, unit)] }))
    setActive(entry.sets.length)
  }
  const removeSet = () => {
    onChange((e) => ({ ...e, sets: e.sets.filter((_, j) => j !== a) }))
    setActive(Math.max(0, a - 1))
  }

  return (
    <motion.div initial={reduce ? false : { opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }} className="pb-4">
      <div className="pt-1 pb-3">
        <ExerciseCard id={ex.id} ex={ex} sessions={history} unit={unit} />
        {onSwap && (
          <button onClick={onSwap} className="btn-soft pill mt-2">
            <ArrowsClockwise size={15} weight="bold" aria-hidden /> Swap exercise
          </button>
        )}
      </div>

      {entry.sets.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {entry.sets.map((x, i) => (
            <button
              key={i}
              onClick={() => setActive(i)}
              className={`press tabular rounded-lg px-2 py-1 text-xs font-extrabold ${i === a ? 'bg-text text-bg' : 'bg-[#26262b] text-muted'}`}
            >
              {i + 1} · {short(x)}
            </button>
          ))}
        </div>
      )}

      {set && (
        <>
          <div className="mb-1.5 flex items-baseline justify-between">
            <span className="text-sm font-black">Set {a + 1}</span>
            {entry.sets.length > 1 && (
              <button onClick={removeSet} className="btn-soft min-h-8 px-3 text-xs text-muted">
                Remove set
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ValueCard
              values={values}
              value={toDisplay(set.weight, unit)}
              onChange={(v) => setAt(a, { weight: toKg(v, unit) })}
              format={(v) => fmtWeight(v, ex.bodyweight)}
              caption={weightLabel(ex, unit)}
              title={`${ex.name} · set ${a + 1}`}
            />
            <ValueCard
              values={REPS}
              value={set.reps}
              onChange={(v) => setAt(a, { reps: v })}
              format={String}
              caption={repUnitOf(ex.id)}
              title={`${ex.name} · set ${a + 1}`}
            />
          </div>
          <p className="mt-2 text-center text-[11px] font-semibold text-muted">Tap + or −, or hold and drag a number</p>
        </>
      )}

      <button
        onClick={addSet}
        className="row chunky mt-3 flex h-14 w-full items-center justify-center gap-1.5 font-extrabold [--lip:#26262b] [--lip-h:3px]"
      >
        <Plus size={16} weight="bold" /> {set ? `Next set (${entry.sets.length + 1})` : 'Add a set'}
      </button>
      <button
        onClick={() => onDone(!entry.done)}
        className={`chunky mt-1 flex h-16 w-full items-center justify-center gap-2 rounded-[20px] font-display text-lg font-black transition-colors ${
          entry.done ? 'bg-healthy text-on-pastel [--lip:#8fbf88]' : 'bg-surface text-text [--lip:#26262b]'
        }`}
      >
        <Check size={20} weight="bold" /> {entry.done ? 'Done' : 'Mark exercise done'}
      </button>
    </motion.div>
  )
}
