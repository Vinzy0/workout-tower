import { WORLDS, type Skill } from '../balance'
import type { Card } from '../cards'
import { tintOutfit, type SpriteLayer } from '../spritePixels'
import { ROLE_BODIES } from './bodies'
import { LEGENDARY_PORTRAITS } from './legendaries'
import { SKELETON, SKELETON_KING, SKELETON_KING_OVERLAY } from './skeleton'
import { STYLE_LAYERS } from './styles'

const PORTRAITS: Record<Skill, SpriteLayer> = { ...STYLE_LAYERS, ...LEGENDARY_PORTRAITS }

export function cardPortrait({ role, skill, rarity }: Pick<Card, 'role' | 'skill' | 'rarity'>): SpriteLayer[] {
  const portrait = PORTRAITS[skill]
  return rarity === 'legendary' ? [portrait] : [ROLE_BODIES[role], tintOutfit(portrait, rarity)]
}

const SKELETON_LAYERS = [SKELETON]
const KING_LAYERS = [SKELETON_KING, SKELETON_KING_OVERLAY]

export function enemyPortrait(name: string): readonly SpriteLayer[] | undefined {
  if (name === WORLDS[0].boss) return KING_LAYERS
  if (name === WORLDS[0].enemy) return SKELETON_LAYERS
}
