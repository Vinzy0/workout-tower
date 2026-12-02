import { describe, expect, it } from 'vitest'
import { isoDate } from '../core/drops'
import { pick, rng } from '../core/rng'
import { addWeeks } from '../core/tower'
import { RARITIES, type Drop, type Muscle, type Rarity } from '../core/types'
import { BOSS_STAGE, DEFAULT_ORDER, ENEMY_STATS, TWISTS, WORLDS } from './balance'
import { bossRush, bossRushPull, endlessClimb, endlessFloorEnemy, isBossRushAvailable, seasonGameRecap } from './modes'
import { deriveGame } from './team'

const EPOCH = new Date(2026, 0, 5).getTime() // Monday
const DAY = 86_400_000
const SEED = '0123456789abcdef'
const WEEK6 = addWeeks(EPOCH, 5)
const SEASON_TWO = addWeeks(EPOCH, 6)
const SEASON_TWO_WEEK6 = addWeeks(SEASON_TWO, 5)

function clear(id: string, muscles: Muscle[], rarity: Rarity = 'common', at = EPOCH): Drop {
  return {
    id, muscles, rarity, kind: 'summon', day: isoDate(at), openedAt: at, updatedAt: at,
    clearedAt: at, exerciseIds: [...muscles], sets: 3,
  }
}

const GROUPS: Muscle[][] = [
  ['core', 'biceps', 'chest', 'quads'],
  ['back', 'triceps', 'shoulders', 'hams'],
]

function dropsThroughWorld1Boss(count = 12): Drop[] {
  return Array.from({ length: count }, (_, i) =>
    clear(`w1-${i + 1}`, GROUPS[i % 2], 'legendary', EPOCH + i * DAY),
  )
}

describe('endlessClimb', () => {
  it('maps floor f to global stage g = f and twist of world ((f - 1) // 10) % 7 + 1', () => {
    const cases: [floor: number, twistWorld: number, boss: boolean, suffix?: string][] = [
      [1, 1, false],
      [10, 1, true],
      [11, 2, false],
      [20, 2, true],
      [21, 3, false],
      [31, 4, false],
      [41, 5, false],
      [51, 6, false],
      [61, 7, false],
      [70, 7, true],
      [71, 1, false, ' II'],
      [80, 1, true, ' II'],
      [81, 2, false, ' II'],
      [141, 1, false, ' III'],
    ]
    for (const [floor, twistWorld, boss, suffix = ''] of cases) {
      const info = endlessFloorEnemy(floor)
      const expectedWorld = WORLDS[twistWorld - 1]
      expect(info.twistWorld).toBe(twistWorld)
      expect(info.baseEnemy.twist).toBe(expectedWorld.twist)
      expect(info.baseEnemy.boss).toBe(boss)
      expect(info.baseEnemy.name).toBe((boss ? expectedWorld.boss : expectedWorld.enemy) + suffix)
      expect(info.baseEnemy.maxHp).toBe(ENEMY_STATS.baseHp + ENEMY_STATS.hpPerStage * floor)
      expect(info.baseEnemy.atk).toBe(ENEMY_STATS.baseAtk + ENEMY_STATS.atkPerStage * floor)
      expect(info.baseEnemy.def).toBe(ENEMY_STATS.defPerStage * floor)
      if (expectedWorld.twist === 'heavy') {
        expect(info.enemy.atk).toBeCloseTo(info.baseEnemy.atk * TWISTS.heavy.atk)
        expect(info.enemy.maxHp).toBeCloseTo(info.baseEnemy.maxHp * TWISTS.heavy.hp)
      }
    }
  })

  it('is deterministic and stops at the first loss', () => {
    const starterTeam = deriveGame([], { dropSeed: SEED }, EPOCH).lineup
    const starterRun = endlessClimb(starterTeam)
    expect(starterRun.floor).toBe(0)
    expect(starterRun.failedFloor).toBe(1)
    expect(starterRun.floors).toHaveLength(1)
    expect(starterRun.finalBattle.result.won).toBe(false)

    const trainedTeam = deriveGame(dropsThroughWorld1Boss(14), { dropSeed: SEED }, EPOCH + 14 * DAY).lineup
    const first = endlessClimb(trainedTeam)
    const second = endlessClimb(trainedTeam)
    expect(first).toEqual(second)
    expect(first.floor).toBeGreaterThanOrEqual(10)
    expect(first.failedFloor).toBe(first.floor + 1)
    expect(first.floors).toHaveLength(first.floor + 1)
    expect(first.floors.slice(0, -1).every((f) => f.result.won)).toBe(true)
    expect(first.finalBattle.result.won).toBe(false)
  })
})

