import { useEffect, useState } from 'react'
import { seasonOf } from '../core/drops'
import type { Drop } from '../core/types'

export function useCurrentSeason(drops: Drop[] | undefined) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const wake = () => document.visibilityState === 'visible' && setNow(Date.now())
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [])
  return drops && { ...seasonOf(drops, now), now }
}
