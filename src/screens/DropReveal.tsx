import { X } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { ExerciseCard } from '../components/ExerciseCard'
import { isOpen } from '../core/drops'
import { COMBO_LABEL, MUSCLE_LABEL } from '../core/muscles'
import type { Drop, Rarity } from '../core/types'
import { startDropSession } from '../data'
import { haptics } from '../platform/haptics'
import { sound } from '../platform/sound'
import { storage } from '../platform/storage'

// Crate reveal (PRD 2.8). Game art, so it may run ~2.5 s (DESIGN.md overrides); one tap off the crate skips it.
type Phase = 'idle' | 'cracked' | 'cards' | 'end'

const CARD_GAP = 0.25 // s between cards
const CARD_DURATION = 0.35
const SHAKE_START = 0.35
const SHAKE_DURATION = 0.3
const SHAKE_GAP = 0.08
const SHAKE_COUNT: Record<Rarity, number> = { common: 2, uncommon: 2, rare: 3, epic: 4, legendary: 5 }
const RARITY_COLOR: Record<Rarity, string> = {
  common: '#A9ABAF',
  uncommon: '#8FBF88',
  rare: '#8DB0E6',
  epic: '#A996E6',
  legendary: '#D9BE55',
}

export function DropReveal() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const fresh = useLocation().state?.fresh === true // just opened: play the crate. Revisits go straight to the cards.
  const drop = useLiveQuery(async () => (await storage.getDrop(id)) ?? null, [id])
  const sessions = useLiveQuery(storage.listSessions)
  const exercises = useLiveQuery(storage.listExercises)
  const unit = useLiveQuery(storage.getSettings)?.unit ?? 'kg'
  const byId = useMemo(() => new Map(exercises?.map((e) => [e.id, e])), [exercises])
  const reduce = useReducedMotion()
  const [step, setPhase] = useState<Phase>(fresh ? 'idle' : 'end')
  const phase = reduce && step !== 'idle' ? 'end' : step
  const [busy, setBusy] = useState(false)
  const ready = Boolean(drop && sessions && exercises)

  useEffect(() => {
    if (drop === null || (drop && !isOpen(drop))) nav('/', { replace: true })
  }, [drop, nav])

  // Reduced motion: no shake, crack or flight. The crate fades straight to the cards.
  useEffect(() => {
    if (!ready || !reduce || phase !== 'idle') return
    const t = setTimeout(() => setPhase('end'), 700)
    return () => clearTimeout(t)
  }, [ready, reduce, phase])

  // Cards fly out one at a time, a tick each, then the end state.
  const n = drop?.exerciseIds.length ?? 0
  const comboDelay = n ? (n - 1) * CARD_GAP + CARD_DURATION : 0
  useEffect(() => {
    if (phase !== 'cards') return
    const ts = Array.from({ length: n }, (_, i) => setTimeout(sound.tick, 150 + i * CARD_GAP * 1000))
    ts.push(setTimeout(() => setPhase('end'), (n * CARD_GAP + 0.4) * 1000))
    return () => ts.forEach(clearTimeout)
  }, [phase, n])

  if (!drop || !sessions || !exercises) return null

  const tapCrate = () => {
    if (reduce) {
      setPhase('end')
    } else if (phase === 'idle') {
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
  const shaking = !reduce && phase === 'idle'
  const shakes = SHAKE_COUNT[drop.rarity]
  const color = RARITY_COLOR[drop.rarity]
  const pulseDelay = shaking && drop.rarity === 'legendary'
    ? SHAKE_START + shakes * SHAKE_DURATION + (shakes - 1) * SHAKE_GAP
    : undefined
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
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl">{title(drop)}</h1>
          {drop.golden && <p className="text-sm font-extrabold text-muted">Golden drop</p>}
        </div>
      </header>

      {crate ? (
        <div className="flex flex-1 flex-col items-center justify-center">
          <motion.div
            initial={reduce ? { opacity: 0 } : { y: -480, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={reduce ? { duration: 0.3 } : { type: 'spring', duration: 0.3, bounce: 0.3 }}
            onAnimationComplete={() => { if (!reduce) haptics.heavy() }}
          >
            <motion.button
              aria-label={reduce ? 'Show exercises' : phase === 'idle' ? 'Crack the crate open' : 'Burst the crate'}
              onClick={(e) => {
                e.stopPropagation()
                tapCrate()
              }}
              animate={{ rotate: shaking ? [0, -7, 7, -5, 4, 0] : 0 }}
              transition={shaking ? { duration: SHAKE_DURATION, delay: SHAKE_START, repeat: shakes - 1, repeatDelay: SHAKE_GAP } : { duration: 0 }}
              className="block"
            >
              <Crate cracked={phase === 'cracked'} golden={drop.golden} color={color} pulseDelay={pulseDelay} />
            </motion.button>
          </motion.div>
          {!reduce && (
            <div className="mt-8 text-center">
              <p className="font-display text-lg font-black">{phase === 'idle' ? 'Tap the crate' : 'Tap again'}</p>
              <button className="press min-h-11 text-xs font-semibold text-muted underline underline-offset-2" onClick={() => setPhase('end')}>
                Skip reveal
              </button>
            </div>
          )}
        </div>
      ) : (
        <div key={phase} className="min-h-0 flex-1 space-y-2 overflow-y-auto pt-4" style={{ perspective: 800 }}>
          {drop.exerciseIds.map((exId, i) => (
            <motion.div
              key={exId}
              initial={phase === 'cards' ? { opacity: 0, y: 260, scale: 0.6, rotateY: 180 } : reduce ? { opacity: 0 } : false}
              animate={{ opacity: 1, y: 0, scale: 1, rotateY: 0 }}
              transition={phase === 'cards' ? { delay: i * CARD_GAP, duration: CARD_DURATION, ease: [0.2, 0.8, 0.2, 1] } : { duration: 0.2 }}
              className="row p-3"
              style={{ border: `2px solid ${color}` }}
            >
              <ExerciseCard id={exId} ex={byId.get(exId)} sessions={sessions} unit={unit} sets={drop.sets} />
            </motion.div>
          ))}
        </div>
      )}

      {!crate && drop.combo && (
        <motion.p
          key={`combo-${phase}`}
          initial={phase === 'cards' ? { opacity: 0, y: -10 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: phase === 'cards' ? comboDelay : 0, duration: 0.25 }}
          className="row mt-2 shrink-0 px-3 py-2 text-center font-extrabold"
        >
          {COMBO_LABEL[drop.combo]}
        </motion.p>
      )}

      {phase === 'cards' && (
        <button className="press mt-3 h-14 w-full shrink-0 text-sm font-bold text-muted underline underline-offset-2" onClick={() => setPhase('end')}>
          Skip reveal
        </button>
      )}

      {phase === 'end' && (
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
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

/** SVG crate until the v3 sprite renderer. The lid lifts and light leaks out of the seam when cracked. */
function Crate({ cracked, golden, color, pulseDelay }: { cracked: boolean; golden?: boolean; color: string; pulseDelay?: number }) {
  const palette = golden
    ? { lip: '#8E6C28', face: RARITY_COLOR.legendary, plank: '#B18D37', lock: '#634A1D', lid: '#EEDC9A' }
    : { lip: '#8f6c4c', face: '#c9a27e', plank: '#a98463', lock: '#5c4632', lid: '#b88f69' }
  return (
    <svg width="200" height="176" viewBox="0 0 160 140" aria-hidden>
      {pulseDelay != null && (
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: [0, 0.45, 0] }} transition={{ delay: pulseDelay, duration: 0.28 }} fill={color}>
          <rect x="4" y="26" width="152" height="114" rx="15" />
          <rect y="26" width="160" height="36" rx="13" />
        </motion.g>
      )}
      <motion.g initial={false} animate={{ opacity: cracked ? 1 : 0 }} transition={{ duration: 0.25 }} fill={color}>
        <polygon points="40,52 28,10 52,10" opacity=".55" />
        <polygon points="80,52 70,0 90,0" opacity=".7" />
        <polygon points="120,52 108,10 132,10" opacity=".55" />
        <rect x="12" y="46" width="136" height="10" rx="3" />
      </motion.g>
      {/* body: face, depth lip, planks, corner straps */}
      <rect x="10" y="58" width="140" height="80" rx="10" fill={palette.lip} />
      <rect x="10" y="52" width="140" height="78" rx="10" fill={palette.face} />
      <path d="M14 78h132M14 104h132" stroke={palette.plank} strokeWidth="3" />
      <path d="M30 56v72M130 56v72" stroke={palette.lip} strokeWidth="8" strokeLinecap="round" />
      <rect x="68" y="78" width="24" height="20" rx="4" fill={palette.lock} />
      <motion.g
        initial={false}
        animate={cracked ? { y: -12, rotate: -6 } : { y: 0, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 14 }}
        style={{ transformBox: 'fill-box', transformOrigin: '0% 100%' }}
      >
        <rect x="4" y="34" width="152" height="24" rx="8" fill={palette.lip} />
        <rect x="4" y="30" width="152" height="24" rx="8" fill={palette.lid} />
        <path d="M30 32v20M130 32v20" stroke={palette.lip} strokeWidth="8" strokeLinecap="round" />
      </motion.g>
    </svg>
  )
}
