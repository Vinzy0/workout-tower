import { describe, expect, it } from 'vitest'
import { isoDate } from '../core/drops'
import { addWeeks } from '../core/tower'
import type { Drop, Muscle, Rarity } from '../core/types'
import { BATTLE, POTION, SKILLS } from './balance'
import { CARDS } from './cards'
import { deriveGame, pullCard } from './team'

const EPOCH = new Date(2026, 0, 5).getTime() // Monday
const DAY = 86_400_000
const SEASON_TWO = addWeeks(EPOCH, 6)

function clear(id: string, muscles: Muscle[], rarity: Rarity = 'common', at = EPOCH): Drop {
  return { id, muscles, rarity, kind: 'summon', day: isoDate(at), openedAt: at, updatedAt: at,
    clearedAt: at, exerciseIds: [...muscles], sets: 3 }
}

describe('pulls and lineup', () => {
  it('defines 36 unique cards across 12 skills', () => {
    expect(CARDS).toHaveLength(36)
    expect(new Set(CARDS.map(({ id }) => id)).size).toBe(36)
    expect(new Set(CARDS.map(({ skill }) => skill)).size).toBe(12)
  })

  it('pulls the same role and style for a given drop ID and uses the drop rarity', () => {
    const muscles: Muscle[] = ['core', 'biceps', 'chest', 'quads']
    expect(pullCard('pull-5', muscles, 'rare')?.id).toBe('hammerguard-rare')
    expect(pullCard('pull-6', muscles, 'rare')?.id).toBe('storm-mage-rare')
    expect(pullCard('pull-5', [...muscles], 'rare')?.id).toBe('hammerguard-rare')
    expect(pullCard('pull-5', muscles, 'legendary')?.id).toBe('borra')
  })

  it('adds stars through five, then gives one role level for each extra copy', () => {
    const drops = Array.from({ length: 7 }, (_, i) => clear(`leg-${i}`, [i % 2 ? 'quads' : 'hams'], 'legendary', EPOCH + i * DAY))
    const game = deriveGame(drops, {}, EPOCH + 6 * DAY)
    expect(game.pulls.map(({ card }) => [card.id, card.stars])).toEqual([
      ['liora', 1], ['liora', 2], ['liora', 3], ['liora', 4], ['liora', 5], ['liora', 5], ['liora', 5],
    ])
    expect(game.pulls.map(({ isNew }) => isNew)).toEqual([true, false, false, false, false, false, false])
    expect(game.pulls.map(({ bonusLevel }) => bonusLevel)).toEqual([false, false, false, false, false, true, true])
    expect(game.levels).toEqual({ tank: 0, fighter: 0, mage: 0, healer: 9 })
  })

  it('uses the starter order, the strongest default, and fallbacks for missing or wrong-role picks', () => {
    const starters = deriveGame([], {}, EPOCH)
    expect(starters.lineup.map(({ id, stars, era }) => [id, stars, era])).toEqual([
      ['shieldbearer-common', 1, 1], ['swordsman-common', 1, 1], ['fire-mage-common', 1, 1], ['cleric-common', 1, 1],
    ])
    const drops = [clear('archer', ['biceps'], 'epic')]
    const game = deriveGame(drops, { team: {
      picks: { fighter: 'kael', tank: 'archer-epic' }, order: ['mage', 'mage', 'healer'],
    } }, EPOCH)
    expect(game.lineup.map(({ id }) => id)).toEqual(['fire-mage-common', 'cleric-common', 'shieldbearer-common', 'archer-epic'])
  })

  it('uses the latest pull when a three-star epic ties a one-star legendary', () => {
    const drops = [
      clear('kael-first', ['biceps'], 'legendary'),
      clear('archer', ['triceps'], 'epic', EPOCH + DAY),
      clear('archer-1', ['biceps'], 'epic', EPOCH + 2 * DAY),
      clear('archer-2', ['triceps'], 'epic', EPOCH + 3 * DAY),
    ]
    const beforeTie = deriveGame(drops.slice(0, -1), {}, EPOCH + 2 * DAY)
    expect(beforeTie.lineup[1].id).toBe('kael')
    expect(deriveGame(drops, {}, EPOCH + 3 * DAY).lineup[1]).toMatchObject({ id: 'archer-epic', stars: 3 })
  })

  it('preserves role levels both on the lineup and in replay after swapping cards', () => {
    const drops = [clear('archer', ['biceps', 'triceps'], 'epic')]
    const game = deriveGame(drops, {}, EPOCH)
    expect(game.lineup[1]).toMatchObject({ id: 'archer-epic', level: 2, power: 12 })
    const swapped = deriveGame(drops, { team: { picks: { fighter: 'swordsman-common' } } }, EPOCH)
    expect(swapped.lineup[1]).toMatchObject({ id: 'swordsman-common', level: 2, power: 8 })
    expect(swapped.battles[0].lineup[1]).toEqual(swapped.lineup[1])
  })

  it('ignores an unknown muscle from imported history when pulling and training', () => {
    const drop = clear('invalid-muscle', ['constructor' as Muscle, 'biceps'], 'rare')
    const game = deriveGame([drop], {}, EPOCH)
    expect(game.pulls.map(({ card }) => card.id)).toEqual(['swordsman-rare'])
    expect(game.levels).toEqual({ tank: 0, fighter: 1, mage: 0, healer: 0 })
  })
})

