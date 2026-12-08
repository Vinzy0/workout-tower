import { libraryExercise, poolFor, type LibraryExercise } from './library'
import { COMBOS } from './muscles'
import { pick, rng, shuffle } from './rng'
import { performed } from './stats'
import { addWeeks, weekStart } from './tower'
import { GEAR, MUSCLES, RARITIES, type Combo, type Drop, type DropKind, type Gear, type Muscle, type Session } from './types'

/** Local 'YYYY-MM-DD'. */
export function isoDate(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The week's scheduled drop days ('YYYY-MM-DD', in order), with at least one rest day (PRD 2.3). */
export function scheduleFor(weekStart: number, goal: number, dropSeed: string): string[] {
  const order = shuffle([0, 1, 2, 3, 4, 5, 6], rng(`${dropSeed}|week|${isoDate(weekStart)}`))
  const days = order.slice(0, Math.max(0, Math.min(goal, 6)))
  const s = new Date(weekStart)
  return days.sort((a, b) => a - b).map((d) => isoDate(new Date(s.getFullYear(), s.getMonth(), s.getDate() + d).getTime()))
}

/** Exercises and target sets each for a drop opened at tower `height` (PRD 2.2). */
export function dropSize(height: number, isFirstDrop: boolean): { exercises: number; sets: number } {
  // About 10 hard sets per muscle a week at 5 drops once the streak is 8+ (4 muscles x 4 sets x 5 / 8 muscles).
  // Never above 4 muscles: the cooldown leaves only the other 4 for the next drop.
  if (height >= 8) return { exercises: 4, sets: 4 }
  if (height >= 4) return { exercises: 4, sets: 3 }
  return { exercises: 3, sets: isFirstDrop && height <= 1 ? 2 : 3 }
}

export const SEASON_WEEKS = 6

/** The season on a local calendar date, starting from the first live drop's week. */
export function seasonOf(drops: readonly Pick<Drop, 'openedAt' | 'deleted'>[], now: number) {
  let first = Infinity
  for (const drop of drops) if (!drop.deleted) first = Math.min(first, drop.openedAt)
  const epoch = weekStart(first === Infinity ? now : first)
  // The elapsed time between local Mondays can differ by an hour across DST.
  const weeks = Math.max(0, Math.round((weekStart(now) - epoch) / (7 * 86400000)))
  const index = Math.floor(weeks / SEASON_WEEKS)
  return { epoch, index, week: weeks % SEASON_WEEKS + 1, start: addWeeks(epoch, index * SEASON_WEEKS) }
}

/** A muscle's rotation, replayed under the current gear so each season can avoid the previous picks. */
export function rotationFor(muscle: Muscle, dropSeed: string, season: number, gear: Gear[] = GEAR): LibraryExercise[] {
  const pool = poolFor(muscle, gear)
  if (pool.length < 2) return pool
  const compounds = pool.filter((e) => e.compound)
  const isolations = pool.filter((e) => !e.compound)
  let previous: LibraryExercise[] = []
  for (let s = 0; s <= season; s++) {
    const rand = rng(`${dropSeed}|season|${s}|${muscle}`)
    const choose = (slot: LibraryExercise[]) => {
      const unused = slot.filter((e) => !previous.includes(e))
      return pick(unused.length ? unused : slot, rand)
    }
    const first = choose(compounds.length ? compounds : pool)
    const others = compounds.length && isolations.length ? isolations : pool.filter((e) => e !== first)
    previous = [first, choose(others)]
  }
  return previous
}

export function comboFor(muscles: readonly Muscle[]): Combo | undefined {
  return COMBOS.find((combo) => combo.muscles.every((m) => muscles.includes(m)))?.id
}

const roll100 = (seed: string) => Math.floor(rng(seed)() * 100)
export const isGolden = (dropId: string) => roll100(`${dropId}|golden`) < 5

type RarityHistory = Pick<Drop, 'id' | 'clearedAt' | 'rarity' | 'deleted' | 'partial'>
const WEEKLY_FLOORS = [1, 1, 2, 3, 4]
const EPIC = RARITIES.indexOf('epic')

/** The loot identity to store at open time (PRD 2.7). */
export function rarityFor(drop: Pick<Drop, 'id' | 'kind' | 'openedAt' | 'muscles'>, history: readonly RarityHistory[]) {
  const cleared = history.filter((d) =>
    d.id !== drop.id && !d.deleted && !d.partial && d.clearedAt != null && d.clearedAt <= drop.openedAt,
  )
  const start = weekStart(drop.openedAt)
  const clearedThisWeek = cleared.filter((d) => (d.clearedAt ?? 0) >= start).length
  const lastSix = cleared
    .sort((a, b) => (b.clearedAt ?? 0) - (a.clearedAt ?? 0) || b.id.localeCompare(a.id))
    .slice(0, 6)
  const pity = lastSix.length === 6 && lastSix.every((d) => RARITIES.indexOf(d.rarity) < EPIC)
  const golden = isGolden(drop.id)
  const combo = comboFor(drop.muscles)
  const weeklyFloor = WEEKLY_FLOORS[Math.min(clearedThisWeek, WEEKLY_FLOORS.length - 1)]
  const floor = pity || golden ? Math.max(weeklyFloor, EPIC) : weeklyFloor
  const roll = roll100(`${drop.id}|rarity`) + (drop.kind === 'scheduled' ? 5 : 0)
  const luck = roll >= 97 ? 2 : roll >= 82 ? 1 : 0
  const rarity = RARITIES[Math.min(floor + luck + (combo ? 1 : 0), RARITIES.length - 1)]
  return { rarity, combo, golden }
}

export type Slot = Muscle | 'wildcard'

/** Undrawn slots of the open bags (oldest bag first), the next bag index to open, and the previous cleared drop's muscles. */
export type Bag = { seed: string; next: number; slots: Slot[]; cooldown: Muscle[] }

/** Bag k: the 8 muscles plus a wildcard, seeded shuffle. */
export const bagOrder = (dropSeed: string, k: number) => shuffle<Slot>([...MUSCLES, 'wildcard'], rng(`${dropSeed}|bag|${k}`))

// Removes the first slot passing `ok`, opening fresh bags until one does. Callers make sure one will.
function take(bag: Bag, ok: (s: Slot) => boolean): Slot {
  for (;;) {
    const i = bag.slots.findIndex(ok)
    if (i >= 0) return bag.slots.splice(i, 1)[0]
    bag.slots.push(...bagOrder(bag.seed, bag.next++))
  }
}

type BagDrop = Pick<Drop, 'id' | 'muscles' | 'wild' | 'clearedAt' | 'deleted'>

/** The bag now: replays every cleared drop by clearedAt (never stored, so sync stays conflict-free). */
export function deriveBag(drops: BagDrop[], dropSeed: string): Bag {
  const bag: Bag = { seed: dropSeed, next: 0, slots: [], cooldown: [] }
  const cleared = drops
    .filter((d) => d.clearedAt != null && !d.deleted)
    .sort((a, b) => (a.clearedAt ?? 0) - (b.clearedAt ?? 0) || (a.id < b.id ? -1 : 1))
  for (const d of cleared) {
    // The wildcard pays only for `wild`; every other muscle takes its first regular slot, even after
    // history changes (deleted or merged clears), so a regular slot never spends the wildcard.
    for (const m of d.muscles) {
      if (m === d.wild) take(bag, (s) => s === 'wildcard')
      else if (MUSCLES.includes(m)) take(bag, (s) => s === m) // an unknown muscle (bad synced data) has no slot
    }
    bag.cooldown = d.muscles
  }
  return bag
}

/**
 * Deals `size` muscles from the bag and one exercise each (PRD 2.4). Pure: `bag` is not changed;
 * the returned `bag` is the state once this drop clears, and `wild` (store it on the drop) is what the wildcard became.
 */
export function drawDrop(bag: Bag, dropId: string, size: number, opts: { gear?: Gear[]; focus?: Muscle; season?: number } = {}) {
  const { gear = GEAR, focus, season = 0 } = opts
  const rotations = new Map(MUSCLES.map((m) => [m, rotationFor(m, bag.seed, season, gear)]))
  const b: Bag = { ...bag, slots: [...bag.slots] }
  const muscles: Muscle[] = []
  // Empty rotations are skipped like cooldown, so their muscles stay in the bag.
  const eligible = (m: Muscle) => !bag.cooldown.includes(m) && !muscles.includes(m) && !!rotations.get(m)?.length
  if (focus) {
    if (!eligible(focus)) throw new Error(`Focus muscle ${focus} is not eligible`)
    take(b, (s) => s === focus)
    muscles.push(focus)
  }
  let wild: Muscle | undefined
  // Some muscle is eligible, so a fresh bag always has a taker. Deals short only when gear leaves too few.
  // One wildcard per drop (a drop can cross into a bag with another): a second one is skipped and stays.
  while (muscles.length < size && MUSCLES.some(eligible)) {
    const s = take(b, (s) => (s === 'wildcard' ? !wild : eligible(s)))
    if (s !== 'wildcard') muscles.push(s)
    else muscles.push((wild = pick(MUSCLES.filter(eligible), rng(`${dropId}|wild`))))
  }
  const candidates = muscles.map((m) => rotations.get(m)!)
  const exercises = candidates.map((pool, i) => pick(pool, rng(`${dropId}|ex|${muscles[i]}`)))
  if (!exercises.some((e) => e.compound)) {
    const i = candidates.findIndex((pool) => pool.some((e) => e.compound))
    if (i >= 0) exercises[i] = pick(candidates[i].filter((e) => e.compound), rng(`${dropId}|ex|${muscles[i]}`))
  }
  return { muscles, exerciseIds: exercises.map((e) => e.id), wild, bag: { ...b, cooldown: muscles } }
}

// ---------- Drop UI state (Sprint 5) ----------

/** Opened and not finished (no clearedAt, not partial). Only one should exist at a time. */
export const isOpen = (d: Drop) => !d.deleted && d.clearedAt == null && !d.partial

/** Muscles the Focus sheet offers: eligible in the current bag, or in the next bag once this one has none left. */
export function focusOptions(bag: Bag, gear: Gear[] = GEAR): Muscle[] {
  const ok = (m: Muscle) => !bag.cooldown.includes(m) && poolFor(m, gear).length > 0
  const here = MUSCLES.filter((m) => bag.slots.includes(m) && ok(m))
  return here.length ? here : MUSCLES.filter(ok)
}

export type DropStatus =
  | { kind: 'open'; drop: Drop; bonus: boolean } // opened, not finished
  | { kind: 'waiting'; bonus: boolean } // today's scheduled drop, not opened yet
  | { kind: 'cleared'; next?: string } // cleared a drop today
  | { kind: 'next'; next?: string }

/**
 * What Home leads with (PRD section 3). `days` = scheduled days of this week and next ('YYYY-MM-DD'),
 * `goal` = this week's mode number. Scheduled drops past it are Bonus (PRD 2.2 rule 5).
 */
export function dropStatus(drops: Drop[], days: string[], goal: number, now: number, weekStartMs: number): DropStatus {
  const today = isoDate(now)
  const live = drops.filter((d) => !d.deleted)
  const clearedThisWeek = live.filter((d) => d.clearedAt != null && d.clearedAt >= weekStartMs && d.clearedAt <= now).length
  const bonus = clearedThisWeek >= goal
  // After a sync merge two drops can be open: show the newest.
  const open = live.filter(isOpen).sort((a, b) => b.openedAt - a.openedAt)[0]
  if (open) return { kind: 'open', drop: open, bonus: open.kind === 'scheduled' && bonus }
  if (days.includes(today) && !live.some((d) => d.kind === 'scheduled' && d.day === today)) return { kind: 'waiting', bonus }
  const next = days.find((d) => d > today)
  return live.some((d) => d.clearedAt != null && isoDate(d.clearedAt) === today) ? { kind: 'cleared', next } : { kind: 'next', next }
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** 'YYYY-MM-DD' -> 'Thursday'. */
export function weekdayOf(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return WEEKDAYS[new Date(y, m - 1, d).getDay()]
}

export const nextDropLine = (next?: string) => (next ? `Next drop ${weekdayOf(next)}` : 'No drop scheduled')

/** Local midnight that starts `day` ('YYYY-MM-DD'), or `days` later. */
export function dayStart(day: string, days = 0): number {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d + days).getTime()
}

/** '2d 4h 12m', '4h 12m 05s' or '12m 05s'. */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const [d, h, m, sec] = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60]
  const pad = (n: number) => String(n).padStart(2, '0')
  if (d) return `${d}d ${h}h ${pad(m)}m`
  if (h) return `${h}h ${pad(m)}m ${pad(sec)}s`
  return `${m}m ${pad(sec)}s`
}

