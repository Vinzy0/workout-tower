import type { Twist } from './balance'

export const ENEMY_TRAIT_TEXT: Readonly<Record<Twist, string>> = {
  none: 'None',
  heavy: 'Heavy · +30% ATK, −15% max HP',
  ethereal: 'Ethereal · Half damage from plain attacks, full damage from skills.',
  poison: 'Poison · Front card loses 5% of max HP at each turn start.',
  regeneration: 'Regeneration · Restores 5% of max HP at each turn start.',
  cleave: 'Cleave · Attacks hit the front two cards.',
  'fire-breath': 'Fire breath · Every 3rd turn, hits all cards at half ATK instead.',
}
