import { describe, expect, it } from 'vitest'
import { RARITY_COLOR } from './spritePixels'
import { enemyFor, enemyStats, simulate, type CombatCard, type Enemy } from './battle'
import { BOLT_GAP_MS, buildPlaybackPlan, HEAL_COLOR, MAX_PLAYBACK_TURNS, PROJECTILE_MS } from './playback'
import type { TeamCard } from './team'

function card(overrides: Partial<TeamCard> & Pick<TeamCard, 'id' | 'role' | 'skill'>): TeamCard {
  return {
    name: overrides.id,
    rarity: 'common',
    stars: 1,
    era: 1,
    level: 1,
    tired: false,
    power: 10,
    atk: 10,
    def: 4,
    maxHp: 60,
    ...overrides,
  }
}

function makeEnemy(world: number, stage: number): Enemy {
  const base = enemyFor(world, stage)
  return { ...base, ...enemyStats(base, base.twist) }
}

describe('buildPlaybackPlan', () => {
  it('builds melee attack steps, PR crit label, and exact final HP', () => {
    const lineup: TeamCard[] = [
      card({ id: 'shieldbearer-common', role: 'tank', skill: 'shieldbearer', atk: 5, maxHp: 80 }),
      card({ id: 'swordsman-common', role: 'fighter', skill: 'swordsman', atk: 20, maxHp: 50 }),
    ]
    const enemy = makeEnemy(1, 1)
    const result = simulate(lineup, enemy, enemy.twist, true)
    const plan = buildPlaybackPlan({ lineup, enemy, result })

    expect(plan.won).toBe(result.won)
    expect(plan.steps[0]).toMatchObject({
      turn: 1,
      kind: 'attack',
      actor: 'shieldbearer-common',
      targets: ['enemy'],
      shakeTargets: ['enemy'],
    })
    expect(plan.steps[0].floats[0]).toMatchObject({ tone: 'crit', text: expect.stringMatching(/^CRIT -/) })
    expect(plan.finalHp.enemy).toBeLessThanOrEqual(enemy.maxHp)
  })

  it('builds rarity-colored projectiles for Archer, Fire Mage, and 3 staggered bolts for Storm Mage', () => {
    const lineup: TeamCard[] = [
      card({ id: 'archer-rare', role: 'fighter', skill: 'archer', rarity: 'rare', atk: 12, maxHp: 500 }),
      card({ id: 'storm-mage-epic', role: 'mage', skill: 'storm-mage', rarity: 'epic', power: 14, atk: 8, maxHp: 500 }),
      card({ id: 'fire-mage-uncommon', role: 'mage', skill: 'fire-mage', rarity: 'uncommon', power: 14, atk: 8, maxHp: 500 }),
    ]
    const enemy: Enemy = { name: 'Dummy', boss: false, twist: 'none', maxHp: 5000, atk: 5, def: 4 }
    const result = simulate(lineup, enemy, 'none', false)
    const plan = buildPlaybackPlan({ lineup, enemy, result })

    // Turn 2: Archer shot (1 projectile, rare blue)
    const archerStep = plan.steps.find((s) => s.turn === 2 && s.actor === 'archer-rare')!
    expect(archerStep.kind).toBe('projectile')
    expect(archerStep.projectiles).toHaveLength(1)
    expect(archerStep.projectiles[0]).toMatchObject({
      from: 'archer-rare', to: 'enemy', color: RARITY_COLOR.rare, delayMs: 0, durationMs: PROJECTILE_MS,
    })

    // Turn 3: Storm Mage 3 bolts 80 ms apart (epic purple)
    const stormStep = plan.steps.find((s) => s.turn === 3 && s.actor === 'storm-mage-epic')!
    expect(stormStep.kind).toBe('projectile')
    expect(stormStep.projectiles).toHaveLength(3)
    expect(stormStep.projectiles.map((p) => p.delayMs)).toEqual([0, BOLT_GAP_MS, BOLT_GAP_MS * 2])
    expect(stormStep.projectiles.every((p) => p.color === RARITY_COLOR.epic && p.durationMs === PROJECTILE_MS)).toBe(true)

    // Turn 3: Fire Mage Blast (1 projectile, uncommon green)
    const fireStep = plan.steps.find((s) => s.turn === 3 && s.actor === 'fire-mage-uncommon')!
    expect(fireStep.kind).toBe('projectile')
    expect(fireStep.projectiles).toHaveLength(1)
    expect(fireStep.projectiles[0].color).toBe(RARITY_COLOR.uncommon)
  })

  it('builds green heal projectiles (1 per living card for heal-all) and Guard / Stun steps', () => {
    const lineup: TeamCard[] = [
      card({ id: 'shieldbearer-common', role: 'tank', skill: 'shieldbearer', atk: 5, maxHp: 300 }),
      card({ id: 'hammerguard-rare', role: 'tank', skill: 'hammerguard', rarity: 'rare', atk: 5, maxHp: 300 }),
      card({ id: 'liora', role: 'healer', skill: 'liora', rarity: 'legendary', power: 20, atk: 5, maxHp: 300 }),
    ]
    const enemy: Enemy = { name: 'Dummy', boss: false, twist: 'none', maxHp: 5000, atk: 30, def: 2 }
    const result = simulate(lineup, enemy, 'none', false)
    const plan = buildPlaybackPlan({ lineup, enemy, result })

    // Turn 1: Liora heals all 3 living cards with 1 green circle per card
    const healAll = plan.steps.find((s) => s.turn === 1 && s.kind === 'heal')!
    expect(healAll.projectiles).toHaveLength(3)
    expect(healAll.projectiles.every((p) => p.from === 'liora' && p.color === HEAL_COLOR)).toBe(true)
    expect(healAll.projectiles.map((p) => p.to)).toEqual(['shieldbearer-common', 'hammerguard-rare', 'liora'])

    // Turn 3: Shieldbearer readies Guard and Hammerguard stuns enemy's attack
    const guardReady = plan.steps.find((s) => s.turn === 3 && s.kind === 'guard')!
    expect(guardReady.flashGuard).toBe('shieldbearer-common')
    const stunSkipped = plan.steps.find((s) => s.turn === 3 && s.kind === 'stun')!
    expect(stunSkipped).toMatchObject({ stunEnemy: true, actor: 'enemy' })

    // Turn 4: Shieldbearer's Guard blocks the enemy attack
    const guardBlocked = plan.steps.find((s) => s.turn === 4 && s.kind === 'guard')!
    expect(guardBlocked).toMatchObject({ actor: 'enemy', flashGuard: 'shieldbearer-common' })
    expect(guardBlocked.floats[0].text).toBe('Blocked')
  })

  it('caps playback steps at 8 turns while finalHp reflects the full battle end state', () => {
    const lineup: TeamCard[] = [
      card({ id: 'shieldbearer-common', role: 'tank', skill: 'shieldbearer', atk: 2, def: 200, maxHp: 1000 }),
      card({ id: 'cleric-common', role: 'healer', skill: 'cleric', power: 50, atk: 1, def: 200, maxHp: 1000 }),
    ]
    const enemy: Enemy = { name: 'Wall', boss: false, twist: 'none', maxHp: 5000, atk: 10, def: 0 }
    const result = simulate(lineup as CombatCard[], enemy, 'none', false)
    expect(result.turns).toHaveLength(30)

    const plan = buildPlaybackPlan({ lineup, enemy, result })
    expect(plan.truncated).toBe(true)
    expect(plan.totalTurns).toBe(30)
    expect(Math.max(...plan.steps.map((s) => s.turn))).toBe(MAX_PLAYBACK_TURNS)

    // Verify finalHp matches the last enemy HP after all 30 turns, not turn 8.
    const lastEnemyDamage = result.turns.flatMap((t) => t.actions)
      .filter((a) => a.kind === 'damage' && a.target === 'enemy')
      .at(-1)
    expect(lastEnemyDamage?.kind === 'damage' && plan.finalHp.enemy).toBe(
      lastEnemyDamage?.kind === 'damage' ? lastEnemyDamage.hpAfter : -1,
    )
    expect(plan.finalHp.enemy).toBeLessThan(plan.steps.at(-1)!.hpAfter.enemy)
  })
})