it('starts the tired clock for never-trained roles at the first clear', () => {
  expect(deriveGame([], {}, EPOCH).lineup.every(({ tired }) => !tired)).toBe(true)

  const first = clear('first-legs', ['quads'])
  const deadline = EPOCH + 21 * DAY
  const before = deriveGame([first], {}, deadline - 1)
  expect(before.battles[0].lineup.every(({ tired }) => !tired)).toBe(true)
  expect(before.tired.mage).toBe(false)
  const next = clear('next-legs', ['hams'], 'common', deadline)
  const after = deriveGame([first, next], {}, deadline)
  expect(after.lineup.find(({ role }) => role === 'mage')).toMatchObject({ tired: true, level: 0 })
  expect(after.battles[1].lineup.find(({ role }) => role === 'mage')).toMatchObject({ tired: true, level: 0 })
})

it('marks a role tired after 21 days and clears tired on the next cleared hit for either muscle', () => {
  const trained = clear('archer', ['biceps'], 'epic')
  const deadline = EPOCH + 21 * DAY
  const partial = { ...clear('partial', ['triceps'], 'legendary', deadline - DAY), clearedAt: undefined, partial: true }
  const active = deriveGame([trained, partial], {}, deadline - 1)
  expect(active.lineup[1]).toMatchObject({ tired: false, level: 1, power: 9 })
  const tired = deriveGame([trained, partial], {}, deadline)
  expect(tired.lineup[1]).toMatchObject({ tired: true, level: 1 })
  expect(tired.lineup[1].power).toBeCloseTo(5.4)
  expect(tired.pulls).toHaveLength(1)
  expect(tired.battles).toHaveLength(1)

  const hit = clear('next-hit', ['triceps'], 'common', deadline)
  const recovered = deriveGame([hit, partial, trained], {}, deadline)
  expect(recovered.lineup[1]).toMatchObject({ tired: false, level: 2, power: 12 })
  expect(recovered.battles.at(-1)?.lineup[1].tired).toBe(false)
})

