// App actions on top of the storage interface. No platform APIs here.
import { deriveBag, drawDrop, dropSize, finishDrop, isOpen, isoDate } from './core/drops'
import { LIBRARY } from './core/library'
import { computeTower } from './core/tower'
import type { Drop, DropKind, Entry, Exercise, Muscle, Preset, Session, SetEntry } from './core/types'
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

export function nextSet(sessions: Session[], ex: Exercise, entry: Entry): SetEntry {
  const last = lastSets(sessions, ex.id)
  const i = entry.sets.length
  return last?.[i] ?? entry.sets.at(-1) ?? { weight: ex.defaultWeight, reps: ex.defaultReps }
}

/** Starts a session from a preset. Wheels start at last session's values, else preset defaults. */
export async function startSession(presetId: string): Promise<string> {
  const draft = await storage.getDraft()
  if (draft) {
    if (draft.presetId === presetId) return draft.id
    await storage.deleteSession(draft.id)
  }
  const preset = await storage.getPreset(presetId)
  const sessions = await storage.listSessions()
  const entries: Entry[] = []
  for (const id of preset?.exerciseIds ?? []) {
    const ex = await storage.getExercise(id)
    if (!ex) continue
    const last = lastSets(sessions, id)
    // One set at a time: start with set 1 only (last time's set 1, else defaults). "Next set" adds more.
    const sets = [last?.[0] ?? { weight: ex.defaultWeight, reps: ex.defaultReps }]
    entries.push({ exerciseId: id, sets, done: false })
  }
  const s: Session = { id: newId(), presetId, date: Date.now(), finished: false, entries, updatedAt: Date.now() }
  await storage.putSession(s)
  return s.id
}

/** Draws a new drop from the bag and saves it (the crate is opened). Size follows the streak (PRD 2.2). */
export async function openDrop(kind: DropKind, focus?: Muscle): Promise<Drop> {
  const [drops, sessions, goals, settings] = await Promise.all([storage.listDrops(), storage.listSessions(), storage.listGoals(), storage.getSettings()])
  if (!settings.dropSeed) throw new Error('No drop seed yet')
  const now = Date.now()
  const { height } = computeTower(sessions.filter((s) => s.finished).map((s) => s.date), goals, now)
  const size = dropSize(height, !drops.some((d) => d.clearedAt != null || d.partial))
  const id = newId()
  const { muscles, exerciseIds, wild } = drawDrop(deriveBag(drops, settings.dropSeed), id, size.exercises, { gear: settings.gear, focus })
  const drop: Drop = { id, kind, day: isoDate(now), openedAt: now, muscles, exerciseIds, sets: size.sets, rarity: 'common', updatedAt: now }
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
  const sessions = await storage.listSessions()
  const entries: Entry[] = []
  for (const id of drop.exerciseIds) {
    const ex = await ensureExercise(id)
    if (ex) entries.push({ exerciseId: id, sets: [nextSet(sessions, ex, { exerciseId: id, sets: [], done: false })], done: false })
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

/** Finish: the session counts for the tower; a drop session also marks its drop cleared or partial. */
export async function finishSession(s: Session): Promise<void> {
  const now = Date.now()
  const done: Session = { ...s, finished: true, startedAt: s.date, date: now }
  await storage.putSession(done)
  const drop = s.dropId ? await storage.getDrop(s.dropId) : undefined
  if (drop && !drop.deleted) await storage.putDrop(finishDrop(drop, done, now))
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
