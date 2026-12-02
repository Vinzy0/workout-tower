import { WORLDS, type Skill } from '../balance'
import type { Card } from '../cards'
import { tintOutfit, type SpriteLayer } from '../spritePixels'
import { ROLE_BODIES } from './bodies'
import {
  BROOD_MOTHER_OVERLAY, DEMON, DEMON_LORD_OVERLAY, DRAGON, ELDER_DRAGON_OVERLAY,
  ORC, ORC_WARLORD_OVERLAY, SPIDER, TROLL, TROLL_CHIEFTAIN_OVERLAY, WRAITH, WRAITH_QUEEN_OVERLAY,
} from './enemies'
import { LEGENDARY_PORTRAITS } from './legendaries'
import { SKELETON, SKELETON_KING, SKELETON_KING_OVERLAY } from './skeleton'
import { STYLE_LAYERS } from './styles'

const PORTRAITS: Record<Skill, SpriteLayer> = { ...STYLE_LAYERS, ...LEGENDARY_PORTRAITS }

export function cardPortrait({ role, skill, rarity }: Pick<Card, 'role' | 'skill' | 'rarity'>): SpriteLayer[] {
  const portrait = PORTRAITS[skill]
  return rarity === 'legendary' ? [portrait] : [ROLE_BODIES[role], tintOutfit(portrait, rarity)]
}

const ENEMY_ART = {
  Skeleton: { body: SKELETON, overlay: SKELETON_KING_OVERLAY, elite: { b: '#59688e', n: '#829ac5', w: '#c0d7f3' } },
  Orc: { body: ORC, overlay: ORC_WARLORD_OVERLAY, elite: { s: '#533f73', m: '#8862aa', h: '#c594db' } },
  Wraith: { body: WRAITH, overlay: WRAITH_QUEEN_OVERLAY, elite: { s: '#4d416a', m: '#91679a', h: '#dfa4bf' } },
  Spider: { body: SPIDER, overlay: BROOD_MOTHER_OVERLAY, elite: { s: '#414c38', m: '#657f49', h: '#99b86b' } },
  Troll: { body: TROLL, overlay: TROLL_CHIEFTAIN_OVERLAY, elite: { s: '#434d6d', m: '#6b79a0', h: '#a9bace' } },
  Demon: { body: DEMON, overlay: DEMON_LORD_OVERLAY, elite: { s: '#443768', m: '#7250a1', h: '#b58ddf' } },
  Dragon: { body: DRAGON, overlay: ELDER_DRAGON_OVERLAY, elite: { s: '#603d37', m: '#985448', h: '#da9263' } },
} satisfies Record<(typeof WORLDS)[number]['enemy'], {
  body: SpriteLayer
  overlay: SpriteLayer
  elite: SpriteLayer['palette']
}>

function darken(layer: SpriteLayer): SpriteLayer {
  const palette = Object.fromEntries(Object.entries(layer.palette).map(([key, color]) => {
    const rgb = [1, 3, 5].map((start) => Math.round(parseInt(color.slice(start, start + 2), 16) * 0.82)
      .toString(16).padStart(2, '0')).join('')
    return [key, '#' + rgb]
  }))
  return { pixels: layer.pixels, palette }
}

const ELITE_SUFFIX = / [IVXLCDM]+$/
const ENEMY_PORTRAITS = new Map<string, { normal: readonly SpriteLayer[]; elite: readonly SpriteLayer[] }>()
for (const { enemy, boss } of WORLDS) {
  const { body, overlay, elite } = ENEMY_ART[enemy]
  const eliteBody = { pixels: body.pixels, palette: { ...body.palette, ...elite } }
  ENEMY_PORTRAITS.set(enemy, { normal: [body], elite: [eliteBody] })
  ENEMY_PORTRAITS.set(boss, {
    normal: [enemy === 'Skeleton' ? SKELETON_KING : darken(body), overlay],
    elite: [darken(eliteBody), overlay],
  })
}

export function enemyPortrait(name: string): readonly SpriteLayer[] | undefined {
  const baseName = name.replace(ELITE_SUFFIX, '')
  const portrait = ENEMY_PORTRAITS.get(baseName)
  return baseName === name ? portrait?.normal : portrait?.elite
}
