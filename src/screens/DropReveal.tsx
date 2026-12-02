import { X } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { ExTile } from '../components/ExerciseIcon'
import { isOpen } from '../core/drops'
import { LIBRARY } from '../core/library'
import { MUSCLE_COLOR, MUSCLE_LABEL } from '../core/muscles'
import type { Drop } from '../core/types'
import { startDropSession } from '../data'
import { haptics } from '../platform/haptics'
import { sound } from '../platform/sound'
import { storage } from '../platform/storage'

// Crate reveal (PRD 2.8). Game art, so it may run ~2.5 s (DESIGN.md overrides); one tap off the crate skips it.
type Phase = 'idle' | 'cracked' | 'cards' | 'end'

const CARD_GAP = 0.25 // s between cards
const SHAKES = 2 // common (rarity sets this from Sprint 9)
const LIGHT = '#F6EBC8' // seam light for a common crate

const byId = new Map(LIBRARY.map((l) => [l.id, l]))

export function DropReveal() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const fresh = useLocation().state?.fresh === true // just opened: play the crate. Revisits go straight to the cards.
  const drop = useLiveQuery(async () => (await storage.getDrop(id)) ?? null, [id])
  const reduce = useReducedMotion()
  const [phase, setPhase] = useState<Phase>(fresh ? 'idle' : 'end')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (drop === null || (drop && !isOpen(drop))) nav('/', { replace: true })
  }, [drop, nav])

  // Reduced motion: no shake, crack or flight. The crate fades straight to the cards.
  useEffect(() => {
    if (!reduce || phase !== 'idle') return
    const t = setTimeout(() => setPhase('end'), 700)
    return () => clearTimeout(t)
  }, [reduce, phase])

  // Cards fly out one at a time, a tick each, then the end state.
  const n = drop?.exerciseIds.length ?? 0
  useEffect(() => {
    if (phase !== 'cards') return
    const ts = Array.from({ length: n }, (_, i) => setTimeout(sound.tick, 150 + i * CARD_GAP * 1000))
    ts.push(setTimeout(() => setPhase('end'), (n * CARD_GAP + 0.4) * 1000))
    return () => ts.forEach(clearTimeout)
  }, [phase, n])

  if (!drop) return null

  const tapCrate = () => {
    if (phase === 'idle') {
      haptics.tick()
      sound.rise()
      setPhase('cracked')
    } else {
      haptics.success()
      setPhase('cards')
    }
  }

  const start = async () => {
    if (busy) return
    setBusy(true)
    haptics.tap()
    nav(`/workout/${await startDropSession(drop)}`, { replace: true })
  }

  const crate = phase === 'idle' || phase === 'cracked'
  return (
    <div className="safe-top safe-bottom flex h-full flex-col px-[18px]" onClick={() => phase !== 'end' && setPhase('end')}>
      <header className="-mx-2 flex items-center gap-1">
        <button
          aria-label="Close"
          onClick={(e) => {
            e.stopPropagation()
            nav('/')
          }}
          className="press grid h-11 w-11 place-items-center rounded-xl text-muted"
        >
          <X size={22} />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-2xl">{title(drop)}</h1>
      </header>

      {crate ? (
        <div className="flex flex-1 flex-col items-center justify-center">
          <motion.div
            initial={reduce ? { opacity: 0 } : { y: -480, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={reduce ? { duration: 0.3 } : { type: 'spring', duration: 0.3, bounce: 0.3 }}
            onAnimationComplete={() => haptics.heavy()}
          >
            <motion.button
              aria-label={phase === 'idle' ? 'Crack the crate open' : 'Burst the crate'}
              onClick={(e) => {
                e.stopPropagation()
                tapCrate()
              }}
              animate={reduce ? undefined : { rotate: [0, -7, 7, -5, 4, 0] }}
              transition={{ duration: 0.4, delay: 0.35, repeat: SHAKES - 1, repeatDelay: 0.15 }}
              className="block"
            >
              <Crate cracked={phase === 'cracked'} />
            </motion.button>
          </motion.div>
          {!reduce && (
            <div className="mt-8 text-center">
              <p className="font-display text-lg font-black">{phase === 'idle' ? 'Tap the crate' : 'Tap again'}</p>
              <p className="mt-1 text-xs font-semibold text-muted">Tap anywhere else to skip</p>
            </div>
          )}
        </div>
      ) : (
        <div key={phase} className="min-h-0 flex-1 space-y-2 overflow-y-auto pt-4" style={{ perspective: 800 }}>
          {drop.exerciseIds.map((exId, i) => {
            const lib = byId.get(exId)
            const m = drop.muscles[i]
            return (
              <motion.div
                key={exId}
                initial={phase === 'cards' ? { opacity: 0, y: 260, scale: 0.6, rotateY: 180 } : { opacity: 0 }}
                animate={{ opacity: 1, y: 0, scale: 1, rotateY: 0 }}
                transition={phase === 'cards' ? { delay: i * CARD_GAP, duration: 0.35, ease: [0.2, 0.8, 0.2, 1] } : { duration: 0.2 }}
                className="row flex items-center gap-3 p-3"
              >
                <ExTile id={exId} ex={lib} size={52} />
                <div className="min-w-0 flex-1">
                  <span className="chip" style={{ background: MUSCLE_COLOR[m] }}>
                    {MUSCLE_LABEL[m]}
                  </span>
                  <div className="mt-0.5 truncate text-lg leading-tight font-black">{lib?.name ?? 'Exercise'}</div>
                  <div className="tabular text-[13px] font-bold text-muted">
                    {drop.sets} {drop.sets === 1 ? 'set' : 'sets'} × {lib ? `${lib.repMin} to ${lib.repMax}` : ''} reps
                  </div>
                  {lib?.easier && <div className="text-xs font-semibold text-muted">Easier: {lib.easier}</div>}
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {!crate && (
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: phase === 'cards' ? n * CARD_GAP : 0, duration: 0.2 }}
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation()
            start()
          }}
          className="btn-primary chunky mt-3 h-14 w-full shrink-0 text-base"
        >
          Start
        </motion.button>
      )}
    </div>
  )
}

function title(d: Drop) {
  if (d.kind === 'focus' && d.focus) return `${MUSCLE_LABEL[d.focus]} focus`
  return d.kind === 'scheduled' ? "Today's drop" : 'Summoned drop'
}

/** Plain wooden crate (SVG until the v3 sprite renderer). The lid lifts and light leaks out of the seam when cracked. */
function Crate({ cracked }: { cracked: boolean }) {
  return (
    <svg width="200" height="176" viewBox="0 0 160 140" aria-hidden>
      <motion.g initial={false} animate={{ opacity: cracked ? 1 : 0 }} transition={{ duration: 0.25 }} fill={LIGHT}>
        <polygon points="40,52 28,10 52,10" opacity=".55" />
        <polygon points="80,52 70,0 90,0" opacity=".7" />
        <polygon points="120,52 108,10 132,10" opacity=".55" />
        <rect x="12" y="46" width="136" height="10" rx="3" />
      </motion.g>
      {/* body: face, depth lip, planks, corner straps */}
      <rect x="10" y="58" width="140" height="80" rx="10" fill="#8f6c4c" />
      <rect x="10" y="52" width="140" height="78" rx="10" fill="#c9a27e" />
      <path d="M14 78h132M14 104h132" stroke="#a98463" strokeWidth="3" />
      <path d="M30 56v72M130 56v72" stroke="#8f6c4c" strokeWidth="8" strokeLinecap="round" />
      <rect x="68" y="78" width="24" height="20" rx="4" fill="#5c4632" />
      <motion.g
        initial={false}
        animate={cracked ? { y: -12, rotate: -6 } : { y: 0, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 14 }}
        style={{ transformBox: 'fill-box', transformOrigin: '0% 100%' }}
      >
        <rect x="4" y="34" width="152" height="24" rx="8" fill="#8f6c4c" />
        <rect x="4" y="30" width="152" height="24" rx="8" fill="#b88f69" />
        <path d="M30 32v20M130 32v20" stroke="#8f6c4c" strokeWidth="8" strokeLinecap="round" />
      </motion.g>
    </svg>
  )
}
