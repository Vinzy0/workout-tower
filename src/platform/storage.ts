// Web storage: IndexedDB via Dexie. Local data is always the source of truth.
// Capacitor keeps working with this (IndexedDB exists in the WebView); see NATIVE_MIGRATION.md.
import Dexie, { type Table } from 'dexie'
import { finishDrop } from '../core/drops'
import { mergeDumps } from '../core/merge'
import { PROGRESS_PHOTO_PREFIX } from '../core/progressPhotos'
import { workoutProgress } from '../core/progression'
import { goalAt, nextMonday } from '../core/tower'
import type { DataDump, Drop, Exercise, GoalChange, Preset, Session, Settings } from '../core/types'

type Kv = { id: string; value: unknown }
type Photo = { id: string; data: string } // session ID or progress month ID, with a JPEG data URL

class Db extends Dexie {
  exercises!: Table<Exercise, string>
  presets!: Table<Preset, string>
  sessions!: Table<Session, string>
  goals!: Table<GoalChange, string>
  settings!: Table<Settings, string>
  kv!: Table<Kv, string> // device-local state that is never synced (sync status, last-seen tower)
  photos!: Table<Photo, string> // device-only (too big for the Drive JSON)
  thumbs!: Table<Photo, string> // small square versions for the calendar and progress grid
  drops!: Table<Drop, string>

  constructor() {
    super('workout-tower')
    this.version(1).stores({
      exercises: 'id',
      presets: 'id',
      sessions: 'id, date',
      goals: 'id, at',
      settings: 'id',
      kv: 'id',
    })
    this.version(2).stores({ photos: 'id', thumbs: 'id' })
    this.version(3).stores({ drops: 'id, day, clearedAt' })
  }
}

const db = new Db()
const now = () => Date.now()
const alive = <T extends { deleted?: boolean }>(xs: T[]) => xs.filter((x) => !x.deleted)

// Settings forms and imports can hold snapshots from before the first registration.
async function saveSettings(s: Settings) {
  const registered = (await db.settings.get('settings'))?.widgetRegistered
  return db.settings.put(registered ? { ...s, widgetRegistered: true } : s)
}

export const newId = () => crypto.randomUUID()