describe('bossRush availability and run', () => {
  it('is available only in week 6 after at least 1 cleared drop that week, with a beaten boss, once per season', () => {
    const w1Drops = dropsThroughWorld1Boss(12)
    const week6Clear = clear('w1-wk6', GROUPS[0], 'rare', WEEK6 + DAY)
    const week6Partial: Drop = {
      ...clear('w1-wk6-partial', GROUPS[0], 'rare', WEEK6 + DAY),
      clearedAt: undefined,
      partial: true,
    }

    // Week 2 (not week 6): unavailable even after beating World 1 boss.
    const wk2Game = deriveGame(w1Drops, { dropSeed: SEED }, EPOCH + 12 * DAY)
    expect(wk2Game.beatenBosses).toBe(1)
    expect(isBossRushAvailable(w1Drops, {}, wk2Game, EPOCH + 12 * DAY)).toBe(false)

    // Week 6 with no drop cleared during week 6: unavailable.
    const wk6NoClear = deriveGame(w1Drops, { dropSeed: SEED }, WEEK6 + DAY)
    expect(wk6NoClear.season.week).toBe(6)
    expect(isBossRushAvailable(w1Drops, {}, wk6NoClear, WEEK6 + DAY)).toBe(false)

    // Week 6 with only a partial drop that week: unavailable.
    const wk6PartialGame = deriveGame([...w1Drops, week6Partial], { dropSeed: SEED }, WEEK6 + DAY)
    expect(isBossRushAvailable([...w1Drops, week6Partial], {}, wk6PartialGame, WEEK6 + DAY)).toBe(false)

    // Week 6 with only a deleted cleared drop that week: unavailable.
    const week6Deleted: Drop = { ...week6Clear, id: 'w1-wk6-deleted', deleted: true }
    const wk6DeletedGame = deriveGame([...w1Drops, week6Deleted], { dropSeed: SEED }, WEEK6 + DAY)
    expect(isBossRushAvailable([...w1Drops, week6Deleted], {}, wk6DeletedGame, WEEK6 + DAY)).toBe(false)

    // Week 6 with cleared drop but 0 bosses beaten: unavailable.
    const noBossDrops = [clear('first', ['core'], 'common', EPOCH), week6Clear]
    const noBossGame = deriveGame(noBossDrops, { dropSeed: SEED }, WEEK6 + DAY)
    expect(noBossGame.beatenBosses).toBe(0)
    expect(isBossRushAvailable(noBossDrops, {}, noBossGame, WEEK6 + DAY)).toBe(false)

    // Week 6 with beaten boss + cleared drop that week + not yet run: available!
    const readyDrops = [...w1Drops, week6Clear]
    const readyGame = deriveGame(readyDrops, { dropSeed: SEED }, WEEK6 + DAY)
    expect(isBossRushAvailable(readyDrops, {}, readyGame, WEEK6 + DAY)).toBe(true)

    // Once run in season 0 (even with 0 beaten): unavailable for the rest of season 0.
    expect(isBossRushAvailable(readyDrops, { bossRush: { 0: { beaten: 0, at: WEEK6 + DAY } } }, readyGame, WEEK6 + 2 * DAY)).toBe(false)
    const usedSettings = { dropSeed: SEED, bossRush: { 0: { beaten: 1, at: WEEK6 + DAY } } }
    expect(isBossRushAvailable(readyDrops, usedSettings, readyGame, WEEK6 + 2 * DAY)).toBe(false)

    // Season 2 week 6 with a cleared drop in that week: available again!
    const s2Week6Clear = clear('s2-wk6', GROUPS[1], 'rare', SEASON_TWO_WEEK6 + DAY)
    const s2Drops = [...readyDrops, s2Week6Clear]
    const s2Game = deriveGame(s2Drops, usedSettings, SEASON_TWO_WEEK6 + DAY)
    expect(s2Game.season).toMatchObject({ index: 1, week: 6 })
    expect(isBossRushAvailable(s2Drops, usedSettings, s2Game, SEASON_TWO_WEEK6 + DAY)).toBe(true)
  })

  it('fights beaten bosses in order with full HP, stops at first loss, and grants seeded >= rare pulls', () => {
    // Build a team that beats World 1 boss (g=10) easily, then check rushing 3 bosses (g=10, 20, 30) stops at first loss.
    const w1Game = deriveGame(dropsThroughWorld1Boss(12), { dropSeed: SEED }, EPOCH + 12 * DAY)
    const rush = bossRush(w1Game.lineup, 3, SEED, 0)
    expect(rush.total).toBe(3)
    expect(rush.battles[0]).toMatchObject({ world: 1, stage: BOSS_STAGE, enemy: { name: 'Skeleton King', boss: true } })
    expect(rush.battles[0].result.won).toBe(true)
    expect(rush.battles[1]).toMatchObject({ world: 2, stage: BOSS_STAGE, enemy: { name: 'Orc Warlord', boss: true } })
    // Verify second boss starts with full HP on the front tank (damage + hpAfter === maxHp).
    const b2FirstEnemyHit = rush.battles[1].result.turns[0].actions.find(
      (a) => a.kind === 'damage' && a.actor === 'enemy',
    )
    expect(b2FirstEnemyHit).toBeDefined()
    if (b2FirstEnemyHit && b2FirstEnemyHit.kind === 'damage') {
      const target = w1Game.lineup.find((c) => c.id === b2FirstEnemyHit.target)!
      expect(b2FirstEnemyHit.hpAfter + b2FirstEnemyHit.amount).toBeCloseTo(target.maxHp)
    }
    // Stops immediately at the first loss without fighting later bosses.
    const firstLossIdx = rush.battles.findIndex((b) => !b.result.won)
    expect(firstLossIdx).toBeGreaterThan(0)
    expect(rush.battles).toHaveLength(firstLossIdx + 1)
    expect(rush.beaten).toBe(firstLossIdx)
    expect(rush.pulls).toHaveLength(rush.beaten)

    // Every boss rush pull across 200 seeds uses dropSeed|rush|season|i for role and is always >= rare.
    const rareIdx = RARITIES.indexOf('rare')
    const raritiesSeen = new Set<Rarity>()
    for (let i = 0; i < 200; i++) {
      const card = bossRushPull(SEED, 2, i)
      const expectedRole = pick(DEFAULT_ORDER, rng(`${SEED}|rush|2|${i}`))
      expect(card.role).toBe(expectedRole)
      expect(RARITIES.indexOf(card.rarity)).toBeGreaterThanOrEqual(rareIdx)
      expect(bossRushPull(SEED, 2, i)).toEqual(card)
      raritiesSeen.add(card.rarity)
    }
    expect(raritiesSeen.has('rare')).toBe(true)
    expect(raritiesSeen.has('epic')).toBe(true)
    expect(raritiesSeen.has('legendary')).toBe(true)
  })

  it('derives Boss Rush pulls into owned cards, stars, eras, and bonus levels via deriveGame', () => {
    const w1Drops = dropsThroughWorld1Boss(12)
    const week6Clear = clear('wk6', GROUPS[0], 'common', WEEK6 + DAY)
    const drops = [...w1Drops, week6Clear]
    const rushAt = WEEK6 + 2 * DAY
    const expectedPull = bossRushPull(SEED, 0, 0)

    const before = deriveGame(drops, { dropSeed: SEED }, rushAt)
    const beforeCard = before.owned.find((c) => c.id === expectedPull.id)
    const after = deriveGame(drops, { dropSeed: SEED, bossRush: { 0: { beaten: 1, at: rushAt } } }, rushAt)
    const afterCard = after.owned.find((c) => c.id === expectedPull.id)

    expect(afterCard).toBeDefined()
    expect(afterCard!.stars).toBe(Math.min(5, (beforeCard?.stars ?? 0) + 1))
    expect(after.pulls.some((p) => p.source === 'boss-rush' && p.card.id === expectedPull.id)).toBe(true)

    // Before the rush timestamp, the rush pull is not yet present.
    const earlier = deriveGame(drops, { dropSeed: SEED, bossRush: { 0: { beaten: 1, at: rushAt } } }, rushAt - 1)
    expect(earlier.pulls.some((p) => p.source === 'boss-rush')).toBe(false)

    // A Season 2 Boss Rush pull raises the card's era to World 2.
    const s2Pull = bossRushPull(SEED, 1, 0)
    const s2RushAt = SEASON_TWO_WEEK6 + DAY
    const inSeason2 = deriveGame(
      drops,
      { dropSeed: SEED, bossRush: { 0: { beaten: 1, at: rushAt }, 1: { beaten: 1, at: s2RushAt } } },
      s2RushAt,
    )
    expect(inSeason2.owned.find((c) => c.id === s2Pull.id)?.era).toBe(2)

    // Boss Rush duplicate past 5 stars grants a bonus role level.
    let legendarySeason = -1
    for (let s = 0; s < 500; s++) {
      if (bossRushPull(SEED, s, 0).rarity === 'legendary') {
        legendarySeason = s
        break
      }
    }
    expect(legendarySeason).toBeGreaterThanOrEqual(0)
    const legCard = bossRushPull(SEED, legendarySeason, 0)
    const muscleForRole: Record<typeof legCard.role, Muscle> = {
      tank: 'core', fighter: 'biceps', mage: 'chest', healer: 'quads',
    }
    const fiveLegendaries = Array.from({ length: 5 }, (_, i) =>
      clear(`max-leg-${i}`, [muscleForRole[legCard.role]], 'legendary', EPOCH + i * DAY),
    )
    const beforeBonus = deriveGame(fiveLegendaries, { dropSeed: SEED }, rushAt)
    expect(beforeBonus.owned.find((c) => c.id === legCard.id)?.stars).toBe(5)
    const afterBonus = deriveGame(
      fiveLegendaries,
      { dropSeed: SEED, bossRush: { [legendarySeason]: { beaten: 1, at: rushAt } } },
      rushAt,
    )
    expect(afterBonus.levels[legCard.role]).toBe(beforeBonus.levels[legCard.role] + 1)
    expect(afterBonus.pulls.at(-1)).toMatchObject({ source: 'boss-rush', bonusLevel: true, card: { id: legCard.id, stars: 5 } })
  })
})

