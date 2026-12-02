import { describe, expect, it } from 'vitest'
import { RARITIES } from '../core/types'
import { ROLE_BODIES } from './art/bodies'
import { CRATE_BODY, CRATE_GLOW, CRATE_GOLD, CRATE_LID, CRATE_LIGHT } from './art/crate'
import { LEGENDARY_PORTRAITS } from './art/legendaries'
import { cardPortrait, enemyPortrait } from './art/portraits'
import { SKELETON, SKELETON_KING, SKELETON_KING_OVERLAY } from './art/skeleton'
import { STYLE_LAYERS } from './art/styles'
import { CARDS, SKILL_TEXT } from './cards'
import { composeSprite, RARITY_COLOR, tintOutfit, type SpriteLayer } from './spritePixels'

const SPRITES: Record<string, SpriteLayer> = {
  ...ROLE_BODIES, ...STYLE_LAYERS, ...LEGENDARY_PORTRAITS, SKELETON, SKELETON_KING, SKELETON_KING_OVERLAY,
  CRATE_BODY, CRATE_LID, CRATE_LIGHT, CRATE_GLOW,
  goldenBody: { ...CRATE_BODY, palette: CRATE_GOLD },
  goldenLid: { ...CRATE_LID, palette: CRATE_GOLD },
}

describe('sprite art', () => {
  it.each(Object.entries(SPRITES))('%s has 32×32 pixels with known colors', (_, { pixels, palette }) => {
    expect(pixels).toHaveLength(32)
    for (const row of pixels) expect(row).toHaveLength(32)
    for (const pixel of new Set(pixels.join(''))) {
      expect(pixel === '.' || Object.hasOwn(palette, pixel), `Unknown pixel key: ${pixel}`).toBe(true)
    }
  })

  it('selects a portrait and skill text for all 36 cards', () => {
    for (const card of CARDS) {
      const layers = cardPortrait(card)
      expect(layers).toHaveLength(card.rarity === 'legendary' ? 1 : 2)
      if (card.rarity !== 'legendary') expect(layers[0]).toBe(ROLE_BODIES[card.role])
      expect(composeSprite(layers).some(Boolean)).toBe(true)
      expect(SKILL_TEXT[card.skill].length).toBeGreaterThan(0)
    }
  })

  it('selects World 1 enemy portraits with the boss overlay on top', () => {
    expect(enemyPortrait('Skeleton')).toEqual([SKELETON])
    expect(enemyPortrait('Skeleton King')).toEqual([SKELETON_KING, SKELETON_KING_OVERLAY])
    expect(enemyPortrait('Unknown')).toBeUndefined()
  })
})

describe('sprite composition', () => {
  it('paints later pixels over earlier ones and lets transparency through', () => {
    const layer = (row: string, color: string): SpriteLayer => ({
      pixels: [row.padEnd(32, '.'), ...Array<string>(31).fill('.'.repeat(32))],
      palette: { x: color },
    })
    const body = layer('xx', '#884455')
    const outfit = layer('.xx', '#335577')
    expect(composeSprite([body, outfit]).slice(0, 4)).toEqual(['#884455', '#335577', '#335577', undefined])
    expect(composeSprite([outfit, body]).slice(0, 4)).toEqual(['#884455', '#884455', '#335577', undefined])
  })

  it('dyes the outfit with the rarity color and preserves weapon colors', () => {
    expect(RARITY_COLOR).toEqual({
      common: '#A9ABAF', uncommon: '#8FBF88', rare: '#8DB0E6', epic: '#A996E6', legendary: '#D9BE55',
    })
    const style = STYLE_LAYERS.swordsman
    for (const rarity of RARITIES) {
      const dyed = tintOutfit(style, rarity)
      expect(dyed.pixels).toBe(style.pixels)
      expect(dyed.palette).toMatchObject({ o: RARITY_COLOR[rarity], w: style.palette.w, l: style.palette.l })
    }
    expect(tintOutfit(style, 'rare').palette).toMatchObject({ h: '#b5ccef', s: '#4e617f' })
    expect(style.palette.o).toBe('#a9abaf')
    expect(composeSprite(cardPortrait({ role: 'fighter', skill: 'swordsman', rarity: 'rare' })))
      .not.toEqual(composeSprite(cardPortrait({ role: 'fighter', skill: 'swordsman', rarity: 'epic' })))
  })
})