export const storage = {
  // Exercises
  listExercises: async () => alive(await db.exercises.toArray()),
  getExercise: (id: string) => db.exercises.get(id),
  putExercise: (e: Exercise) => db.exercises.put({ ...e, updatedAt: now() }),

  // Presets
  listPresets: async () => alive(await db.presets.toArray()).sort((a, b) => a.name.localeCompare(b.name)),
  getPreset: (id: string) => db.presets.get(id),
  putPreset: (p: Preset) => db.presets.put({ ...p, updatedAt: now() }),
  deletePreset: (id: string) => db.presets.update(id, { deleted: true, updatedAt: now() }),

  // Sessions
  listSessions: async () => alive(await db.sessions.orderBy('date').toArray()),
  getSession: (id: string) => db.sessions.get(id),
  putSession: (s: Session) => db.sessions.put({ ...s, updatedAt: now() }),
  putDraftSession: (s: Session) =>
    db.transaction('rw', db.sessions, async () => {
      const current = await storage.getSession(s.id)
      if (!current || current.deleted || current.finished) return
      await storage.putSession({ ...s, finished: false })
    }),
  putFinishedSession: (s: Session) =>
    db.transaction('rw', db.sessions, db.drops, async () => {
      const current = await storage.getSession(s.id)
      if (!current || current.deleted || current.finished) return
      const progress = workoutProgress(s, await storage.listSessions())
      await storage.putSession(s)
      const drop = s.dropId ? await storage.getDrop(s.dropId) : undefined
      if (drop && !drop.deleted) {
        const prs = progress.filter((p) => p.kind === 'pr').map((p) => p.exerciseId)
        const finishedDrop = finishDrop(drop, s, s.date)
        await storage.putDrop({ ...finishedDrop, prs })
        return finishedDrop.clearedAt === s.date
      }
    }),
  deleteSession: async (id: string) => {
    const s = await db.sessions.get(id)
    await db.sessions.update(id, { deleted: true, updatedAt: now() })
    if (s?.dropId) await storage.deleteDrop(s.dropId)
    await db.photos.delete(id)
    await db.thumbs.delete(id)
  },
  getDraft: async () => alive(await db.sessions.toArray()).find((s) => !s.finished),

  // Drops
  listDrops: async () => alive(await db.drops.orderBy('day').toArray()),
  listClearedDrops: async () => alive(await db.drops.where('clearedAt').aboveOrEqual(0).toArray()),
  /** Soft-deleted drops that never finished (cancelled or discarded). */
  listCancelledDrops: async () => (await db.drops.toArray()).filter((d) => d.deleted && d.clearedAt == null && !d.partial),
  getDrop: (id: string) => db.drops.get(id),
  putDrop: (d: Drop) => db.drops.put({ ...d, updatedAt: now() }),
  deleteDrop: (id: string) => db.drops.update(id, { deleted: true, updatedAt: now() }),

  // Workout and progress photos (one per session or month)
  getPhoto: async (id: string) => (await db.photos.get(id))?.data,
  listThumbs: async () => new Map((await db.thumbs.toArray()).map((t) => [t.id, t.data])),
  listProgressThumbs: async () =>
    new Map((await db.thumbs.where('id').startsWith(PROGRESS_PHOTO_PREFIX).toArray()).map((t) => [t.id, t.data])),
  putPhoto: (id: string, full: string, thumb: string, { replace = true } = {}) =>
    db.transaction('rw', db.photos, db.thumbs, async () => {
      if (!replace && (await db.photos.get(id))) return
      await db.photos.put({ id, data: full })
      await db.thumbs.put({ id, data: thumb })
    }),
  deletePhoto: (id: string) =>
    db.transaction('rw', db.photos, db.thumbs, async () => {
      const [photo, thumb] = await Promise.all([db.photos.get(id), db.thumbs.get(id)])
      await Promise.all([db.photos.delete(id), db.thumbs.delete(id)])
      if (photo && thumb) return { full: photo.data, thumb: thumb.data }
    }),
  listPhotos: () => db.photos.toArray(),
  hasPhoto: async (id: string) => !!(await db.thumbs.get(id)),

  /** Deletes the whole local database (workouts, photos, profile, everything). */
  wipeAll: async () => {
    db.close()
    await Dexie.delete('workout-tower')
  },

  // Weekly goal history
  listGoals: () => db.goals.orderBy('at').toArray(),
  /** Mode changes apply from next Monday (goalAt ignores future changes; with no earlier change this one applies now). */
  setGoal: (goal: number) => db.goals.put({ id: newId(), goal, at: nextMonday(now()), updatedAt: now() }),
  /** Run on every launch: a goal below 2 (pre-modes) becomes Chill from next Monday. True when it migrated. */
  migrateGoal: async () => {
    const goals = await db.goals.toArray()
    if (goals.length === 0 || goalAt(goals, nextMonday(now())) >= 2) return false
    await storage.setGoal(2)
    return true
  },

  // Settings
  getSettings: async (): Promise<Settings> =>
    (await db.settings.get('settings')) ?? { id: 'settings', unit: 'kg', updatedAt: 0 },
  putSettings: (s: Settings) => db.transaction('rw', db.settings, () => saveSettings({ ...s, updatedAt: now() })),
  markWidgetRegistered: () =>
    db.transaction('rw', db.settings, async () => {
      const s = await storage.getSettings()
      // Keep the settings timestamp so widget registration cannot outrank a backup.
      if (!s.widgetRegistered) await db.settings.put({ ...s, widgetRegistered: true })
    }),
  /** Run on every launch. A brand-new settings record keeps updatedAt 0, so restored or synced settings still win. */
  ensureDropSeed: () =>
    db.transaction('rw', db.settings, async () => {
      const s = await db.settings.get('settings')
      if (s?.dropSeed) return
      const dropSeed = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
      await db.settings.put(s ? { ...s, dropSeed, updatedAt: now() } : { id: 'settings', unit: 'kg', dropSeed, updatedAt: 0 })
    }),

  // Device-local key/value
  getKv: async <T>(id: string): Promise<T | undefined> => (await db.kv.get(id))?.value as T | undefined,
  setKv: (id: string, value: unknown) => db.kv.put({ id, value }),

  // Full export / import (manual backup + Drive file)
  async exportAll(): Promise<DataDump> {
    const [exercises, presets, sessions, goals, drops, settings] = await Promise.all([
      db.exercises.toArray(),
      db.presets.toArray(),
      db.sessions.toArray(),
      db.goals.toArray(),
      db.drops.toArray(),
      db.settings.get('settings'),
    ])
    const all = [...exercises, ...presets, ...sessions, ...goals, ...drops, ...(settings ? [settings] : [])]
    const updatedAt = Math.max(0, ...all.map((r) => r.updatedAt))
    return { app: 'workout-tower', version: 2, updatedAt, exercises, presets, sessions, goals, drops, settings: settings ?? null }
  },

  /** Merges `incoming` into local data by id + updatedAt. Nothing local is lost. */
  async importMerge(incoming: DataDump) {
    const merged = mergeDumps(await storage.exportAll(), incoming)
    await db.transaction('rw', [db.exercises, db.presets, db.sessions, db.goals, db.drops, db.settings], async () => {
      await db.exercises.bulkPut(merged.exercises)
      await db.presets.bulkPut(merged.presets)
      await db.sessions.bulkPut(merged.sessions)
      await db.goals.bulkPut(merged.goals)
      await db.drops.bulkPut(merged.drops ?? [])
      if (merged.settings) await saveSettings(merged.settings)
    })
  },
}
