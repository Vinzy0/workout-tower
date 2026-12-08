// Every record carries updatedAt so sync/import can merge by id (newest wins).
// Deletes are soft (`deleted: true`) so a delete also survives a merge.

export type SetEntry = { weight: number; reps: number } // weight in kg (per dumbbell / added BW)

export type Entry = { exerciseId: string; sets: SetEntry[]; done: boolean }

// dumbbell: weight per dumbbell ("kg each"). cable/barbell: total load ("kg").
// bodyweight: weight is added load ("BW" at 0, "+X" above).
export type Equipment = 'dumbbell' | 'cable' | 'barbell' | 'bodyweight'
export const EQUIPMENT: Equipment[] = ['dumbbell', 'cable', 'barbell', 'bodyweight']

export type Exercise = {
  id: string
  name: string
  emoji: string
  stepSize: number
  bodyweight: boolean // kept in sync with equipment === 'bodyweight'
  /** Missing on older records: derive with equipmentOf(). */
  equipment?: Equipment
  defaultWeight: number
  defaultReps: number
  defaultSets: number
  updatedAt: number
  deleted?: boolean
}

export type Preset = {
  id: string
  name: string
  exerciseIds: string[]
  updatedAt: number
  deleted?: boolean
}

export type Session = {
  id: string
  presetId: string
  date: number // started at, then finished at (ms)
  startedAt?: number // set when finished
  finished: boolean
  entries: Entry[]
  dropId?: string // present for drop sessions; presetId is '' for them
  kind?: 'cardio' // treadmill session: presetId '' and entries [], saved finished
  cardio?: { seconds: number; meters: number }
  updatedAt: number
  deleted?: boolean
}

export type GoalChange = { id: string; goal: number; at: number; updatedAt: number }

export type Unit = 'kg' | 'lb'

export type Profile = { name?: string; bio?: string; avatar?: string } // avatar: small JPEG data URL

export type Picker = 'bottom' | 'side' // where the workout screen's exercise list sits

export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hams' | 'core'
export const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hams', 'core']

export type Role = 'fighter' | 'mage' | 'tank' | 'healer'

export type Gear = 'dumbbells' | 'bench' | 'pulldown' | 'pullupBar' | 'dipStation' | 'abWheel'
export const GEAR: Gear[] = ['dumbbells', 'bench', 'pulldown', 'pullupBar', 'dipStation', 'abWheel']

export type Mode = 'chill' | 'steady' | 'grind' | 'hardcore' // goal 2 | 3 | 4 | 5
export const MODES: Mode[] = ['chill', 'steady', 'grind', 'hardcore']

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'
export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary']

export type Combo = 'upper-jackpot' | 'leg-day' | 'the-pump'

export type DropKind = 'scheduled' | 'summon' | 'focus'

export type Drop = {
  id: string
  kind: DropKind
  day: string // 'YYYY-MM-DD' local: the scheduled day, or the day it was summoned
  openedAt: number // crate opened (ms)
  muscles: Muscle[] // drawn order, length = exerciseIds.length
  exerciseIds: string[] // library ids, same order as muscles
  sets: number // target sets per exercise
  focus?: Muscle // focus drops only
  wild?: Muscle // what the bag's wildcard resolved to, if this drop drew it
  rarity: Rarity
  combo?: Combo
  golden?: boolean // absent on drops opened before Sprint 9
  sessionId?: string // set when the session is created
  clearedAt?: number // set at Finish when every exercise has >= 1 set
  partial?: boolean // finished but not every exercise logged
  prs?: string[] // exercise ids with a PR, set at Finish
  updatedAt: number
  deleted?: boolean
}

export type Settings = {
  id: 'settings'
  unit: Unit
  sound?: boolean
  picker?: Picker
  profile?: Profile
  gear?: Gear[] // owned gear; missing = GEAR (all owned)
  dropSeed?: string // 16 hex chars, created on first launch (storage.ensureDropSeed), synced
  notifyAt?: string // local HH:MM, defaults to 07:30
  reminders?: 'lots' | 'drops' // extra nudges (drop follow-ups, weekly pace, idle days); missing = lots
  widgetRegistered?: boolean // records the first successful Android widget registration
  chillNudgeHiddenUntil?: number // "Ready for Steady?" tile stays hidden until then (ms)
  team?: { picks?: Partial<Record<Role, string>>; order?: Role[] }
  endlessBest?: number
  bossRush?: Record<number, { beaten: number; at: number }>
  updatedAt: number
}

export type DataDump = {
  app: 'workout-tower'
  version: 1 | 2
  updatedAt: number
  exercises: Exercise[]
  presets: Preset[]
  sessions: Session[]
  goals: GoalChange[]
  drops?: Drop[] // missing in version 1 dumps
  settings: Settings | null
}

export const STEP_SIZES = [0.5, 1, 1.25, 2, 2.5, 5] as const
export const DEFAULT_GOAL = 2
