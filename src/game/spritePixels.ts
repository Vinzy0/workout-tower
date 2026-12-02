import type { Rarity } from '../core/types'

export const SPRITE_SIZE = 32

export const RARITY_COLOR: Readonly<Record<Rarity, string>> = {
  common: '#A9ABAF',
  uncommon: '#8FBF88',
  rare: '#8DB0E6',
  epic: '#A996E6',
  legendary: '#D9BE55',
}

export type SpriteLayer = {
  pixels: readonly string[]
  palette: Readonly<Record<string, string>>
}

/** Later layers paint over earlier ones. Transparent pixels leave the layers below intact. */
export function composeSprite(layers: readonly SpriteLayer[]): (string | undefined)[] {
  const colors = Array<string | undefined>(SPRITE_SIZE * SPRITE_SIZE).fill(undefined)
  for (const { pixels, palette } of layers) {
    pixels.forEach((row, y) => {
      for (let x = 0; x < SPRITE_SIZE; x++) {
        const pixel = row[x]
        if (pixel !== '.') colors[y * SPRITE_SIZE + x] = palette[pixel]
      }
    })
  }
  return colors
}

/** The o/s/h keys are outfit dye, shadow and highlight. Weapon and trim colors stay fixed. */
export function tintOutfit(layer: SpriteLayer, rarity: Rarity): SpriteLayer {
  const color = RARITY_COLOR[rarity]
  const mix = (target: number, amount: number) => {
    const channels = [1, 3, 5].map((start) => {
      const channel = parseInt(color.slice(start, start + 2), 16)
      return Math.round(channel + (target - channel) * amount).toString(16).padStart(2, '0')
    })
    return '#' + channels.join('')
  }
  return { ...layer, palette: { ...layer.palette, o: color, s: mix(0, 0.45), h: mix(255, 0.35) } }
}
