// App actions on top of the storage interface. No platform APIs here.
import { cancelledDropFor, deriveBag, drawDrop, dropSize, isOpen, isoDate, rarityFor, seasonOf } from './core/drops'
import { LIBRARY } from './core/library'
import { targetSet } from './core/progression'
import { computeTower, towerDates } from './core/tower'
import type { Drop, DropKind, Entry, Exercise, Muscle, Preset, Session, SetEntry, Unit } from './core/types'
import { newId, storage } from './platform/storage'

export async function createPreset(): Promise<Preset> {
  const taken = new Set((await storage.listPresets()).map((p) => p.name))
  const letter = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((l) => !taken.has(`Workout ${l}`)) ?? 'Z'
  const p: Preset = { id: newId(), name: `Workout ${letter}`, exerciseIds: [], updatedAt: Date.now() }
  await storage.putPreset(p)
  return p
}

/** Adds library or existing exercises to a preset, creating library records on first use. */
export async function addToPreset(presetId: string, ids: string[]) {
  const preset = await storage.getPreset(presetId)
  if (!preset) return
  for (const id of ids) await ensureExercise(id)
  const exerciseIds = [...preset.exerciseIds, ...ids.filter((id) => !preset.exerciseIds.includes(id))]
  await storage.putPreset({ ...preset, exerciseIds })
}

/** The exercise record for a library id, created on first use. */
async function ensureExercise(id: string): Promise<Exercise | undefined> {
  const existing = await storage.getExercise(id)
  if (existing && !existing.deleted) return existing
  const lib = LIBRARY.find((l) => l.id === id)
  if (!lib) return undefined
  // Copy only Exercise fields: muscle, pool and gear data stay in code.
  const { name, emoji, stepSize, bodyweight, equipment, defaultWeight, defaultReps, defaultSets } = lib
  const ex: Exercise = { id, name, emoji, stepSize, bodyweight, equipment, defaultWeight, defaultReps, defaultSets, updatedAt: Date.now() }
  await storage.putExercise(ex)
  return ex
}

export async function createCustomExercise(e: Pick<Exercise, 'name' | 'stepSize' | 'equipment'>): Promise<string> {
  const id = newId()
  await storage.putExercise({ ...e, id, emoji: '', bodyweight: e.equipment === 'bodyweight', defaultWeight: 0, defaultReps: 10, defaultSets: 3, updatedAt: Date.now() })
  return id
}

/** Most recent finished sets for an exercise, or undefined. */
export function lastSets(sessions: Session[], exerciseId: string): SetEntry[] | undefined {
  for (let i = sessions.length - 1; i >= 0; i--) {
    const s = sessions[i]
    if (!s.finished) continue
    const e = s.entries.find((x) => x.exerciseId === exerciseId)
    if (e && e.sets.length) return e.sets
  }
}

/** Set 1 starts at the progression target; later sets (or no target yet) at last time's set or the defaults. */
export function nextSet(sessions: Session[], ex: Exercise, entry: Entry, unit: Unit): SetEntry {
  const i = entry.sets.length
  const target = i === 0 && targetSet(sessions, ex.id, ex.stepSize, unit)
  if (target) return target
  const last = lastSets(sessions, ex.id)
  return last?.[i] ?? entry.sets.at(-1) ?? { weight: ex.defaultWeight, reps: ex.defaultReps }
}

/** Starts a session from a preset, or returns null if replacing a draft was declined. */
export async function startSession(presetId: string, confirmDiscard: () => Promise<boolean>): Promise<string | null> {
  const draft = await storage.getDraft()
  if (draft) {
    if (draft.presetId === presetId) return draft.id
    if (!(await confirmDiscard())) return null
    await storage.deleteSession(draft.id)
  }
  const [preset, sessions, { unit }] = await Promise.all([storage.getPreset(presetId), storage.listSessions(), storage.getSettings()])
  const entries: Entry[] = []
  for (const id of preset?.exerciseIds ?? []) {
    const ex = await storage.getExercise(id)
    if (!ex) continue
    // One set at a time: start with set 1 only (the target, else last time's set 1, else defaults). "Next set" adds more.
    entries.push({ exerciseId: id, sets: [nextSet(sessions, ex, { exerciseId: id, sets: [], done: false }, unit)], done: false })
  }
  const s: Session = { id: newId(), presetId, date: Date.now(), finished: false, entries, updatedAt: Date.now() }
  await storage.putSession(s)
  return s.id
}

/**
 * Draws a new drop from the bag and saves it (the crate is opened). Size follows the streak (PRD 2.2).
 * A cancelled drop of the same kind comes back unchanged instead, so cancelling never re-rolls it.
 */
