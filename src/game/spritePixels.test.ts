import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RARITIES } from '../core/types'
import { ROLE_BODIES } from './art/bodies'
import { CRATE_BODY, CRATE_GLOW, CRATE_GOLD, CRATE_LID, CRATE_LIGHT } from './art/crate'
import * as enemySprites from './art/enemies'
import { LEGENDARY_PORTRAITS } from './art/legendaries'
import { cardPortrait, enemyPortrait } from './art/portraits'
import { SKELETON, SKELETON_KING, SKELETON_KING_OVERLAY } from './art/skeleton'
import { STYLE_LAYERS } from './art/styles'
import { enemyFor } from './battle'
import { Card } from './Card'
import { CARDS, SKILL_TEXT } from './cards'
import { composeSprite, RARITY_COLOR, tintOutfit, type SpriteLayer } from './spritePixels'

const SPRITES: Record<string, SpriteLayer> = {
  ...ROLE_BODIES, ...STYLE_LAYERS, ...LEGENDARY_PORTRAITS, ...enemySprites, SKELETON, SKELETON_KING, SKELETON_KING_OVERLAY,
  CRATE_BODY, CRATE_LID, CRATE_LIGHT, CRATE_GLOW,
  goldenBody: { ...CRATE_BODY, palette: CRATE_GOLD },
  goldenLid: { ...CRATE_LID, palette: CRATE_GOLD },
}

describe('sprite art', () => {
  it.each(Object.entries(SPRITES))('%s has 32×32 pixels with known colors', (_, { pixels, palette }) => {
    expect(pixels).toHaveLength(32)
    for (const row of pixels) expect(row).toHaveLength(32)
    for (const color of Object.values(palette)) expect(color).toMatch(/^#[\da-f]{6}([\da-f]{2})?$/i)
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

  it.each([
    [1, 'Skeleton', 'Skeleton King', 'none', 'None'],
    [2, 'Orc', 'Orc Warlord', 'heavy', 'Heavy · +30% ATK, −15% max HP'],
    [3, 'Wraith', 'Wraith Queen', 'ethereal', 'Ethereal · Half damage from plain attacks, full damage from skills.'],
    [4, 'Spider', 'Brood Mother', 'poison', 'Poison · Front card loses 5% of max HP at each turn start.'],
    [5, 'Troll', 'Troll Chieftain', 'regeneration', 'Regeneration · Restores 5% of max HP at each turn start.'],
    [6, 'Demon', 'Demon Lord', 'cleave', 'Cleave · Attacks hit the front two cards.'],
    [7, 'Dragon', 'Elder Dragon', 'fire-breath', 'Fire breath · Every 3rd turn, hits all cards at half ATK instead.'],
  ])('World %i and its elite repeats have matching names, portraits and traits', (world, foe, boss, twist, trait) => {
    for (const [stage, name] of [[1, foe], [10, boss]] as const) {
      const base = enemyPortrait(name)!
      expect(base).toHaveLength(stage === 1 ? 1 : 2)
      expect(composeSprite(base).some(Boolean)).toBe(true)
      if (stage === 10) {
        const regularBody = enemyPortrait(foe)![0]
        expect(base[0].pixels).toBe(regularBody.pixels)
        expect(base[0].palette).not.toEqual(regularBody.palette)
        expect(base[1].pixels.join('')).toMatch(/[^.]/)
      }

      for (const [offset, suffix] of [[0, ''], [7, ' II'], [14, ' III'], [21, ' IV']] as const) {
        const enemy = enemyFor(world + offset, stage)
        expect(enemy).toMatchObject({ name: name + suffix, twist, boss: stage === 10 })
        const portrait = enemyPortrait(enemy.name)!
        expect(portrait).toHaveLength(base.length)
        expect(portrait.map((layer) => layer.pixels)).toEqual(base.map((layer) => layer.pixels))
        if (offset > 0) expect(composeSprite(portrait)).not.toEqual(composeSprite(base))
        const card = renderToStaticMarkup(createElement(Card, { enemy, level: stage }))
        expect(card).toContain(`>${name}${suffix}</h3>`)
        expect(card).toContain(`>Trait: ${trait}</p>`)
        expect(card).toContain('<canvas')
      }
    }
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
