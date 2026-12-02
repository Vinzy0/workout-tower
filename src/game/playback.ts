import { RARITY_COLOR } from './spritePixels'
import type { BattleAction } from './battle'
import type { CampaignBattle } from './team'

export const MAX_PLAYBACK_TURNS = 8
export const HEAL_COLOR = '#8FBF88'
export const PROJECTILE_MS = 320
export const BOLT_GAP_MS = 80
export const ATTACK_MS = 240

export type ProjectileSpec = {
  id: string
  from: string
  to: string
  color: string
  delayMs: number
  durationMs: number
}

export type FloatNumber = {
  id: string
  target: string
  text: string
  tone: 'damage' | 'crit' | 'heal' | 'status'
  delayMs: number
}

export type PlaybackStep = {
  id: string
  turn: number
  kind: 'attack' | 'projectile' | 'heal' | 'guard' | 'stun' | 'poison' | 'regen'
  actor: string
  targets: string[]
  projectiles: ProjectileSpec[]
  floats: FloatNumber[]
  shakeTargets: string[]
  flashGuard?: string
  stunEnemy?: boolean
  hpAfter: Record<string, number>
  impactDelayMs: number
  durationMs: number
}

export type PlaybackPlan = {
  initialHp: Record<string, number>
  finalHp: Record<string, number>
  steps: PlaybackStep[]
  truncated: boolean
  totalTurns: number
  won: boolean
}

const PROJECTILE_MOVES = new Set(['fire-mage', 'nyx', 'storm-mage', 'archer'])
const HEAL_ALL_MOVES = new Set(['bellringer', 'liora'])
const ENEMY_MULTI_MOVES = new Set(['cleave', 'fire-breath'])

function formatDamage(amount: number, crit: boolean) {
  const n = Math.max(1, Math.round(amount))
  return crit ? `CRIT -${n}` : `-${n}`
}

