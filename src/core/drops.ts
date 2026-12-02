import { poolFor } from './library'
import { pick, rng, shuffle } from './rng'
import { GEAR, MUSCLES, type Drop, type Gear, type Muscle } from './types'

/** Local 'YYYY-MM-DD'. */
export function isoDate(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The week's scheduled drop days ('YYYY-MM-DD', in order): `goal` days, no two adjacent while goal <= 4 (PRD 2.3). */
export function scheduleFor(weekStart: number, goal: number, dropSeed: string): string[] {
  const order = shuffle([0, 1, 2, 3, 4, 5, 6], rng(`${dropSeed}|week|${isoDate(weekStart)}`))
  let days: number[] = []
  for (const d of order) if (days.length < goal && !days.some((x) => Math.abs(x - d) === 1)) days.push(d)
  // The greedy walk can stall at 3; Mon/Wed/Fri/Sun is the only 4 days with no two adjacent.
  if (goal === 4 && days.length < 4) days = [0, 2, 4, 6]
  for (const d of order) if (days.length < goal && !days.includes(d)) days.push(d)
  const s = new Date(weekStart)
  return days.sort((a, b) => a - b).map((d) => isoDate(new Date(s.getFullYear(), s.getMonth(), s.getDate() + d).getTime()))
}

/** Exercises and target sets each for a drop opened at tower `height` (PRD 2.2). */
export function dropSize(height: number, isFirstDrop: boolean): { exercises: number; sets: number } {
  if (height >= 8) return { exercises: 4, sets: 3 }
  if (height >= 4) return { exercises: 3, sets: 3 }
  return { exercises: 3, sets: isFirstDrop && height <= 1 ? 1 : 2 }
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
export function drawDrop(bag: Bag, dropId: string, size: number, opts: { gear?: Gear[]; focus?: Muscle } = {}) {
  const { gear = GEAR, focus } = opts
  const b: Bag = { ...bag, slots: [...bag.slots] }
  const muscles: Muscle[] = []
  // A muscle with no pool exercise for the owned gear is skipped like cooldown and stays in the bag.
  const eligible = (m: Muscle) => !bag.cooldown.includes(m) && !muscles.includes(m) && poolFor(m, gear).length > 0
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
  const exercises = muscles.map((m) => pick(poolFor(m, gear), rng(`${dropId}|ex|${m}`)))
  if (!exercises.some((e) => e.compound)) {
    const i = muscles.findIndex((m) => poolFor(m, gear).some((e) => e.compound))
    if (i >= 0) exercises[i] = pick(poolFor(muscles[i], gear).filter((e) => e.compound), rng(`${dropId}|ex|${muscles[i]}`))
  }
  return { muscles, exerciseIds: exercises.map((e) => e.id), wild, bag: { ...b, cooldown: muscles } }
}
