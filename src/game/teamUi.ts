import type { Role, Settings } from '../core/types'
import { DEFAULT_ORDER, RARITY_MULT } from './balance'
import type { GameState, TeamCard } from './team'

export type TeamSettings = NonNullable<Settings['team']>

export function teamHeadline(state: Pick<GameState, 'world' | 'stage' | 'victoryLap' | 'bossGate'>): string {
  if (state.victoryLap) return 'Victory lap'
  if (state.bossGate) return 'Boss gate'
  return `World ${state.world} · stage ${state.world}-${state.stage}`
}

export function normalizeOrder(order?: readonly Role[]): Role[] {
  const valid = (order ?? []).filter((role) => DEFAULT_ORDER.includes(role))
  return [...new Set([...valid, ...DEFAULT_ORDER])]
}

export function reorderRoles(order: readonly Role[], fromIndex: number, toIndex: number): Role[] {
  const list = normalizeOrder(order)
  if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) {
    return list
  }
  const next = [...list]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return next
}

export function moveRole(order: readonly Role[], role: Role, delta: -1 | 1): Role[] {
  const list = normalizeOrder(order)
  const index = list.indexOf(role)
  return index === -1 ? list : reorderRoles(list, index, index + delta)
}

export function setRolePick(team: Settings['team'], role: Role, cardId: string): TeamSettings {
  return {
    ...(team ?? {}),
    picks: { ...(team?.picks ?? {}), [role]: cardId },
  }
}

export function setTeamOrder(team: Settings['team'], order: readonly Role[]): TeamSettings {
  return {
    ...(team ?? {}),
    order: normalizeOrder(order),
  }
}

/** Sorts owned cards of one role: strongest power first, then rarity, era, stars, name. */
export function sortRoleCards(cards: readonly TeamCard[], role: Role): TeamCard[] {
  return cards
    .filter((card) => card.role === role)
    .sort(
      (a, b) =>
        b.power - a.power
        || RARITY_MULT[b.rarity] - RARITY_MULT[a.rarity]
        || b.era - a.era
        || b.stars - a.stars
        || a.name.localeCompare(b.name),
    )
}