/**
 * A cancelled drop of this kind to bring back as it was, so cancelling never re-rolls the loot.
 * Only until another drop clears (the bag moves on), and only while its exercises still fit your gear.
 */
export function cancelledDropFor(
  cancelled: readonly Drop[],
  live: readonly Drop[],
  kind: DropKind,
  opts: { focus?: Muscle; today: string; gear?: Gear[] },
): Drop | undefined {
  const { focus, today, gear = GEAR } = opts
  const lastClear = Math.max(0, ...live.map((d) => d.clearedAt ?? 0))
  const fits = (d: Drop) => d.muscles.every((m, i) => poolFor(m, gear).some((e) => e.id === d.exerciseIds[i]))
  return cancelled
    .filter((d) => d.deleted && d.clearedAt == null && !d.partial && d.kind === kind && d.focus === focus)
    .filter((d) => d.openedAt > lastClear && (kind !== 'scheduled' || d.day === today) && fits(d))
    .sort((a, b) => b.openedAt - a.openedAt)[0]
}

export function dropHeadline(s: DropStatus): string {
  if (s.kind === 'open' && s.drop.kind !== 'scheduled') return 'Drop summoned'
  if (s.kind === 'open' || s.kind === 'waiting') return s.bonus ? 'Bonus drop waiting' : 'Drop waiting'
  return s.kind === 'cleared' ? 'Drop cleared' : nextDropLine(s.next)
}

