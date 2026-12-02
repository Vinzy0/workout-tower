import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { isoDate } from '../core/drops'
import type { Drop, Settings } from '../core/types'
import { storage } from '../platform/storage'
import { deriveGame, type GameState } from './team'

const STALE_MS = 60 * 60 * 1000
let cached: { key: string; state: GameState } | null = null
let sessionNow = Date.now()

function maxDropUpdatedAt(drops: readonly Drop[]) {
  let lastUpdatedAt = 0
  for (const drop of drops) {
    if (drop.updatedAt > lastUpdatedAt) lastUpdatedAt = drop.updatedAt
  }
  return lastUpdatedAt
}

function cacheKey(drops: readonly Drop[], settings: Settings, now: number) {
  const lastUpdatedAt = maxDropUpdatedAt(drops)
  const team = settings.team ? JSON.stringify(settings.team) : ''
  const gear = settings.gear ? settings.gear.join(',') : ''
  return `${drops.length}|${lastUpdatedAt}|${settings.updatedAt}|${settings.dropSeed ?? ''}|${team}|${gear}|${now}`
}

/** Memoises deriveGame on (drops.length, lastUpdatedAt) plus team/gear/seed settings (PRD 4.4). */
export function memoDeriveGame(drops: readonly Drop[], settings: Settings, now: number): GameState {
  const key = cacheKey(drops, settings, now)
  if (cached?.key === key) return cached.state
  const state = deriveGame(drops, settings, now)
  cached = { key, state }
  return state
}

/** Live game state hook; refreshes `now` on day/hour changes when the PWA returns to foreground. */
export function useGame() {
  const drops = useLiveQuery(storage.listDrops)
  const settings = useLiveQuery(storage.getSettings)
  const [now, setNow] = useState(() => sessionNow)

  useEffect(() => {
    const wake = () => {
      if (document.visibilityState !== 'visible') return
      const current = Date.now()
      if (isoDate(current) !== isoDate(sessionNow) || current - sessionNow >= STALE_MS) {
        sessionNow = current
        setNow(current)
      }
    }
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [])

  const effectiveNow = drops ? Math.max(now, maxDropUpdatedAt(drops)) : now
  const game = drops && settings ? memoDeriveGame(drops, settings, effectiveNow) : undefined
  return { game, drops, settings }
}