/** Builds deterministic animation steps for up to `maxTurns` turns plus exact final HP across all turns. */
export function buildPlaybackPlan(
  battle: Pick<CampaignBattle, 'lineup' | 'enemy' | 'result'>,
  maxTurns = MAX_PLAYBACK_TURNS,
): PlaybackPlan {
  const initialHp: Record<string, number> = {
    enemy: battle.enemy.maxHp,
    ...Object.fromEntries(battle.lineup.map((card) => [card.id, card.maxHp])),
  }
  const colorByActor = new Map<string, string>(
    battle.lineup.map((card) => [card.id, RARITY_COLOR[card.rarity]]),
  )

  const finalHp: Record<string, number> = { ...initialHp }
  for (const turn of battle.result.turns) {
    for (const action of turn.actions) {
      if (action.kind === 'damage' || action.kind === 'heal') {
        finalHp[action.target] = action.hpAfter
      }
    }
  }

  const steps: PlaybackStep[] = []
  const hp: Record<string, number> = { ...initialHp }
  const playedTurns = battle.result.turns.slice(0, maxTurns)
  let seq = 0

  for (const turn of playedTurns) {
    const { actions } = turn
    let i = 0
    while (i < actions.length) {
      const action = actions[i]

      // Stun ready is folded into the skipped enemy turn animation.
      if (action.kind === 'stun' && action.event === 'ready') {
        i++
        continue
      }

      // Storm Mage bolts: group consecutive storm-mage hits into 3 circles 80 ms apart.
      if (action.kind === 'damage' && action.move === 'storm-mage') {
        const group: Extract<BattleAction, { kind: 'damage' }>[] = []
        while (i < actions.length) {
          const next = actions[i]
          if (next.kind !== 'damage' || next.move !== 'storm-mage' || next.actor !== action.actor) break
          group.push(next)
          i++
        }
        for (const hit of group) hp[hit.target] = hit.hpAfter
        const stepId = `s-${seq++}`
        const color = colorByActor.get(action.actor) ?? RARITY_COLOR.common
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'projectile',
          actor: action.actor,
          targets: [action.target],
          projectiles: group.map((hit, idx) => ({
            id: `${stepId}-p-${idx}`,
            from: hit.actor,
            to: hit.target,
            color,
            delayMs: idx * BOLT_GAP_MS,
            durationMs: PROJECTILE_MS,
          })),
          floats: group.map((hit, idx) => ({
            id: `${stepId}-f-${idx}`,
            target: hit.target,
            text: formatDamage(hit.amount, hit.crit),
            tone: hit.crit ? 'crit' : 'damage',
            delayMs: idx * BOLT_GAP_MS + PROJECTILE_MS - 40,
          })),
          shakeTargets: [action.target],
          hpAfter: { ...hp },
          impactDelayMs: PROJECTILE_MS - 40,
          durationMs: PROJECTILE_MS + (group.length - 1) * BOLT_GAP_MS + 260,
        })
        continue
      }

      // Single projectile moves: Fire Mage / Nyx Blast, Archer shot.
      if (action.kind === 'damage' && PROJECTILE_MOVES.has(action.move)) {
        i++
        hp[action.target] = action.hpAfter
        const stepId = `s-${seq++}`
        const color = colorByActor.get(action.actor) ?? RARITY_COLOR.common
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'projectile',
          actor: action.actor,
          targets: [action.target],
          projectiles: [{
            id: `${stepId}-p-0`,
            from: action.actor,
            to: action.target,
            color,
            delayMs: 0,
            durationMs: PROJECTILE_MS,
          }],
          floats: [{
            id: `${stepId}-f-0`,
            target: action.target,
            text: formatDamage(action.amount, action.crit),
            tone: action.crit ? 'crit' : 'damage',
            delayMs: PROJECTILE_MS - 40,
          }],
          shakeTargets: [action.target],
          hpAfter: { ...hp },
          impactDelayMs: PROJECTILE_MS - 40,
          durationMs: PROJECTILE_MS + 260,
        })
        continue
      }

      // Heal-all: group consecutive bellringer / liora heals into one circle per card.
      if (action.kind === 'heal' && HEAL_ALL_MOVES.has(action.move)) {
        const group: Extract<BattleAction, { kind: 'heal' }>[] = []
        while (i < actions.length) {
          const next = actions[i]
          if (next.kind !== 'heal' || next.move !== action.move || next.actor !== action.actor) break
          group.push(next)
          i++
        }
        for (const h of group) hp[h.target] = h.hpAfter
        const stepId = `s-${seq++}`
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'heal',
          actor: action.actor,
          targets: group.map((h) => h.target),
          projectiles: group.map((h, idx) => ({
            id: `${stepId}-p-${idx}`,
            from: h.actor,
            to: h.target,
            color: HEAL_COLOR,
            delayMs: 0,
            durationMs: PROJECTILE_MS,
          })),
          floats: group.flatMap((h, idx) => {
            const n = Math.round(h.amount)
            return n > 0
              ? [{ id: `${stepId}-f-${idx}`, target: h.target, text: `+${n}`, tone: 'heal' as const, delayMs: PROJECTILE_MS - 40 }]
              : []
          }),
          shakeTargets: [],
          hpAfter: { ...hp },
          impactDelayMs: PROJECTILE_MS - 40,
          durationMs: PROJECTILE_MS + 260,
        })
        continue
      }

      // Enemy regeneration (self heal, no projectile).
      if (action.kind === 'heal' && action.move === 'regeneration') {
        i++
        hp[action.target] = action.hpAfter
        const stepId = `s-${seq++}`
        const n = Math.round(action.amount)
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'regen',
          actor: action.actor,
          targets: [action.target],
          projectiles: [],
          floats: n > 0 ? [{ id: `${stepId}-f-0`, target: action.target, text: `+${n}`, tone: 'heal', delayMs: 0 }] : [],
          shakeTargets: [],
          hpAfter: { ...hp },
          impactDelayMs: 0,
          durationMs: 360,
        })
        continue
      }

      // Single-target heal (Cleric / basic heal).
      if (action.kind === 'heal') {
        i++
        hp[action.target] = action.hpAfter
        const stepId = `s-${seq++}`
        const n = Math.round(action.amount)
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'heal',
          actor: action.actor,
          targets: [action.target],
          projectiles: [{
            id: `${stepId}-p-0`,
            from: action.actor,
            to: action.target,
            color: HEAL_COLOR,
            delayMs: 0,
            durationMs: PROJECTILE_MS,
          }],
          floats: n > 0 ? [{ id: `${stepId}-f-0`, target: action.target, text: `+${n}`, tone: 'heal', delayMs: PROJECTILE_MS - 40 }] : [],
          shakeTargets: [],
          hpAfter: { ...hp },
          impactDelayMs: PROJECTILE_MS - 40,
          durationMs: PROJECTILE_MS + 260,
        })
        continue
      }

      // Poison tick on front card.
      if (action.kind === 'damage' && action.move === 'poison') {
        i++
        hp[action.target] = action.hpAfter
        const stepId = `s-${seq++}`
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'poison',
          actor: action.actor,
          targets: [action.target],
          projectiles: [],
          floats: [{ id: `${stepId}-f-0`, target: action.target, text: formatDamage(action.amount, false), tone: 'damage', delayMs: 0 }],
          shakeTargets: [action.target],
          hpAfter: { ...hp },
          impactDelayMs: 0,
          durationMs: 360,
        })
        continue
      }

      // Enemy multi-target attack (Cleave, Fire Breath).
      if (action.kind === 'damage' && action.actor === 'enemy' && ENEMY_MULTI_MOVES.has(action.move)) {
        const group: Extract<BattleAction, { kind: 'damage' }>[] = []
        while (i < actions.length) {
          const next = actions[i]
          if (next.kind !== 'damage' || next.actor !== 'enemy' || next.move !== action.move) break
          group.push(next)
          i++
        }
        for (const hit of group) hp[hit.target] = hit.hpAfter
        const stepId = `s-${seq++}`
        const targets = group.map((h) => h.target)
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'attack',
          actor: 'enemy',
          targets,
          projectiles: [],
          floats: group.map((hit, idx) => ({
            id: `${stepId}-f-${idx}`,
            target: hit.target,
            text: formatDamage(hit.amount, hit.crit),
            tone: 'damage',
            delayMs: ATTACK_MS / 2,
          })),
          shakeTargets: targets,
          hpAfter: { ...hp },
          impactDelayMs: ATTACK_MS / 2,
          durationMs: 440,
        })
        continue
      }

      // Guard ready or blocked.
      if (action.kind === 'guard') {
        i++
        const stepId = `s-${seq++}`
        const blocked = action.event === 'blocked'
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'guard',
          actor: blocked ? 'enemy' : action.actor,
          targets: [action.target],
          projectiles: [],
          floats: [{
            id: `${stepId}-f-0`,
            target: action.target,
            text: blocked ? 'Blocked' : 'Guard',
            tone: 'status',
            delayMs: blocked ? ATTACK_MS / 2 : 0,
          }],
          shakeTargets: [],
          flashGuard: action.target,
          hpAfter: { ...hp },
          impactDelayMs: blocked ? ATTACK_MS / 2 : 0,
          durationMs: blocked ? 440 : 360,
        })
        continue
      }

      // Stun skipped enemy attack.
      if (action.kind === 'stun' && action.event === 'skipped') {
        i++
        const stepId = `s-${seq++}`
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'stun',
          actor: 'enemy',
          targets: ['enemy'],
          projectiles: [],
          floats: [{ id: `${stepId}-f-0`, target: 'enemy', text: 'Stunned', tone: 'status', delayMs: 0 }],
          shakeTargets: [],
          stunEnemy: true,
          hpAfter: { ...hp },
          impactDelayMs: 0,
          durationMs: 460,
        })
        continue
      }

      // Standard melee attack (plain attack, Swordsman hit, Kael hit, enemy attack).
      if (action.kind === 'damage') {
        i++
        hp[action.target] = action.hpAfter
        const stepId = `s-${seq++}`
        steps.push({
          id: stepId,
          turn: turn.number,
          kind: 'attack',
          actor: action.actor,
          targets: [action.target],
          projectiles: [],
          floats: [{
            id: `${stepId}-f-0`,
            target: action.target,
            text: formatDamage(action.amount, action.crit),
            tone: action.crit ? 'crit' : 'damage',
            delayMs: ATTACK_MS / 2,
          }],
          shakeTargets: [action.target],
          hpAfter: { ...hp },
          impactDelayMs: ATTACK_MS / 2,
          durationMs: 420,
        })
        continue
      }

      i++
    }
  }

  return {
    initialHp,
    finalHp,
    steps,
    truncated: battle.result.turns.length > maxTurns,
    totalTurns: battle.result.turns.length,
    won: battle.result.won,
  }
}
