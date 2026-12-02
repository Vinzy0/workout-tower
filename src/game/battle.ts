import type { Role } from '../core/types'
import { BATTLE, BOSS_STAGE, CARD, ENEMY_STATS, SKILLS, TWISTS, WORLDS, type Skill, type Twist } from './balance'

type Stats = { atk: number; def: number; maxHp: number }
export type CombatCard = Stats & { id: string; role: Role; skill: Skill; power: number }
export type Enemy = Stats & { name: string; boss: boolean; twist: Twist }

const ROMAN_DIGITS = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
] as const

function romanNumeral(value: number): string {
  let numeral = ''
  for (const [amount, digit] of ROMAN_DIGITS) {
    numeral += digit.repeat(Math.floor(value / amount))
    value %= amount
  }
  return numeral
}

export function enemyFor(world: number, stage: number): Enemy {
  const globalStage = (world - 1) * BOSS_STAGE + stage
  const template = WORLDS[(world - 1) % WORLDS.length]
  const boss = stage === BOSS_STAGE
  const cycle = Math.ceil(world / WORLDS.length)
  const name = boss ? template.boss : template.enemy
  return {
    name: cycle > 1 ? `${name} ${romanNumeral(cycle)}` : name, boss, twist: template.twist,
    maxHp: ENEMY_STATS.baseHp + ENEMY_STATS.hpPerStage * globalStage,
    atk: ENEMY_STATS.baseAtk + ENEMY_STATS.atkPerStage * globalStage,
    def: ENEMY_STATS.defPerStage * globalStage,
  }
}

export function enemyStats({ atk, def, maxHp }: Stats, twist: Twist): Stats {
  return twist === 'heavy'
    ? { atk: atk * TWISTS.heavy.atk, def, maxHp: maxHp * TWISTS.heavy.hp }
    : { atk, def, maxHp }
}

type Move = Skill | Exclude<Twist, 'none' | 'heavy' | 'ethereal'> | 'attack' | 'heal'
type Action = { actor: string; move: Move; target: string }
export type BattleAction = Action & (
  | { kind: 'damage'; amount: number; hpAfter: number; fell: boolean; crit: boolean }
  | { kind: 'heal'; amount: number; hpAfter: number }
  | { kind: 'guard'; event: 'ready' | 'blocked' }
  | { kind: 'stun'; event: 'ready' | 'skipped' }
)
export type BattleTurn = { number: number; actions: BattleAction[] }
export type BattleResult = { turns: BattleTurn[] } & (
  | { won: true }
  | { won: false; loss: 'team-fell' | 'turn-limit' }
)

type Unit = Stats & { id: string; hp: number }
type TeamUnit = Unit & CombatCard & { guarded: boolean }
const alive = (unit: Unit) => unit.hp > 0
const damage = (atk: number, def: number) => Math.max(BATTLE.minDamage, Math.round(atk - BATTLE.defenseMult * def))

function attackFor(card: CombatCard, turn: number) {
  const { skill, atk, power } = card
  const config = SKILLS[skill]
  if ('every' in config && turn % config.every === 0) {
    switch (skill) {
      case 'swordsman': return { move: skill, atk, hits: SKILLS.swordsman.hits }
      case 'archer': return { move: skill, atk, ignoresDef: true }
      case 'kael': return { move: skill, atk, hits: SKILLS.kael.hits, ignoresDef: true }
      case 'fire-mage':
      case 'nyx': return { move: skill, atk: power * SKILLS[skill].power }
      case 'storm-mage': return { move: skill, atk: power * SKILLS[skill].power, hits: SKILLS[skill].hits }
    }
  }
  return { move: 'attack' as const, atk }
}

