import { RARITIES, type Rarity, type Role } from '../core/types'
import type { Skill } from './balance'

type Style = { id: Skill; name: string }
const STYLES = {
  fighter: [{ id: 'swordsman', name: 'Swordsman' }, { id: 'archer', name: 'Archer' }],
  mage: [{ id: 'fire-mage', name: 'Fire Mage' }, { id: 'storm-mage', name: 'Storm Mage' }],
  tank: [{ id: 'shieldbearer', name: 'Shieldbearer' }, { id: 'hammerguard', name: 'Hammerguard' }],
  healer: [{ id: 'cleric', name: 'Cleric' }, { id: 'bellringer', name: 'Bellringer' }],
} as const satisfies Record<Role, readonly [Style, Style]>
const LEGENDARIES = {
  fighter: { id: 'kael', name: 'Champion Kael' },
  mage: { id: 'nyx', name: 'Starcaller Nyx' },
  tank: { id: 'borra', name: 'Ironhide Borra' },
  healer: { id: 'liora', name: 'Saint Liora' },
} as const satisfies Record<Role, Style>

export type Card = { id: string; name: string; role: Role; rarity: Rarity; skill: Skill }
const define = (role: Role, style: Style, rarity: Rarity): Card => ({
  id: rarity === 'legendary' ? style.id : `${style.id}-${rarity}`,
  name: style.name, role, rarity, skill: style.id,
})

const ROLES = Object.keys(STYLES) as Role[]
export const CARDS: readonly Card[] = ROLES.flatMap((role) => [
  ...STYLES[role].flatMap((style) => RARITIES.filter((rarity) => rarity !== 'legendary')
    .map((rarity) => define(role, style, rarity))),
  define(role, LEGENDARIES[role], 'legendary'),
])

export const STARTERS = Object.fromEntries(ROLES.map((role) => [role,
  CARDS.find((card) => card.skill === STYLES[role][0].id && card.rarity === 'common')!,
])) as Record<Role, Card>
