import { Archive, Barbell, Cards, ChartBar, Flag, Medal, ShareNetwork, TrendDown, TrendUp } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { MUSCLE_LABEL } from '../core/muscles'
import { recapFor } from '../core/seasonRecap'
import type { Muscle } from '../core/types'
import { cardioTimes } from '../core/cardio'
import { seasonGameRecap } from '../game/modes'
import { share } from '../platform/share'
import { storage } from '../platform/storage'
import { useCurrentSeason } from './useCurrentSeason'

/** Opens the last finished season's recap once per rollover on this device. */
export function SeasonRecapOnOpen() {
  const season = useCurrentSeason(useLiveQuery(storage.listDrops))
  const now = season?.now
  const start = season?.index ? season.start : undefined
  const recap = season && season.index > 0 ? `/season-recap/${season.index - 1}` : undefined
  const key = start == null ? undefined : `seasonRecapSeen:${start}`
  const seen = useLiveQuery(async () => key ? { key, shown: await storage.getKv<boolean>(key) } : undefined, [key])
  const announced = useRef<string>(undefined)
  const nav = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    if (!key || !recap || seen?.key !== key || seen.shown || announced.current === key) return
    if (document.visibilityState !== 'visible' || (pathname.startsWith('/season-recap/') && pathname !== recap)) return
    announced.current = key
    void storage.setKv(key, true).catch(() => {})
    if (pathname !== recap) nav(recap, { state: { fromApp: true } })
  }, [key, recap, seen, pathname, nav, now])
  return null
}

const muscleNames = (muscles: Muscle[]) => muscles.map((m) => MUSCLE_LABEL[m]).join(', ') || '—'

export function SeasonRecap() {
  const index = Number(useParams().index)
  const { state } = useLocation()
  const nav = useNavigate()
  const drops = useLiveQuery(storage.listDrops)
  const sessions = useLiveQuery(storage.listSessions)
  const settings = useLiveQuery(storage.getSettings)
  const season = useCurrentSeason(drops)
  const reduced = useReducedMotion()
  const [sharing, setSharing] = useState(false)
  const [message, setMessage] = useState('')

  if (!drops || !sessions || !settings || !season) return null
  if (!Number.isInteger(index) || index < 0 || index >= season.index) return <Navigate to="/profile" replace />
  const { cleared, sets, prs, mostTrained, leastTrained, musclesTrained } = recapFor(season.epoch, index, drops, sessions)
  const { bestPullLabel, worldLabel } = seasonGameRecap(season.epoch, index, drops, settings, cardioTimes(sessions))
  const title = `Season ${index + 1} recap`
  const stats = [
    { label: 'Drops cleared', value: cleared, Icon: Archive, featured: true },
    { label: 'Total sets', value: sets, Icon: Barbell },
    { label: 'PRs', value: prs, Icon: Medal },
    { label: 'Most trained muscle', value: muscleNames(mostTrained), Icon: TrendUp },
    { label: 'Least trained muscle', value: muscleNames(leastTrained), Icon: TrendDown },
    { label: 'Muscles trained', value: musclesTrained, Icon: ChartBar },
    { label: 'Best pull', value: bestPullLabel, Icon: Cards },
    { label: 'World reached', value: worldLabel, Icon: Flag },
  ]

  const shareRecap = async () => {
    setSharing(true)
    setMessage('')
    try {
      const text = [title, ...stats.map(({ label, value }) => `${label}: ${value}`)].join('\n')
      const path = await share.shareText(`tower-season-${index + 1}.txt`, text)
      if (path) setMessage(`Saved to ${path}`)
    } catch {
      setMessage('Could not share the recap. Try again.')
    } finally {
      setSharing(false)
    }
  }

  return (
    <main className="flex h-full flex-col">
      <header className="safe-top px-[18px] pb-3">
        <h1 className="text-[30px] leading-tight">{title}</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-[18px] pb-2" tabIndex={0} role="region" aria-label="Season stats">
        <dl className={`${reduced ? '' : 'stagger'} space-y-2`}>
          {stats.map(({ label, value, Icon, featured }) => (
            <div key={label} className={`flex gap-3 rounded-[18px] p-4 ${featured ? 'bg-healthy text-on-pastel' : 'bg-surface'}`}>
              <Icon size={22} weight={featured ? 'duotone' : 'regular'} aria-hidden="true" className="mt-0.5 shrink-0" />
              <div className="min-w-0">
                <dt className={`text-sm font-bold ${featured ? '' : 'text-muted'}`}>{label}</dt>
                <dd className={`tabular font-black ${typeof value === 'number' ? 'text-[26px] leading-tight' : 'text-lg'}`}>{value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
      <footer className="safe-bottom space-y-2 px-[18px] pt-3">
        {message && <p role="status" className="break-words text-sm font-bold text-muted">{message}</p>}
        <div className="grid grid-cols-2 items-start gap-2">
          <button type="button" disabled={sharing} onClick={shareRecap} className="row press flex min-h-12 items-center justify-center gap-2 px-3 font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:active:transform-none">
            <ShareNetwork size={20} aria-hidden="true" /> {sharing ? 'Sharing…' : 'Share'}
          </button>
          <button type="button" onClick={() => state?.fromApp && (window.history.state?.idx ?? 0) > 0 ? nav(-1) : nav('/profile', { replace: true })} className="btn-primary chunky min-h-12 px-3 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:active:transform-none">
            Close
          </button>
        </div>
      </footer>
    </main>
  )
}
