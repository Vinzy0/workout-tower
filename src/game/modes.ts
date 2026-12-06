import { SEASON_WEEKS } from '../core/drops'
import { addWeeks } from '../core/tower'
import type { Drop, Settings } from '../core/types'
import { BOSS_STAGE, RARITY_MULT, WORLDS } from './balance'
import { enemyFor, enemyStats, simulate, type BattleResult, type CombatCard, type Enemy } from './battle'
import type { Card } from './cards'
import { bossRushPull, deriveGame, type GameSettings, type GameState, type OwnedCard } from './team'

export { bossRushPull }

const effectiveEnemy = (enemy: Enemy): Enemy => ({ ...enemy, ...enemyStats(enemy, enemy.twist) })

export type EndlessFloor = {
  floor: number
  world: number
  stage: number
  twistWorld: number
  enemy: Enemy
  result: BattleResult
}

export type EndlessResult = {
  /** Highest floor cleared (0 if defeated on floor 1). */
  floor: number
  /** Floor where the first loss occurred (undefined only if maxFloors was reached). */
  failedFloor?: number
  floors: EndlessFloor[]
  finalBattle: EndlessFloor
}

/** Enemy at global stage g = floor with the twist of world ((floor - 1) // 10) % 7 + 1 (PRD 2.14). */
export function endlessFloorEnemy(floor: number) {
  const world = Math.floor((floor - 1) / BOSS_STAGE) + 1
  const stage = ((floor - 1) % BOSS_STAGE) + 1
  const twistWorld = Math.floor((floor - 1) / BOSS_STAGE) % WORLDS.length + 1
  const baseEnemy = enemyFor(world, stage)
  return { floor, world, stage, twistWorld, baseEnemy, enemy: effectiveEnemy(baseEnemy) }
}

/** Deterministic Endless Climb from floor 1 until the first loss (PRD 2.14). */
export function endlessClimb(lineup: readonly CombatCard[], maxFloors = 10_000): EndlessResult {
  const floors: EndlessFloor[] = []
  for (let floor = 1; floor <= maxFloors; floor++) {
    const { world, stage, twistWorld, baseEnemy, enemy } = endlessFloorEnemy(floor)
    const result = simulate(lineup, baseEnemy, baseEnemy.twist, false)
    const entry: EndlessFloor = { floor, world, stage, twistWorld, enemy, result }
    floors.push(entry)
    if (!result.won) {
      return { floor: floor - 1, failedFloor: floor, floors, finalBattle: entry }
    }
  }
  return { floor: maxFloors, floors, finalBattle: floors[floors.length - 1] }
}

export type BossRushBattle = {
  world: number
  stage: number
  enemy: Enemy
  result: BattleResult
}

export type BossRushResult = {
  beaten: number
  total: number
  battles: BossRushBattle[]
  pulls: Card[]
}

/**
 * Boss Rush is available once per season during its 6th week, after at least 1 cleared drop that week,
 * provided at least 1 boss has been beaten in Campaign and it has not yet been run this season (PRD 2.14).
 */
export function isBossRushAvailable(
  drops: readonly Drop[],
  settings: Pick<Settings, 'bossRush'>,
  game: Pick<GameState, 'season' | 'beatenBosses'>,
  now: number,
): boolean {
  if (game.season.week !== SEASON_WEEKS) return false
  if (game.beatenBosses <= 0) return false
  if (settings.bossRush?.[game.season.index] != null) return false
  const week6Start = addWeeks(game.season.start, SEASON_WEEKS - 1)
  return drops.some(
    (drop) => !drop.deleted && !drop.partial && drop.clearedAt != null && drop.clearedAt >= week6Start && drop.clearedAt <= now,
  )
}

/** Fights every beaten world boss in order with full HP, stopping at the first loss (PRD 2.14). */
export function bossRush(
  lineup: readonly CombatCard[],
  beatenBosses: number,
  dropSeed: string,
  season: number,
): BossRushResult {
  const battles: BossRushBattle[] = []
  let beaten = 0
  for (let world = 1; world <= beatenBosses; world++) {
    const baseEnemy = enemyFor(world, BOSS_STAGE)
    const result = simulate(lineup, baseEnemy, baseEnemy.twist, false)
    battles.push({ world, stage: BOSS_STAGE, enemy: effectiveEnemy(baseEnemy), result })
    if (result.won) beaten++
    else break
  }
  const pulls = Array.from({ length: beaten }, (_, i) => bossRushPull(dropSeed, season, i))
  return { beaten, total: beatenBosses, battles, pulls }
}

function comparePullQuality(a: OwnedCard, b: OwnedCard): number {
  return RARITY_MULT[a.rarity] - RARITY_MULT[b.rarity]
    || a.era - b.era
    || a.stars - b.stars
}

/** Derives v3 Season Recap stats ("best pull" and "world reached") for a completed season. */
export function seasonGameRecap(
  epoch: number,
  season: number,
  drops: readonly Drop[],
  settings: GameSettings,
  cardioAt: readonly number[] = [],
) {
  const start = addWeeks(epoch, season * SEASON_WEEKS)
  const end = addWeeks(start, SEASON_WEEKS)
  const game = deriveGame(drops, settings, end - 1, cardioAt)
  const seasonPulls = game.pulls.filter((pull) => pull.at >= start && pull.at < end)
  let bestPull: OwnedCard | undefined
  for (const pull of seasonPulls) {
    if (!bestPull || comparePullQuality(pull.card, bestPull) >= 0) {
      bestPull = pull.card
    }
  }
  const bestPullLabel = bestPull ? `${bestPull.name} · ${bestPull.rarity}` : '—'
  const worldLabel = game.victoryLap
    ? `World ${game.world} cleared`
    : `World ${game.world} · stage ${game.world}-${game.stage}`
  return {
    bestPull,
    bestPullLabel,
    world: game.world,
    stage: game.stage,
    victoryLap: game.victoryLap,
    worldLabel,
  }
}
