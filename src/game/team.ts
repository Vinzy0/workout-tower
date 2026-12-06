import { deriveBag, focusOptions, seasonOf, SEASON_WEEKS } from '../core/drops'
import { MUSCLE_ROLE } from '../core/muscles'
import { pick, rng } from '../core/rng'
import { addWeeks } from '../core/tower'
import type { Drop, Muscle, Rarity, Role, Settings } from '../core/types'
import { BOSS_STAGE, CARD, POTION, DEFAULT_ORDER, RARITY_MULT, ROLE_STATS } from './balance'
import { enemyFor, enemyStats, simulate, type BattleResult, type CombatCard, type Enemy } from './battle'
import { CARDS, STARTERS, type Card } from './cards'

export type OwnedCard = Card & { stars: number; era: number }
export type TeamCard = OwnedCard & CombatCard & { level: number; tired: boolean }
export type Pull = {
  dropId: string
  at: number
  extra: boolean
  source?: 'drop' | 'boss-rush'
  card: OwnedCard
  isNew: boolean
  bonusLevel: boolean
}
export type LossReason = { role: Role; level: number; message: string; muscles: readonly Muscle[]; trainMuscle?: Muscle }
export type Potion = { kind: 'power' | 'iron'; label: string }
export type CampaignBattle = {
  dropId: string; at: number; world: number; stage: number; lineup: TeamCard[]
  enemy: Enemy; crit: boolean; result: BattleResult; lossReason?: LossReason; potion?: Potion
}
export type GameState = ReturnType<typeof deriveGame>
export type PullPreview = { card: TeamCard; isNew: boolean; bonusLevel: boolean; label: 'New!' | '+1 star' | '+1 level' }

export type GameSettings = Pick<Settings, 'team' | 'dropSeed' | 'gear' | 'bossRush'>
const DAY_MS = 24 * 60 * 60 * 1000
const eraMult = (era: number) => 1 + CARD.eraStep * (era - 1)
const starMult = (stars: number) => 1 + CARD.starStep * (stars - 1)
// Rarity and era have at most two decimal places each, and stars have one.
const score = (card: OwnedCard) => Math.round(100_000 * RARITY_MULT[card.rarity] * eraMult(card.era) * starMult(card.stars))
const roleFor = (muscle: Muscle) => Object.hasOwn(MUSCLE_ROLE, muscle) ? MUSCLE_ROLE[muscle] : undefined
const effectiveEnemy = (enemy: Enemy): Enemy => ({ ...enemy, ...enemyStats(enemy, enemy.twist) })

export function pullCard(dropId: string, muscles: readonly Muscle[], rarity: Rarity): Card | undefined {
  const roles = muscles.map(roleFor).filter((role) => role != null)
  if (roles.length === 0) return undefined
  const role = pick(roles, rng(`${dropId}|pull`))
  const candidates = CARDS.filter((card) => card.role === role && card.rarity === rarity)
  return pick(candidates, rng(`${dropId}|style`))
}

/** Deterministic Boss Rush reward pull (PRD 2.14): rarity at least rare, role seeded from dropSeed|rush|season|i. */
export function bossRushPull(dropSeed: string, season: number, index: number): Card {
  const seed = `${dropSeed}|rush|${season}|${index}`
  const role = pick(DEFAULT_ORDER, rng(seed))
  const roll = Math.floor(rng(`${seed}|rarity`)() * 100)
  const rarity: Rarity = roll >= 97 ? 'legendary' : roll >= 82 ? 'epic' : 'rare'
  const candidates = CARDS.filter((card) => card.role === role && card.rarity === rarity)
  return pick(candidates, rng(`${seed}|style`))
}

const LOSS_TRAINING = {
  tank: { name: 'Tank', area: 'Core and back', muscles: ['core', 'back'] },
  healer: { name: 'Healer', area: 'Legs', muscles: ['quads', 'hams'] },
  fighter: { name: 'Fighter', area: 'Arms', muscles: ['biceps', 'triceps'] },
  mage: { name: 'Mage', area: 'Chest and shoulders', muscles: ['chest', 'shoulders'] },
} as const

function explainLoss(loss: 'team-fell' | 'turn-limit', levels: Record<Role, number>, eligible: readonly Muscle[]): LossReason {
  const [first, second] = loss === 'team-fell' ? ['tank', 'healer'] as const : ['fighter', 'mage'] as const
  const role = levels[first] <= levels[second] ? first : second
  const { name, area, muscles } = LOSS_TRAINING[role]
  return {
    role, level: levels[role], message: `Your ${name} is level ${levels[role]}. ${area} are undertrained.`,
    muscles, trainMuscle: muscles.find((muscle) => eligible.includes(muscle)),
  }
}

export const POTION_TEXT = {
  power: { name: 'Power potion', effect: `+${Math.round(POTION.power * 100)}% attack` },
  iron: { name: 'Iron potion', effect: `+${Math.round(POTION.iron * 100)}% defense` },
} as const