/** Starts with full HP. Lineup max HP includes the healer aura; enemy stats are before its twist. */
export function simulate(lineup: readonly CombatCard[], enemy: Stats, twist: Twist, crit = false): BattleResult {
  const team: TeamUnit[] = lineup.map((card) => ({ ...card, hp: card.maxHp, guarded: false }))
  const stats = enemyStats(enemy, twist)
  const foe: Unit = { ...stats, id: 'enemy', hp: stats.maxHp }
  const turns: BattleTurn[] = []
  let critPending = crit

  for (let number = 1; number <= BATTLE.maxTurns; number++) {
    const actions: BattleAction[] = []
    turns.push({ number, actions })
    const hit = (actor: Unit, move: Move, target: Unit, amount: number, critical = false) => {
      const dealt = Math.min(target.hp, amount)
      target.hp -= dealt
      actions.push({ kind: 'damage', move, actor: actor.id, target: target.id, amount: dealt,
        hpAfter: target.hp, fell: !alive(target), crit: critical })
    }
    const heal = (actor: Unit, move: Move, target: Unit, amount: number) => {
      const restored = Math.min(target.maxHp - target.hp, amount)
      target.hp = Math.min(target.maxHp, target.hp + restored)
      actions.push({ kind: 'heal', move, actor: actor.id, target: target.id, amount: restored, hpAfter: target.hp })
    }

    const front = team.find(alive)
    if (twist === 'poison' && front) hit(foe, 'poison', front, front.maxHp * TWISTS.poison.hp)
    if (twist === 'regeneration') heal(foe, 'regeneration', foe, foe.maxHp * TWISTS.regeneration.hp)

    let stunned = false
    for (const card of team) {
      if (!alive(card)) continue
      const { skill } = card
      if (card.role === 'healer') {
        const living = team.filter(alive)
        const baseHeal = card.power * CARD.heal
        if (skill === 'liora' || (skill === 'bellringer' && number % SKILLS.bellringer.every === 0)) {
          for (const target of living) heal(card, skill, target, baseHeal * SKILLS[skill].heal)
        } else {
          const target = living.reduce((lowest, unit) => unit.hp / unit.maxHp < lowest.hp / lowest.maxHp ? unit : lowest)
          const boosted = skill === 'cleric' && target.hp < target.maxHp * SKILLS.cleric.threshold
          heal(card, boosted ? 'cleric' : 'heal', target, baseHeal * (boosted ? SKILLS.cleric.heal : 1))
        }
        continue
      }

      const attack = attackFor(card, number)
      let amount = damage(attack.atk, attack.ignoresDef ? 0 : foe.def)
      if (twist === 'ethereal' && attack.move === 'attack') {
        amount = Math.max(BATTLE.minDamage, Math.round(amount * TWISTS.ethereal.plainDamage))
      }
      for (let i = 0; i < (attack.hits ?? 1); i++) {
        hit(card, attack.move, foe, amount * (critPending ? BATTLE.crit : 1), critPending)
        critPending = false
        if (!alive(foe)) return { won: true, turns }
      }

      if (skill === 'shieldbearer' && number % SKILLS.shieldbearer.every === 0) {
        card.guarded = true
        actions.push({ kind: 'guard', move: skill, event: 'ready', actor: card.id, target: card.id })
      }
      if (skill === 'hammerguard' && number % SKILLS.hammerguard.every === 0) {
        stunned = true
        actions.push({ kind: 'stun', move: skill, event: 'ready', actor: card.id, target: foe.id })
      }
    }

    if (stunned) {
      actions.push({ kind: 'stun', move: 'hammerguard', event: 'skipped', actor: foe.id, target: foe.id })
    } else {
      const living = team.filter(alive)
      const breath = twist === 'fire-breath' && number % TWISTS['fire-breath'].every === 0
      const targets = breath ? living : living.slice(0, twist === 'cleave' ? TWISTS.cleave.targets : 1)
      for (const target of targets) {
        if (target.guarded) {
          target.guarded = false
          actions.push({ kind: 'guard', move: 'shieldbearer', event: 'blocked', actor: target.id, target: target.id })
          continue
        }
        const atk = foe.atk * (breath ? TWISTS['fire-breath'].atk : 1)
        const amount = damage(atk, target.def)
        hit(foe, breath ? 'fire-breath' : twist === 'cleave' ? 'cleave' : 'attack', target,
          target.skill === 'borra' ? Math.round(amount * SKILLS.borra.damageTaken) : amount)
      }
    }
    if (!team.some(alive)) return { won: false, loss: 'team-fell', turns }
  }
  return { won: false, loss: 'turn-limit', turns }
}