describe('seasonGameRecap', () => {
  it('returns best pull (including Boss Rush) and world reached for the season', () => {
    const w1Drops = dropsThroughWorld1Boss(12)
    const rushAt = WEEK6 + DAY
    const recap = seasonGameRecap(EPOCH, 0, w1Drops, {
      dropSeed: SEED,
      bossRush: { 0: { beaten: 1, at: rushAt } },
    })
    expect(recap.world).toBe(1)
    expect(recap.victoryLap).toBe(true)
    expect(recap.worldLabel).toBe('World 1 cleared')
    expect(recap.bestPull?.rarity).toBe('legendary')
    expect(recap.bestPullLabel).toContain('legendary')

    // Boss Rush pull (>= rare) beats common drop pulls in the same season.
    const commonDrops = [clear('c1', ['core', 'biceps', 'chest'], 'common', EPOCH)]
    const rushPull = bossRushPull(SEED, 0, 0)
    const rushRecap = seasonGameRecap(EPOCH, 0, commonDrops, {
      dropSeed: SEED,
      bossRush: { 0: { beaten: 1, at: rushAt } },
    })
    expect(rushRecap.bestPull?.id).toBe(rushPull.id)
    expect(rushRecap.bestPullLabel).toBe(`${rushPull.name} · ${rushPull.rarity}`)

    // In-progress season (did not beat World 1 boss).
    const earlyDrops = [
      clear('d1', ['core', 'biceps', 'chest'], 'uncommon', EPOCH),
      clear('d2', ['back', 'triceps', 'quads'], 'epic', EPOCH + DAY),
    ]
    const earlyRecap = seasonGameRecap(EPOCH, 0, earlyDrops, { dropSeed: SEED })
    expect(earlyRecap.victoryLap).toBe(false)
    expect(earlyRecap.worldLabel).toBe(`World 1 · stage 1-${earlyRecap.stage}`)
    expect(earlyRecap.bestPull?.rarity).toBe('epic')

    // Season with no pulls returns '—' for best pull.
    const quietSeason2 = seasonGameRecap(EPOCH, 1, earlyDrops, { dropSeed: SEED })
    expect(quietSeason2.bestPull).toBeUndefined()
    expect(quietSeason2.bestPullLabel).toBe('—')
  })
})