/** What a cardio session brews now: Iron if the last campaign battle was lost with the team falling, else Power. */
export function nextPotion(battles: readonly CampaignBattle[]): Potion {
  const prev = battles.at(-1)?.result
  const kind = prev && !prev.won && prev.loss === 'team-fell' ? 'iron' : 'power'
  return { kind, label: `${POTION_TEXT[kind].name}: ${POTION_TEXT[kind].effect}` }
}

/**
 * Replays campaign clears against the current team settings, using the cards owned at each clear.
 * `cardioAt` = finish times of cardio sessions: any between two cleared drops brews one potion for the later drop's battle.
 */
export function deriveGame(drops: readonly Drop[], settings: GameSettings, now: number, cardioAt: readonly number[] = []) {
  const live = drops.filter((drop) => !drop.deleted && drop.openedAt <= now)
  const cleared = live.flatMap((drop) => drop.partial || drop.clearedAt == null || drop.clearedAt > now
    ? [] : [{ ...drop, clearedAt: drop.clearedAt }])
    .sort((a, b) => a.clearedAt - b.clearedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const firstClearAt = cleared[0]?.clearedAt ?? now
  const season = seasonOf(live, now)
  const opensAt = (world: number) => addWeeks(season.epoch, (world - 1) * SEASON_WEEKS)
  const levels: Record<Role, number> = { tank: 0, fighter: 0, mage: 0, healer: 0 }
  const lastTrained: Partial<Record<Role, number>> = {}
  const owned = new Map<string, OwnedCard>()
  const defaults = { ...STARTERS } as Record<Role, OwnedCard>
  for (const role of DEFAULT_ORDER) {
    const card = { ...STARTERS[role], era: 1, stars: 1 }
    owned.set(card.id, card)
    defaults[role] = card
  }
  const order = [...new Set([...(settings.team?.order ?? []), ...DEFAULT_ORDER])]
    .filter((role) => DEFAULT_ORDER.includes(role))
  const pulls: Pull[] = []
  const battles: CampaignBattle[] = []
  let eligible: Muscle[] | undefined
  let world = 1
  let stage = 1
  let lastClearAt = -Infinity

  const collectCard = (
    card: Card | undefined,
    meta: { dropId: string; at: number; extra: boolean; source?: 'drop' | 'boss-rush' },
  ) => {
    if (!card) return
    const prior = owned.get(card.id)
    const bonusLevel = prior?.stars === CARD.maxStars
    const copy = { ...card, stars: Math.min(CARD.maxStars, (prior?.stars ?? 0) + 1), era: Math.max(world, prior?.era ?? world) }
    owned.set(card.id, copy)
    if (bonusLevel) levels[card.role]++
    if (score(copy) >= score(defaults[card.role])) defaults[card.role] = copy
    pulls.push({ ...meta, card: copy, isNew: !prior, bonusLevel })
  }

  const collect = (drop: Drop & { clearedAt: number }, extra = false) => {
    const card = pullCard(extra ? `${drop.id}|bonus` : drop.id, drop.muscles, drop.rarity)
    collectCard(card, { dropId: drop.id, at: drop.clearedAt, extra, source: 'drop' })
  }

  const tiredAt = (at: number) => Object.fromEntries(DEFAULT_ORDER.map((role) => [role,
    at - (lastTrained[role] ?? firstClearAt) >= CARD.tiredDays * DAY_MS,
  ])) as Record<Role, boolean>

  const teamAt = (at: number) => {
    const tired = tiredAt(at)
    const picks = order.map((role) => {
      const selectedId = settings.team?.picks?.[role]
      const selected = selectedId ? owned.get(selectedId) : undefined
      return selected?.role === role ? selected : defaults[role]
    })
    const powerFor = (card: OwnedCard) => (CARD.basePower + CARD.powerPerLevel * levels[card.role])
      * RARITY_MULT[card.rarity] * eraMult(card.era) * starMult(card.stars) * (tired[card.role] ? CARD.tiredMult : 1)
    const aura = CARD.healerAura * powerFor(picks.find((card) => card.role === 'healer')!)
    const statsFor = (card: OwnedCard): TeamCard => {
      const { role } = card
      const power = powerFor(card)
      const lean = ROLE_STATS[role]
      return { ...card, level: levels[role], tired: tired[role], power,
        atk: lean.atk * power, def: lean.def * power, maxHp: lean.hp * power + aura }
    }
    return { lineup: picks.map(statsFor), tired, statsFor }
  }

  const advanceWorld = (at: number) => {
    if (stage > BOSS_STAGE && at >= opensAt(world + 1)) {
      world++
      stage = 1
    }
  }

  type TimelineEvent =
    | { kind: 'drop'; at: number; drop: Drop & { clearedAt: number } }
    | { kind: 'rush'; at: number; seasonIndex: number; beaten: number }

  const rushEvents: TimelineEvent[] = Object.entries(settings.bossRush ?? {}).flatMap(([key, entry]) => {
    if (!/^\d+$/.test(key) || !entry || entry.beaten <= 0 || entry.at > now) return []
    return [{ kind: 'rush', at: entry.at, seasonIndex: Number(key), beaten: entry.beaten }]
  })

  const timeline: TimelineEvent[] = [
    ...cleared.map((drop): TimelineEvent => ({ kind: 'drop', at: drop.clearedAt, drop })),
    ...rushEvents,
  ].sort((a, b) => {
    if (a.at !== b.at) return a.at - b.at
    if (a.kind !== b.kind) return a.kind === 'drop' ? -1 : 1
    if (a.kind === 'drop' && b.kind === 'drop') return a.drop.id < b.drop.id ? -1 : a.drop.id > b.drop.id ? 1 : 0
    if (a.kind === 'rush' && b.kind === 'rush') return a.seasonIndex - b.seasonIndex
    return 0
  })

  for (const event of timeline) {
    if (event.kind === 'rush') {
      advanceWorld(event.at)
      for (let i = 0; i < event.beaten; i++) {
        collectCard(bossRushPull(settings.dropSeed ?? '', event.seasonIndex, i), {
          dropId: `rush:${event.seasonIndex}:${i}`,
          at: event.at,
          extra: false,
          source: 'boss-rush',
        })
      }
      continue
    }

    const { drop } = event
    const at = drop.clearedAt
    const brewed = cardioAt.some((t) => t > lastClearAt && t <= at)
    lastClearAt = at
    advanceWorld(at)
    for (const muscle of drop.muscles) {
      const role = roleFor(muscle)
      if (!role) continue
      levels[role]++
      lastTrained[role] = at
    }
    collect(drop)
    if (stage > BOSS_STAGE) {
      collect(drop, true)
      continue
    }

    const potion = brewed ? nextPotion(battles) : undefined
    const lineup = teamAt(at).lineup.map((card) => !potion ? card
      : potion.kind === 'iron' ? { ...card, def: card.def * (1 + POTION.iron) } : { ...card, atk: card.atk * (1 + POTION.power) })
    const baseEnemy = enemyFor(world, stage)
    const crit = Boolean(drop.prs?.length)
    const result = simulate(lineup, baseEnemy, baseEnemy.twist, crit)
    const battle: CampaignBattle = { dropId: drop.id, at, world, stage, lineup, enemy: effectiveEnemy(baseEnemy), crit, result }
    if (potion) battle.potion = potion
    if (!result.won) {
      eligible ??= focusOptions(deriveBag(cleared, settings.dropSeed ?? ''), settings.gear)
      battle.lossReason = explainLoss(result.loss, levels, eligible)
    }
    battles.push(battle)
    if (result.won) stage++
    advanceWorld(at)
  }

  advanceWorld(now)
  const { lineup, tired, statsFor } = teamAt(now)
  const victoryLap = stage > BOSS_STAGE
  const bossGate = stage === BOSS_STAGE && now >= opensAt(world + 1)
  const enemy = victoryLap ? undefined : effectiveEnemy(enemyFor(world, stage))
  const beatenBosses = victoryLap ? world : world - 1
  return {
    owned: [...owned.values()].map(statsFor), levels, tired, lineup, season, world, stage,
    victoryLap, bossGate, enemy, beatenBosses, pulls, battles,
  }
}

/** Previews the card an open drop will pull once cleared, without changing game state. */
export function previewPull(drop: Pick<Drop, 'id' | 'muscles' | 'rarity'>, game: GameState): PullPreview | undefined {
  const pulled = pullCard(drop.id, drop.muscles, drop.rarity)
  if (!pulled) return undefined
  const prior = game.owned.find((card) => card.id === pulled.id)
  const isNew = !prior
  const bonusLevel = prior?.stars === CARD.maxStars
  const stars = Math.min(CARD.maxStars, (prior?.stars ?? 0) + 1)
  const era = Math.max(game.world, prior?.era ?? game.world)
  const level = game.levels[pulled.role]
  const tired = game.tired[pulled.role]
  const power = (CARD.basePower + CARD.powerPerLevel * level)
    * RARITY_MULT[pulled.rarity] * eraMult(era) * starMult(stars) * (tired ? CARD.tiredMult : 1)
  const healerPower = game.lineup.find((card) => card.role === 'healer')?.power ?? power
  const aura = CARD.healerAura * healerPower
  const lean = ROLE_STATS[pulled.role]
  const card: TeamCard = {
    ...pulled, stars, era, level, tired, power,
    atk: lean.atk * power, def: lean.def * power, maxHp: lean.hp * power + aura,
  }
  const label = isNew ? 'New!' : bonusLevel ? '+1 level' : '+1 star'
  return { card, isNew, bonusLevel, label }
}