/**
 * How many of the drop's exercises were done, using `performed()` (exercises marked done, or every
 * exercise with sets if none were marked), since entries start pre-filled with one set (PRD 2.2 rule 4).
 */
export function dropOutcome(drop: Pick<Drop, 'exerciseIds'>, s: Session) {
  const did = new Set(performed(s).map((e) => e.exerciseId))
  const done = drop.exerciseIds.filter((id) => did.has(id)).length
  return { done, total: drop.exerciseIds.length, cleared: done === drop.exerciseIds.length }
}

/** The drop once its session is finished: cleared, or partial (counts for the tower, no loot). */
export function finishDrop(drop: Drop, s: Session, now: number): Drop {
  return dropOutcome(drop, s).cleared ? { ...drop, clearedAt: now } : { ...drop, partial: true }
}

export const REOPEN_MS = 60 * 60 * 1000

/**
 * The finished workout you can still put back in progress, if any: the latest lifting workout,
 * finished under an hour ago, or a drop ended early in the last day. A workout in progress blocks it
 * only once something in it is done; an untouched one is replaced.
 */
export function reopenable<S extends Pick<Session, 'id' | 'date' | 'finished' | 'deleted' | 'kind' | 'dropId'> & { entries?: Pick<Session['entries'][number], 'done'>[] }>(
  sessions: readonly S[],
  drops: readonly Pick<Drop, 'id' | 'partial' | 'deleted' | 'clearedAt'>[],
  now: number,
): S | undefined {
  if (sessions.some((s) => !s.finished && !s.deleted && s.entries?.some((e) => e.done))) return
  const last = sessions.filter((s) => s.finished && !s.deleted && s.kind !== 'cardio').sort((a, b) => b.date - a.date)[0]
  if (!last || last.date > now) return
  if (now - last.date < REOPEN_MS) return last
  const drop = last.dropId ? drops.find((d) => d.id === last.dropId && !d.deleted) : undefined
  return drop?.partial && now - last.date < 24 * REOPEN_MS ? last : undefined
}

/** What a drop exercise can be swapped for: the same muscle, your gear, not already in the drop. */
export function swapOptions(exerciseId: string, dropExerciseIds: readonly string[], gear: Gear[] = GEAR): LibraryExercise[] {
  const lib = libraryExercise(exerciseId)
  return lib ? poolFor(lib.muscle, gear).filter((e) => !dropExerciseIds.includes(e.id)) : []
}

export function outcomeLine({ done, total, cleared }: { done: number; total: number; cleared: boolean }): string {
  return cleared ? 'Drop cleared' : `${done}/${total} cleared. Finish all ${total} next time for loot.`
}