export async function openDrop(kind: DropKind, focus?: Muscle): Promise<Drop> {
  const [drops, cancelled, sessions, goals, settings] = await Promise.all([
    storage.listDrops(), storage.listCancelledDrops(), storage.listSessions(), storage.listGoals(), storage.getSettings(),
  ])
  if (!settings.dropSeed) throw new Error('No drop seed yet')
  const now = Date.now()
  const again = cancelledDropFor(cancelled, drops, kind, { focus, today: isoDate(now), gear: settings.gear })
  if (again) {
    const { deleted: _deleted, sessionId: _sessionId, ...rest } = again
    const drop: Drop = { ...rest, openedAt: now, day: isoDate(now), updatedAt: now }
    await storage.putDrop(drop)
    return drop
  }
  const { height } = computeTower(towerDates(sessions), goals, now)
  const size = dropSize(height, !drops.some((d) => d.clearedAt != null || d.partial))
  const id = newId()
  const season = seasonOf(drops, now).index
  const { muscles, exerciseIds, wild } = drawDrop(deriveBag(drops, settings.dropSeed), id, size.exercises, { gear: settings.gear, focus, season })
  const opened = { id, kind, openedAt: now, muscles }
  const drop: Drop = { ...opened, ...rarityFor(opened, drops), day: isoDate(now), exerciseIds, sets: size.sets, updatedAt: now }
  if (focus) drop.focus = focus
  if (wild) drop.wild = wild
  await storage.putDrop(drop)
  return drop
}

/** Creates the drop's session (one entry per exercise, pre-filled by nextSet) and links it. Resumes it if it exists. */
export async function startDropSession(drop: Drop): Promise<string> {
  const draft = await storage.getDraft()
  if (draft) {
    if (draft.dropId === drop.id) return draft.id
    await storage.deleteSession(draft.id) // one open workout at a time; the caller already asked
  }
  const [sessions, { unit }] = await Promise.all([storage.listSessions(), storage.getSettings()])
  const entries: Entry[] = []
  for (const id of drop.exerciseIds) {
    const ex = await ensureExercise(id)
    if (ex) entries.push({ exerciseId: id, sets: [nextSet(sessions, ex, { exerciseId: id, sets: [], done: false }, unit)], done: false })
  }
  const s: Session = { id: newId(), presetId: '', dropId: drop.id, date: Date.now(), finished: false, entries, updatedAt: Date.now() }
  await storage.putSession(s)
  await storage.putDrop({ ...drop, sessionId: s.id })
  return s.id
}

/** Discards the unfinished workout: the draft session (its drop goes with it) and any open drop. Drawn muscles return to the bag. */
export async function discardUnfinished() {
  const draft = await storage.getDraft()
  if (draft) await storage.deleteSession(draft.id)
  for (const d of await storage.listDrops()) if (isOpen(d)) await storage.deleteDrop(d.id)
}

/** Cancels an open drop and its unfinished session (muscles go back to the bag). Returns an undo. */
export async function cancelDrop(dropId: string): Promise<() => Promise<void>> {
  const [drop, draft] = await Promise.all([storage.getDrop(dropId), storage.getDraft()])
  const session = draft?.dropId === dropId ? draft : undefined
  if (session) await storage.deleteSession(session.id) // also deletes the drop
  await storage.deleteDrop(dropId)
  return async () => {
    if (drop) await storage.putDrop({ ...drop, deleted: false })
    if (session) await storage.putSession({ ...session, deleted: false })
  }
}

/** Finish: the session counts for the tower; a drop session also marks its drop cleared or partial. */
export function finishSession(s: Session) {
  return storage.putFinishedSession({ ...s, finished: true, startedAt: s.date, date: Date.now() })
}

/**
 * Undoes Finish: the workout goes back in progress with everything logged, and its drop is open again.
 * An untouched drop or workout in progress is discarded first (one open workout at a time).
 */
export async function reopenSession(id: string) {
  const s = await storage.getSession(id)
  if (!s?.finished || s.deleted) return
  await discardUnfinished()
  const { startedAt, ...rest } = s
  await storage.putSession({ ...rest, finished: false, date: startedAt ?? s.date })
  const drop = s.dropId ? await storage.getDrop(s.dropId) : undefined
  if (drop && !drop.deleted) {
    const { clearedAt: _cleared, partial: _partial, prs: _prs, ...open } = drop
    await storage.putDrop(open)
  }
}

/** Swaps one exercise of a drop for another (see swapOptions). Returns the new exercise record. */
export async function swapInDrop(dropId: string, fromId: string, toId: string): Promise<Exercise | undefined> {
  const [drop, ex] = await Promise.all([storage.getDrop(dropId), ensureExercise(toId)])
  if (!drop || !ex) return
  await storage.putDrop({ ...drop, exerciseIds: drop.exerciseIds.map((id) => (id === fromId ? toId : id)) })
  return ex
}

export function daysAgo(t: number, now = Date.now()): string {
  const a = new Date(t)
  const b = new Date(now)
  const days = Math.round(
    (new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() - new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 86400000,
  )
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

/** Saves a treadmill session, already finished (no draft). It brews a potion but never counts for the tower or clears a drop. */
export async function saveCardio(cardio: { seconds: number; meters: number }): Promise<Session> {
  const now = Date.now()
  const s: Session = {
    id: newId(), presetId: '', kind: 'cardio', cardio, startedAt: now - cardio.seconds * 1000, date: now,
    finished: true, entries: [], updatedAt: now,
  }
  await storage.putSession(s)
  return s
}
