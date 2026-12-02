import { describe, expect, it } from 'vitest'
import type { Skill } from './balance'
import { enemyFor, simulate, type BattleAction, type BattleTurn, type CombatCard } from './battle'
import { CARDS } from './cards'

const enemy = { maxHp: 1000, atk: 10, def: 8 }

function unit(skill: Skill, stats: Partial<CombatCard> = {}): CombatCard {
  const { role } = CARDS.find((card) => card.skill === skill)!
  return { id: skill, skill, role, power: 20, atk: 12, def: 0, maxHp: 1000, ...stats }
}

const hits = (turn: BattleTurn, actor: string) => turn.actions.filter(
  (action): action is Extract<BattleAction, { kind: 'damage' }> => action.kind === 'damage' && action.actor === actor,
)
const heals = (turn: BattleTurn, actor: string) => turn.actions.filter(
  (action): action is Extract<BattleAction, { kind: 'heal' }> => action.kind === 'heal' && action.actor === actor,
)

describe('skills', () => {
  it.each([
    { skill: 'swordsman', turn: 3, amounts: [8, 8] },
    { skill: 'archer', turn: 2, amounts: [12] },
    { skill: 'fire-mage', turn: 3, amounts: [26] },
    { skill: 'storm-mage', turn: 3, amounts: [8, 8, 8] },
    { skill: 'kael', turn: 2, amounts: [12, 12] },
    { skill: 'nyx', turn: 2, amounts: [26] },
  ] as const)('$skill uses its damage skill every $turn turns', ({ skill, turn, amounts }) => {
    const { turns } = simulate([unit(skill)], enemy, 'none')
    expect(turns.slice(0, turn * 2).map((round) => hits(round, skill).map(({ move, amount }) => [move, amount])))
      .toEqual(Array.from({ length: turn * 2 }, (_, i) => (i + 1) % turn === 0
        ? amounts.map((amount) => [skill, amount]) : [['attack', 8]]))
  })

  it('Shieldbearer guards on turn three, zeroing one hit and then taking damage again', () => {
    const { turns } = simulate([unit('shieldbearer')], enemy, 'ethereal')
    expect(hits(turns[1], 'enemy')).toMatchObject([{ amount: 10, hpAfter: 980 }])
    expect(turns[2].actions).toMatchObject([
      { kind: 'damage', actor: 'shieldbearer', move: 'attack', amount: 4 },
      { kind: 'guard', event: 'ready' },
      { kind: 'guard', event: 'blocked', target: 'shieldbearer' },
    ])
    expect(hits(turns[3], 'enemy')).toMatchObject([{ amount: 10, hpAfter: 970 }])
  })

  it('Hammerguard stuns on turn three and skips only that enemy attack', () => {
    const { turns } = simulate([unit('hammerguard')], enemy, 'ethereal')
    expect(hits(turns[1], 'enemy')).toHaveLength(1)
    expect(turns[2].actions).toMatchObject([
      { kind: 'damage', actor: 'hammerguard', move: 'attack', amount: 4 },
      { kind: 'stun', event: 'ready', target: 'enemy' },
      { kind: 'stun', event: 'skipped', actor: 'enemy' },
    ])
    expect(hits(turns[3], 'enemy')).toHaveLength(1)
  })

  it('Cleric heals 50% more below half health, with a normal heal at exactly half', () => {
    const lineup = [unit('swordsman', { maxHp: 40 }), unit('fire-mage', { maxHp: 80 }), unit('cleric')]
    const { turns } = simulate(lineup, { ...enemy, atk: 20 }, 'cleave')
    expect(heals(turns[1], 'cleric')).toMatchObject([{ move: 'heal', target: 'swordsman', amount: 10, hpAfter: 30 }])
    expect(heals(turns[2], 'cleric')).toMatchObject([{ move: 'cleric', target: 'swordsman', amount: 15, hpAfter: 25 }])
  })

  it('Bellringer uses a normal heal between half-strength team heals', () => {
    const lineup = [unit('swordsman'), unit('fire-mage'), unit('bellringer')]
    const { turns } = simulate(lineup, enemy, 'cleave')
    expect(heals(turns[1], 'bellringer')).toMatchObject([{ move: 'heal', target: 'swordsman', amount: 10 }])
    expect(heals(turns[2], 'bellringer')).toMatchObject([
      { move: 'bellringer', target: 'swordsman', amount: 5 },
      { move: 'bellringer', target: 'fire-mage', amount: 5 },
      { move: 'bellringer', target: 'bellringer', amount: 0 },
    ])
    expect(heals(turns[3], 'bellringer')).toMatchObject([{ move: 'heal', target: 'fire-mage', amount: 10 }])
  })

  it('Borra takes 30% less damage on each hit', () => {
    const { turns } = simulate([unit('borra'), unit('swordsman')], enemy, 'cleave')
    for (const turn of turns.slice(0, 3)) {
      expect(hits(turn, 'enemy')).toMatchObject([{ target: 'borra', amount: 7 }, { target: 'swordsman', amount: 10 }])
    }
  })

  it('Liora heals the whole living team at 60% strength every turn', () => {
    const lineup = [unit('swordsman'), unit('fire-mage'), unit('liora')]
    const { turns } = simulate(lineup, enemy, 'cleave')
    expect(heals(turns[0], 'liora')).toHaveLength(3)
    for (const turn of turns.slice(1, 3)) {
      expect(heals(turn, 'liora')).toMatchObject([
        { move: 'liora', target: 'swordsman', amount: 6 },
        { move: 'liora', target: 'fire-mage', amount: 6 },
        { move: 'liora', target: 'liora', amount: 0 },
      ])
    }
  })
})

