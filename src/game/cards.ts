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

export const SKILL_TEXT: Readonly<Record<Skill, string>> = {
  swordsman: 'Hits twice every 3 turns.',
  archer: 'Ignores DEF on every 2nd turn.',
  'fire-mage': 'Blasts for 1.5× power every 3 turns.',
  'storm-mage': 'Fires 3 bolts for 0.6× power each every 3 turns.',
  shieldbearer: 'Guards against the next hit every 3 turns.',
  hammerguard: 'Stuns the enemy for its next attack every 3 turns.',
  cleric: 'Heals 50% more when the target is below half HP.',
  bellringer: 'Heals the whole team for half the usual amount every 3 turns.',
  kael: 'Hits twice and ignores DEF on every 2nd turn.',
  nyx: 'Blasts for 1.5× power on every 2nd turn.',
  borra: 'Takes 30% less damage from every hit.',
  liora: 'Heals the whole team for 60% of the usual amount every turn.',
}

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