describe('campaign', () => {
  const groups: Muscle[][] = [['core', 'biceps', 'chest', 'quads'], ['back', 'triceps', 'shoulders', 'hams']]
  const throughBoss = Array.from({ length: 12 }, (_, i) => clear(`campaign-${i + 1}`, groups[i % 2], 'legendary', EPOCH + i * DAY))

  it('gives one additional seeded pull and no stage attempt on a victory lap', () => {
    const lap = clear('campaign-12-lap', groups[0], 'rare', EPOCH + 12 * DAY)
    const game = deriveGame([...throughBoss, lap], {}, lap.updatedAt)
    expect(game).toMatchObject({ world: 1, victoryLap: true, bossGate: false, enemy: undefined })
    expect(game.battles.at(-1)).toMatchObject({ dropId: 'campaign-12', world: 1, stage: 10, result: { won: true } })
    expect(game.battles.some(({ dropId }) => dropId === lap.id)).toBe(false)
    expect(game.pulls.filter(({ dropId }) => dropId === lap.id).map(({ extra, card }) => [extra, card.id, card.era])).toEqual([
      [false, 'hammerguard-rare', 1], [true, 'fire-mage-rare', 1],
    ])
    expect(deriveGame([...throughBoss, lap], {}, SEASON_TWO)).toMatchObject({ world: 2, stage: 1, victoryLap: false })
  })

  it('holds at the boss gate after rollover and advances the instant the old boss falls', () => {
    const history = throughBoss.slice(0, -1)
    expect(deriveGame(history, {}, SEASON_TWO - 1)).toMatchObject({ world: 1, stage: 10, bossGate: false })
    expect(deriveGame(history, {}, SEASON_TWO)).toMatchObject({
      world: 1, stage: 10, bossGate: true, season: { index: 1 }, enemy: { name: 'Skeleton King' },
    })
    const lateClear = clear('campaign-12', groups[1], 'legendary', SEASON_TWO)
    const game = deriveGame([...history, lateClear], {}, SEASON_TWO)
    expect(game).toMatchObject({ world: 2, stage: 1, bossGate: false, victoryLap: false, enemy: { name: 'Orc' } })
    expect(game.battles.at(-1)).toMatchObject({ world: 1, stage: 10, result: { won: true } })
    expect(game.pulls.at(-1)).toMatchObject({ extra: false, card: { id: 'kael', era: 1 } })
  })

  it('raises the era and stars of a duplicate pulled after the next world opens', () => {
    const next = clear('world-2', ['triceps'], 'legendary', SEASON_TWO)
    const before = deriveGame(throughBoss, {}, SEASON_TWO - 1)
    const kael = before.owned.find(({ id }) => id === 'kael')!
    expect(kael).toMatchObject({ era: 1, stars: 4 })
    const game = deriveGame([...throughBoss, next], {}, SEASON_TWO)
    expect(game.battles.at(-1)).toMatchObject({ dropId: next.id, world: 2, stage: 1 })
    expect(game.pulls.at(-1)).toMatchObject({ extra: false, isNew: false, card: { id: 'kael', era: 2, stars: 5 } })
    expect(game.owned.find(({ id }) => id === 'kael')).toMatchObject({ era: 2, stars: 5 })
  })

  it('exposes Heavy enemy stats that match starting HP and damage in turn one', () => {
    const next = clear('world-2', ['triceps'], 'legendary', SEASON_TWO)
    const battle = deriveGame([...throughBoss, next], {}, SEASON_TWO).battles.at(-1)!
    expect(battle.enemy).toMatchObject({ name: 'Orc', twist: 'heavy' })
    const hits = battle.result.turns[0].actions.filter((action) => action.kind === 'damage')
    const firstHit = hits.find(({ target }) => target === 'enemy')!
    expect(battle.enemy.maxHp).toBeCloseTo(firstHit.hpAfter + firstHit.amount)

    const tank = battle.lineup[0]
    expect(tank.skill).toBe('borra')
    const damage = Math.round(battle.enemy.atk - tank.def * BATTLE.defenseMult)
    expect(hits.find(({ actor }) => actor === 'enemy')).toMatchObject({
      target: tank.id, amount: Math.round(damage * SKILLS.borra.damageTaken), fell: false,
    })
    expect(deriveGame(throughBoss, {}, SEASON_TWO).enemy).toEqual(battle.enemy)
  })
})

