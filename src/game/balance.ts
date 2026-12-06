import type { Rarity, Role } from '../core/types'

export const DEFAULT_ORDER = ['tank', 'fighter', 'mage', 'healer'] as const
export const RARITY_MULT: Readonly<Record<Rarity, number>> = {
  common: 1, uncommon: 1.15, rare: 1.3, epic: 1.5, legendary: 1.8,
}
export const CARD = {
  basePower: 4, powerPerLevel: 2, eraStep: 0.25, starStep: 0.1, maxStars: 5,
  tiredDays: 21, tiredMult: 0.6, heal: 0.5, healerAura: 1,
} as const
export const ROLE_STATS: Readonly<Record<Role, { atk: number; def: number; hp: number }>> = {
  tank: { atk: 0.3, def: 0.8, hp: 4 },
  fighter: { atk: 1, def: 0.25, hp: 2 },
  mage: { atk: 0.6, def: 0.2, hp: 1.6 },
  healer: { atk: 0.25, def: 0.3, hp: 2 },
}

export const SKILLS = {
  swordsman: { every: 3, hits: 2 },
  archer: { every: 2 },
  'fire-mage': { every: 3, power: 1.5 },
  'storm-mage': { every: 3, hits: 3, power: 0.6 },
  shieldbearer: { every: 3 },
  hammerguard: { every: 3 },
  cleric: { threshold: 0.5, heal: 1.5 },
  bellringer: { every: 3, heal: 0.5 },
  kael: { every: 2, hits: 2 },
  nyx: { every: 2, power: 1.5 },
  borra: { damageTaken: 0.7 },
  liora: { heal: 0.6 },
} as const
export type Skill = keyof typeof SKILLS

/** Brewed by a cardio session for the next campaign battle: Iron after a "team fell" loss, else Power. */
export const POTION = { power: 0.15, iron: 0.25 } as const

export const BOSS_STAGE = 10
export const ENEMY_STATS = { baseHp: 60, hpPerStage: 32, baseAtk: 12, atkPerStage: 12, defPerStage: 2 } as const
export const BATTLE = { maxTurns: 30, crit: 2, defenseMult: 0.5, minDamage: 1 } as const
export const TWISTS = {
  none: {},
  heavy: { atk: 1.3, hp: 0.85 },
  ethereal: { plainDamage: 0.5 },
  poison: { hp: 0.05 },
  regeneration: { hp: 0.05 },
  cleave: { targets: 2 },
  'fire-breath': { every: 3, atk: 0.5 },
} as const
export type Twist = keyof typeof TWISTS

export const WORLDS = [
  { enemy: 'Skeleton', boss: 'Skeleton King', twist: 'none' },
  { enemy: 'Orc', boss: 'Orc Warlord', twist: 'heavy' },
  { enemy: 'Wraith', boss: 'Wraith Queen', twist: 'ethereal' },
  { enemy: 'Spider', boss: 'Brood Mother', twist: 'poison' },
  { enemy: 'Troll', boss: 'Troll Chieftain', twist: 'regeneration' },
  { enemy: 'Demon', boss: 'Demon Lord', twist: 'cleave' },
  { enemy: 'Dragon', boss: 'Elder Dragon', twist: 'fire-breath' },
] as const
