import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { isoDate } from '../core/drops'
import { cardioTimes } from '../core/cardio'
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

function maxBossRushAt(settings?: Settings) {
  let max = 0
  for (const entry of Object.values(settings?.bossRush ?? {})) {
    if (entry && entry.at > max) max = entry.at
  }
  return max
}

function cacheKey(drops: readonly Drop[], settings: Settings, now: number, cardioAt: readonly number[]) {
  const lastUpdatedAt = maxDropUpdatedAt(drops)
  const team = settings.team ? JSON.stringify(settings.team) : ''
  const gear = settings.gear ? settings.gear.join(',') : ''
  const bossRush = settings.bossRush ? JSON.stringify(settings.bossRush) : ''
  return `${drops.length}|${lastUpdatedAt}|${settings.updatedAt}|${settings.dropSeed ?? ''}|${team}|${gear}|${bossRush}|${now}|${cardioAt.join(',')}`
}

/** Memoises deriveGame on (drops.length, lastUpdatedAt) plus team/gear/seed/bossRush settings and cardio times (PRD 4.4). */
export function memoDeriveGame(drops: readonly Drop[], settings: Settings, now: number, cardioAt: readonly number[] = []): GameState {
  const key = cacheKey(drops, settings, now, cardioAt)
  if (cached?.key === key) return cached.state
  const state = deriveGame(drops, settings, now, cardioAt)
  cached = { key, state }
  return state
}

/** Live game state hook; refreshes `now` on day/hour changes when the PWA returns to foreground. */
export function useGame() {
  const drops = useLiveQuery(storage.listDrops)
  const settings = useLiveQuery(storage.getSettings)
  const cardioAt = useLiveQuery(async () => cardioTimes(await storage.listSessions()))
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

  const effectiveNow = Math.max(now, drops ? maxDropUpdatedAt(drops) : 0, maxBossRushAt(settings))
  const game = drops && settings && cardioAt ? memoDeriveGame(drops, settings, effectiveNow, cardioAt) : undefined
  return { game, drops, settings, cardioAt, now: effectiveNow }
}