describe('loss reasons', () => {
  const firstClearAt = EPOCH - 21 * DAY // Start the inactivity clock before the later tank and healer training.

  it('names the lower-level defense role when the team falls', () => {
    const tank = deriveGame([clear('quads', ['quads'])], {}, EPOCH).battles[0]
    expect(tank.result).toMatchObject({ won: false, loss: 'team-fell' })
    expect(tank.lossReason).toEqual({ role: 'tank', level: 0, message: 'Your Tank is level 0. Core and back are undertrained.',
      muscles: ['core', 'back'], trainMuscle: 'core' })
    const healer = deriveGame([clear('core', ['core'])], {}, EPOCH).battles[0]
    expect(healer.result).toMatchObject({ won: false, loss: 'team-fell' })
    expect(healer.lossReason).toEqual({ role: 'healer', level: 0, message: 'Your Healer is level 0. Legs are undertrained.',
      muscles: ['quads', 'hams'], trainMuscle: 'quads' })
  })

  it('names Fighter on a tied turn-limit loss', () => {
    const training: Muscle[][] = [['hams'], ['core', 'quads'], ['back', 'hams'], ['quads'], ['hams']]
    const drops = training.map((muscles, i) => clear(`fighter-cap-${i}`, muscles, 'legendary', i === 0 ? firstClearAt : EPOCH + i * DAY))
    const battle = deriveGame(drops, {}, EPOCH + 4 * DAY).battles.at(-1)
    expect(battle?.result).toMatchObject({ won: false, loss: 'turn-limit' })
    expect(battle?.result.turns).toHaveLength(30)
    expect(battle?.lossReason).toEqual({ role: 'fighter', level: 0, message: 'Your Fighter is level 0. Arms are undertrained.',
      muscles: ['biceps', 'triceps'], trainMuscle: 'biceps' })
  })

  it('names Mage when its level is lower than Fighter on a turn-limit loss', () => {
    const training: Muscle[][] = [
      ['core'], ['back', 'hams', 'triceps'], ['quads', 'hams'], ['back', 'hams'], ['quads', 'hams'],
      ['core'], ['quads'], ['quads', 'hams'], ['quads', 'hams'], ['back', 'hams'],
    ]
    const drops = training.map((muscles, i) => clear(`cap-${i}`, muscles, 'legendary', i === 0 ? firstClearAt : EPOCH + i * DAY))
    const game = deriveGame(drops, {}, EPOCH + 9 * DAY)
    expect(game.levels.fighter).toBeGreaterThan(game.levels.mage)
    const battle = game.battles.at(-1)
    expect(battle?.result).toMatchObject({ won: false, loss: 'turn-limit' })
    expect(battle?.result.turns).toHaveLength(30)
    expect(battle?.lossReason).toEqual({ role: 'mage', level: 0, message: 'Your Mage is level 0. Chest and shoulders are undertrained.',
      muscles: ['chest', 'shoulders'], trainMuscle: 'chest' })
  })

  it('suggests the first eligible muscle in the current bag while retaining the level from the loss', () => {
    const first = clear('quads', ['quads', 'hams'])
    const next = clear('core', ['core'], 'common', EPOCH + DAY)
    const game = deriveGame([first, next], {}, next.updatedAt)
    expect(game.levels.tank).toBe(1)
    expect(game.battles[0].lossReason).toMatchObject({ role: 'tank', level: 0, trainMuscle: 'back' })
    expect(deriveGame([first, next], { gear: [] }, next.updatedAt).battles[0].lossReason?.trainMuscle).toBeUndefined()
  })
})

describe('cardio potions', () => {
  const HOUR = 3_600_000
  const first = clear('quads', ['quads']) // the team falls
  const next = clear('core', ['core'], 'common', EPOCH + DAY)

  it('brews one Power potion, or Iron after the team fell, for the next cleared drop only', () => {
    const plain = deriveGame([first, next], {}, next.updatedAt)
    const game = deriveGame([first, next], {}, next.updatedAt, [EPOCH - HOUR, EPOCH + HOUR, EPOCH + 2 * HOUR, next.updatedAt + HOUR])
    expect(game.battles.map((b) => b.potion?.kind)).toEqual(['power', 'iron'])
    expect(game.battles[0].potion?.label).toBe(`Power potion: +${POTION.power * 100}% attack`)
    expect(game.battles[0].lineup[1].atk).toBeCloseTo(plain.battles[0].lineup[1].atk * (1 + POTION.power))
    // Two cardio sessions between drops still give one potion: no stacking.
    expect(game.battles[1].lineup[0].def).toBeCloseTo(plain.battles[1].lineup[0].def * (1 + POTION.iron))
    expect(game.battles[1].lineup[0].atk).toBe(plain.battles[1].lineup[0].atk)
    // Cardio never pulls cards or levels roles.
    expect(game.pulls).toEqual(plain.pulls)
    expect(game.levels).toEqual(plain.levels)
  })

  it('no cardio, no potion', () => {
    expect(deriveGame([first, next], {}, next.updatedAt).battles.every((b) => !b.potion)).toBe(true)
  })
})
