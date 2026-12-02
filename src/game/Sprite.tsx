import { useEffect, useRef } from 'react'
import { composeSprite, SPRITE_SIZE, type SpriteLayer } from './spritePixels'

export function Sprite({ layers, scale = 2 }: { layers: readonly SpriteLayer[]; scale?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pixelScale = Math.max(1, Math.floor(scale))
  const size = SPRITE_SIZE * pixelScale

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, size, size)
    composeSprite(layers).forEach((color, i) => {
      if (!color) return
      context.fillStyle = color
      context.fillRect((i % SPRITE_SIZE) * pixelScale, Math.floor(i / SPRITE_SIZE) * pixelScale, pixelScale, pixelScale)
    })
  }, [layers, pixelScale, size])

  return (
    <canvas
      ref={canvas}
      width={size}
      height={size}
      className="block shrink-0"
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  )
}