describe('world twists', () => {
  it('World 1 has no twist and uses the base stats and turn order', () => {
    const skeleton = enemyFor(1, 1)
    expect(skeleton).toEqual({ name: 'Skeleton', boss: false, twist: 'none', maxHp: 92, atk: 24, def: 2 })
    expect(enemyFor(1, 10)).toMatchObject({ name: 'Skeleton King', boss: true })
    const { turns } = simulate([unit('swordsman')], skeleton, skeleton.twist)
    expect(turns[0].actions).toMatchObject([
      { actor: 'swordsman', move: 'attack', target: 'enemy', amount: 11, hpAfter: 81 },
      { actor: 'enemy', move: 'attack', target: 'swordsman', amount: 24, hpAfter: 976 },
    ])
  })

  it('World 2 Heavy increases ATK by 30% and reduces max HP by 15%', () => {
    const orc = enemyFor(2, 1)
    expect(orc.twist).toBe('heavy')
    const { turns } = simulate([unit('swordsman')], orc, orc.twist)
    expect(hits(turns[0], 'swordsman')[0].hpAfter).toBeCloseTo(349.2)
    expect(hits(turns[0], 'enemy')).toMatchObject([{ amount: 187 }])
  })

  it('World 3 Ethereal halves plain attacks and leaves both Swordsman skill hits at full damage', () => {
    const wraith = enemyFor(3, 1)
    expect(wraith.twist).toBe('ethereal')
    const { turns } = simulate([unit('swordsman', { atk: 31 })], wraith, wraith.twist)
    expect(hits(turns[0], 'swordsman')).toMatchObject([{ move: 'attack', amount: 5 }])
    expect(hits(turns[2], 'swordsman')).toMatchObject([{ move: 'swordsman', amount: 10 }, { move: 'swordsman', amount: 10 }])
  })

  it('World 4 Poison takes 5% of front max HP before cards act and can kill the front card', () => {
    const spider = enemyFor(4, 1)
    expect(spider.twist).toBe('poison')
    const { turns } = simulate([unit('swordsman', { maxHp: 410 }), unit('fire-mage')], spider, spider.twist)
    expect(turns[0].actions[0]).toMatchObject({ move: 'poison', target: 'swordsman', amount: 20.5, hpAfter: 389.5 })
    expect(turns[1].actions).toMatchObject([
      { move: 'poison', target: 'swordsman', amount: 5.5, fell: true },
      { actor: 'fire-mage', move: 'attack', target: 'enemy' },
      { actor: 'enemy', move: 'attack', target: 'fire-mage' },
    ])
  })

  it('World 5 Regeneration heals 5% of max HP before attacks and caps at max HP', () => {
    const troll = enemyFor(5, 1)
    expect(troll.twist).toBe('regeneration')
    const { turns } = simulate([unit('swordsman', { atk: 120 })], troll, troll.twist)
    expect(turns[0].actions[0]).toMatchObject({ move: 'regeneration', target: 'enemy', amount: 0, hpAfter: 1372 })
    expect(turns[1].actions[0]).toMatchObject({ kind: 'heal', move: 'regeneration', target: 'enemy' })
    expect(heals(turns[1], 'enemy')[0].amount).toBeCloseTo(68.6)
    expect(heals(turns[1], 'enemy')[0].hpAfter).toBeCloseTo(1361.6)
  })

  it('World 6 Cleave hits the front two living cards', () => {
    const demon = enemyFor(6, 1)
    expect(demon.twist).toBe('cleave')
    const lineup = [unit('swordsman', { maxHp: 500 }), unit('fire-mage'), unit('cleric')]
    const { turns } = simulate(lineup, demon, demon.twist)
    expect(hits(turns[0], 'enemy')).toMatchObject([
      { move: 'cleave', target: 'swordsman', fell: true }, { move: 'cleave', target: 'fire-mage' },
    ])
    expect(hits(turns[1], 'enemy')).toMatchObject([
      { move: 'cleave', target: 'fire-mage' }, { move: 'cleave', target: 'cleric' },
    ])
  })

  it('World 7 Fire Breath replaces the third attack with half ATK against every living card', () => {
    const dragon = enemyFor(7, 1)
    expect(dragon.twist).toBe('fire-breath')
    const lineup = [unit('swordsman', { maxHp: 3000 }), unit('fire-mage'), unit('cleric')]
    const { turns } = simulate(lineup, dragon, dragon.twist)
    expect(hits(turns[1], 'enemy')).toMatchObject([{ move: 'attack', target: 'swordsman', amount: 744 }])
    expect(hits(turns[2], 'enemy')).toMatchObject([
      { move: 'fire-breath', target: 'swordsman', amount: 372 },
      { move: 'fire-breath', target: 'fire-mage', amount: 372 },
      { move: 'fire-breath', target: 'cleric', amount: 372 },
    ])
    expect(hits(turns[3], 'enemy')).toMatchObject([{ move: 'attack', target: 'swordsman', amount: 744 }])
  })
})

it('doubles only the first damage dealt by the team, even after poison and healing', () => {
  const lineup = [unit('cleric'), unit('swordsman'), unit('fire-mage')]
  const { turns } = simulate(lineup, enemy, 'poison', true)
  expect(turns[0].actions).toMatchObject([
    { move: 'poison', crit: false },
    { move: 'heal' },
    { actor: 'swordsman', amount: 16, crit: true },
    { actor: 'fire-mage', amount: 8, crit: false },
    { actor: 'enemy', move: 'attack', crit: false },
  ])
  expect(hits(turns[1], 'swordsman')).toMatchObject([{ amount: 8, crit: false }])
})

it('loses at the 30-turn cap with both sides still alive', () => {
  const result = simulate([unit('cleric')], { ...enemy, atk: 1 }, 'none')
  expect(result).toMatchObject({ won: false, loss: 'turn-limit' })
  expect(result.turns).toHaveLength(30)
  expect(result.turns[29].number).toBe(30)
  expect(hits(result.turns[29], 'enemy')).toMatchObject([{ fell: false }])
})
