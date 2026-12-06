import { expect, it } from 'vitest'
import { isoDate, SEASON_WEEKS } from '../core/drops'
import { addWeeks } from '../core/tower'
import { MUSCLES, RARITIES, type Drop, type Muscle } from '../core/types'
import { BOSS_STAGE } from './balance'
import { deriveGame } from './team'

function syntheticDrops(seed: number, perWeek: number, skipped: readonly Muscle[]): Drop[] {
  let state = seed
  const rand = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
  const epoch = new Date(2026, 0, 5, 12).getTime()
  const drops: Drop[] = []
  let bag: Muscle[] = []
  for (let week = 0; week < SEASON_WEEKS; week++) {
    for (let day = 0; day < perWeek; day++) {
      const floor = [1, 1, 2][day]
      const rarity = RARITIES[floor + (rand() < 0.15 ? 1 : 0)]
      const offered: Muscle[] = []
      while (offered.length < (week >= 4 ? 4 : 3)) {
        // Keep Appendix A's shuffle and random draw order to match its training fixtures.
        if (!bag.length) bag = [...MUSCLES, MUSCLES[Math.floor(rand() * MUSCLES.length)]].sort(() => rand() - 0.5)
        const muscle = bag.pop()!
        if (!offered.includes(muscle)) offered.push(muscle)
      }
      const partial = offered.some((muscle) => skipped.includes(muscle))
      if (offered.some((muscle) => !skipped.includes(muscle))) {
        rand() // Preserve the reference stream's role draw. The game uses the drop ID instead.
        rand() // Preserve its style draw. These scenarios have no legendary drops.
      }
      const date = new Date(addWeeks(epoch, week))
      date.setDate(date.getDate() + day * 2)
      const at = date.getTime()
      drops.push({
        id: `balance-${seed}-${drops.length + 1}`, kind: 'scheduled', day: isoDate(at),
        openedAt: at, updatedAt: at, clearedAt: partial ? undefined : at,
        partial, rarity, muscles: offered, exerciseIds: [...offered], sets: 3,
      })
    }
  }
  return drops
}

it('meets the World 1 balance targets over eight synthetic training streams', () => {
  type Scenario = { label: string; perWeek: number; skipped: Muscle[]; minWins: number; maxWins: number; potions?: boolean }
  const base: Scenario[] = [
    { label: 'Chill', perWeek: 2, skipped: [], minWins: 0, maxWins: 0 },
    { label: 'Steady balanced', perWeek: 3, skipped: [], minWins: 7, maxWins: 8 },
    { label: 'Steady skipping legs', perWeek: 3, skipped: ['quads', 'hams'], minWins: 0, maxWins: 0 },
    { label: 'Steady skipping core and back', perWeek: 3, skipped: ['core', 'back'], minWins: 0, maxWins: 0 },
    { label: 'Steady skipping arms', perWeek: 3, skipped: ['biceps', 'triceps'], minWins: 0, maxWins: 0 },
  ]
  // A cardio potion before every battle: Chill may sneak up to 2 wins, but cardio never replaces a skipped group.
  const scenarios: Scenario[] = [...base, ...base.map((s) => ({
    ...s, label: `${s.label} + potions`, potions: true, maxWins: s.label === 'Chill' ? 2 : s.maxWins,
  }))]
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8]
  const results = scenarios.map(({ label, perWeek, skipped, potions }) => {
    const clears = seeds.map((seed) => {
      const drops = syntheticDrops(seed, perWeek, skipped)
      const cardioAt = potions ? drops.map((drop) => drop.openedAt - 60 * 60 * 1000) : []
      const game = deriveGame(drops, {}, drops.at(-1)!.updatedAt, cardioAt)
      const boss = game.battles.find((battle) => battle.world === 1 && battle.stage === BOSS_STAGE && battle.result.won)
      return boss ? drops.findIndex((drop) => drop.id === boss.dropId) + 1 : null
    })
    return { label, clears }
  })
  console.table(results.map(({ label, clears }) => ({ scenario: label,
    ...Object.fromEntries(seeds.map((seed, index) => [seed, clears[index] ?? '—'])),
  })))
  for (const [index, { label, clears }] of results.entries()) {
    const wins = clears.filter((clear) => clear != null).length
    expect(wins, label).toBeGreaterThanOrEqual(scenarios[index].minWins)
    expect(wins, label).toBeLessThanOrEqual(scenarios[index].maxWins)
  }
})
