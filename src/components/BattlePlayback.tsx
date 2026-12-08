import { ArrowCounterClockwise, Crown, Flask, Heart, Shield, Sword } from '@phosphor-icons/react'
import { animate, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { BOSS_STAGE } from '../game/balance'
import { cardPortrait, enemyPortrait } from '../game/art/portraits'
import { ENEMY_TRAIT_TEXT } from '../game/enemyTraits'
import { Sprite } from '../game/Sprite'
import type { SpriteLayer } from '../game/spritePixels'
import { launchFocusDrop } from '../game/launchFocusDrop'
import { ATTACK_MS, buildPlaybackPlan, type FloatNumber, type ProjectileSpec } from '../game/playback'
import type { CampaignBattle, TeamCard } from '../game/team'

type RenderedProjectile = ProjectileSpec & { fromX: number; fromY: number; toX: number; toY: number }

export function BattlePlayback({
  battle,
  title,
  enemyLevel,
  winText,
  lossText,
  secondaryTrainingAction,
  onTrained,
}: {
  battle: CampaignBattle
  title?: string
  enemyLevel?: number
  winText?: string
  lossText?: string
  secondaryTrainingAction?: boolean
  onTrained?: () => void
}) {
  const [run, setRun] = useState(0)
  return (
    <BattleArena
      key={`${battle.dropId}-${battle.at}-${run}`}
      battle={battle}
      title={title}
      enemyLevel={enemyLevel}
      winText={winText}
      lossText={lossText}
      secondaryTrainingAction={secondaryTrainingAction}
      onReplay={() => setRun((n) => n + 1)}
      onTrained={onTrained}
    />
  )
}

function BattleArena({
  battle,
  title,
  enemyLevel: enemyLevelOverride,
  winText,
  lossText,
  secondaryTrainingAction,
  onReplay,
  onTrained,
}: {
  battle: CampaignBattle
  title?: string
  enemyLevel?: number
  winText?: string
  lossText?: string
  secondaryTrainingAction?: boolean
  onReplay: () => void
  onTrained?: () => void
}) {
  const nav = useNavigate()
  const reduce = useReducedMotion()
  const plan = useMemo(() => buildPlaybackPlan(battle), [battle])

  const [stepIndex, setStepIndex] = useState(plan.steps.length === 0 ? plan.steps.length : 0)
  const [hp, setHp] = useState<Record<string, number>>(plan.steps.length === 0 ? plan.finalHp : plan.initialHp)
  const [projectiles, setProjectiles] = useState<{ stepId: string; items: RenderedProjectile[] } | null>(null)
  const [guardFlash, setGuardFlash] = useState<{ stepId: string; cardId: string } | null>(null)
  const [training, setTraining] = useState(false)

  const arenaRef = useRef<HTMLDivElement>(null)
  const unitRefs = useRef(new Map<string, HTMLDivElement>())

  const done = Boolean(reduce) || stepIndex >= plan.steps.length
  const activeStep = done ? undefined : plan.steps[stepIndex]
  const displayedHp = done ? plan.finalHp : hp
  const displayedFloats = activeStep ? activeStep.floats : []
  const displayedProjectiles = activeStep && projectiles?.stepId === activeStep.id ? projectiles.items : []
  const guardFlashId = activeStep && guardFlash?.stepId === activeStep.id ? guardFlash.cardId : null
  const enemyStunned = Boolean(activeStep?.stunEnemy)
  const enemyLevel = enemyLevelOverride ?? (battle.world - 1) * BOSS_STAGE + battle.stage

  const setUnitRef = (id: string) => (el: HTMLDivElement | null) => {
    if (el) unitRefs.current.set(id, el)
    else unitRefs.current.delete(id)
  }

  const resetUnitTransforms = () => {
    for (const el of unitRefs.current.values()) {
      el.style.transform = ''
    }
  }

  const skip = () => {
    if (done) return
    resetUnitTransforms()
    setHp(plan.finalHp)
    setStepIndex(plan.steps.length)
  }

  useEffect(() => {
    if (done || !activeStep) {
      resetUnitTransforms()
      return
    }

    const step = activeStep
    const timers: ReturnType<typeof setTimeout>[] = []
    const controls: { cancel?: () => void; stop: () => void }[] = []
    let rafId: number | undefined

    // Attack slide: 24 px toward target and back in 240 ms.
    if (step.kind === 'attack' || (step.kind === 'guard' && step.actor === 'enemy')) {
      const actorEl = unitRefs.current.get(step.actor)
      if (actorEl) {
        const dx = step.actor === 'enemy' ? -32 : 32
        controls.push(animate(actorEl, { x: [0, dx, 0] }, { duration: ATTACK_MS / 1000, ease: [0.2, 0.8, 0.2, 1] }))
      }
    }

    // Projectiles: 14 px circles flying from actor center to target center in 320 ms.
    if (step.projectiles.length > 0) {
      rafId = requestAnimationFrame(() => {
        if (!arenaRef.current) return
        const arenaRect = arenaRef.current.getBoundingClientRect()
        const measured: RenderedProjectile[] = []
        for (const proj of step.projectiles) {
          const fromEl = unitRefs.current.get(proj.from)
          const toEl = unitRefs.current.get(proj.to)
          if (!fromEl || !toEl) continue
          const fromRect = fromEl.getBoundingClientRect()
          const toRect = toEl.getBoundingClientRect()
          if (fromRect.width === 0 || toRect.width === 0) continue
          measured.push({
            ...proj,
            fromX: fromRect.left - arenaRect.left + fromRect.width / 2,
            fromY: fromRect.top - arenaRect.top + fromRect.height / 2,
            toX: toRect.left - arenaRect.left + toRect.width / 2,
            toY: toRect.top - arenaRect.top + toRect.height / 2,
          })
        }
        setProjectiles({ stepId: step.id, items: measured })
      })
    }

    // Impact: apply HP changes, 3 px target shake, and Guard white frame flash.
    const onImpact = () => {
      setHp(step.hpAfter)
      for (const targetId of step.shakeTargets) {
        const targetEl = unitRefs.current.get(targetId)
        if (targetEl) {
          controls.push(animate(targetEl, { x: [0, -3, 3, -3, 3, 0] }, { duration: 0.24 }))
        }
      }
      if (step.flashGuard) setGuardFlash({ stepId: step.id, cardId: step.flashGuard })
    }
    timers.push(setTimeout(onImpact, step.impactDelayMs))

    // Advance to next step, or jump to final result after up to 8 turns.
    timers.push(
      setTimeout(() => {
        if (stepIndex + 1 >= plan.steps.length) {
          setHp(plan.finalHp)
          setStepIndex(plan.steps.length)
        } else {
          setStepIndex((idx) => idx + 1)
        }
      }, step.durationMs),
    )

    return () => {
      if (rafId != null) cancelAnimationFrame(rafId)
      timers.forEach(clearTimeout)
      controls.forEach((c) => {
        if (c.cancel) c.cancel()
        else c.stop()
      })
      resetUnitTransforms()
    }
  }, [activeStep, done, plan, stepIndex])

  const trainNow = async () => {
    const muscle = battle.lossReason?.trainMuscle
    if (!muscle || training) return
    setTraining(true)
    try {
      const opened = await launchFocusDrop(muscle, nav)
      if (opened) onTrained?.()
    } finally {
      setTraining(false)
    }
  }

  const enemyHp = displayedHp.enemy ?? battle.enemy.maxHp

  return (
    <section
      aria-label="Battle playback"
      className="row w-full p-3 text-left"
      onClick={() => !done && skip()}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-muted">
            {title ?? `World ${battle.world} · stage ${battle.world}-${battle.stage}`}
            {battle.crit ? ' · PR crit' : ''}
          </p>
          {battle.potion && (
            <motion.span
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, scale: [1, 1.15, 1] }}
              transition={{ duration: 0.2, scale: { delay: 0.25, duration: 0.4 } }}
              className="chip relative mt-1 inline-flex items-center gap-1 bg-healthy"
            >
              <Flask size={12} weight="bold" aria-hidden="true" />
              {battle.potion.label}
              {/* One pulse ring at battle start: the potion is in play. */}
              {!reduce && (
                <motion.span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[6px] border-2 border-healthy-chip"
                  initial={{ opacity: 0.9, scale: 1 }}
                  animate={{ opacity: 0, scale: 1.6 }}
                  transition={{ delay: 0.25, duration: 0.7, ease: 'easeOut' }}
                />
              )}
            </motion.span>
          )}
        </div>
        {done ? (
          <div className="flex items-center gap-2">
            <span className={`chip ${battle.result.won ? 'bg-healthy' : 'bg-[#26262b] text-text'}`}>
              {battle.result.won ? 'Victory' : 'Defeat'}
            </span>
            {!reduce && plan.steps.length > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onReplay()
                }}
                className="press inline-flex items-center gap-1 rounded-lg bg-surface-hover px-2 py-1 text-[11px] font-extrabold text-muted"
              >
                <ArrowCounterClockwise size={12} weight="bold" />
                Replay
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="tabular text-xs font-extrabold text-muted">Turn {activeStep?.turn ?? 1}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                skip()
              }}
              className="btn-soft min-h-8 px-3 text-xs text-muted"
            >
              Tap to skip
            </button>
          </div>
        )}
      </div>

      {/* Side-view scene: your team on the left, the enemy on the right, everyone on one field. */}
      <div ref={arenaRef} className="relative h-[240px] overflow-hidden rounded-[12px] select-none">
        <BattleScene />

        {battle.lineup.map((card, i) => {
          const cardHp = displayedHp[card.id] ?? card.maxHp
          const slot = PARTY_SLOTS[i] ?? PARTY_SLOTS[0]
          return (
            <Unit
              key={card.id}
              unitRef={setUnitRef(card.id)}
              layers={cardPortrait(card)}
              level={card.level}
              hp={cardHp}
              maxHp={card.maxHp}
              tired={card.tired}
              scale={2}
              bob={i}
              style={{ left: slot.left, bottom: slot.bottom, zIndex: slot.z }}
              reduce={reduce}
            >
              {guardFlashId === card.id && (
                <motion.div
                  key={`guard-${activeStep?.id ?? 'flash'}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 rounded-[12px] border-2 border-white"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 1, 0] }}
                  transition={{ duration: 0.32 }}
                />
              )}
              <FloatLayer floats={displayedFloats.filter((f) => f.target === card.id)} />
            </Unit>
          )
        })}

        <Unit
          unitRef={setUnitRef('enemy')}
          layers={enemyPortrait(battle.enemy.name) ?? []}
          level={enemyLevel}
          hp={enemyHp}
          maxHp={battle.enemy.maxHp}
          boss={battle.enemy.boss}
          stunned={enemyStunned}
          enemy
          scale={3}
          bob={4}
          style={{ right: '4%', bottom: 40, zIndex: 3 }}
          reduce={reduce}
        >
          <FloatLayer floats={displayedFloats.filter((f) => f.target === 'enemy')} />
        </Unit>

        {/* Projectile overlay (14 px circles flying actor -> target in 320 ms) */}
        <div className="pointer-events-none absolute inset-0 z-30 overflow-visible" aria-hidden="true">
          {displayedProjectiles.map((p) => (
            <motion.span
              key={p.id}
              className="absolute top-0 left-0 block h-[14px] w-[14px] rounded-full"
              style={{ backgroundColor: p.color, boxShadow: `0 0 0 3px ${p.color}55` }}
              initial={{ x: p.fromX - 7, y: p.fromY - 7, opacity: 1, scale: 0.9 }}
              animate={{ x: p.toX - 7, y: p.toY - 7, opacity: [1, 1, 0], scale: [0.9, 1.05, 0.85] }}
              transition={{
                duration: p.durationMs / 1000,
                delay: p.delayMs / 1000,
                ease: [0.2, 0.8, 0.2, 1],
              }}
            />
          ))}
        </div>
      </div>

      {/* Stats live under the scene, not on cards. */}
      <StatsStrip battle={battle} hp={displayedHp} enemyLevel={enemyLevel} />

      {/* Outcome & loss reason */}
      {done && (
        <div className="mt-3 pt-1 text-center">
          {battle.result.won ? (
            <p className="text-sm font-extrabold">
              {winText ?? (battle.enemy.boss
                ? `${battle.enemy.name} defeated`
                : `Stage ${battle.world}-${battle.stage} cleared`)}
              {plan.truncated && (
                <span className="ml-1 text-xs font-bold text-muted">({plan.totalTurns} turns)</span>
              )}
            </p>
          ) : (
            <div>
              {battle.lossReason ? (
                <>
                  <p className="text-sm font-extrabold">{battle.lossReason.message}</p>
                  {battle.lossReason.trainMuscle ? (
                    <button
                      type="button"
                      disabled={training}
                      onClick={(e) => {
                        e.stopPropagation()
                        trainNow()
                      }}
                      className={secondaryTrainingAction
                        ? 'btn-soft mt-2 min-h-11 text-sm'
                        : 'chunky mt-2.5 inline-flex min-h-11 items-center justify-center rounded-xl bg-attention px-5 text-sm font-black text-on-pastel [--lip:#d9be55]'}
                    >
                      Train it now
                    </button>
                  ) : (
                    <p className="mt-1.5 text-xs font-bold text-muted">Coming up in your next drops.</p>
                  )}
                </>
              ) : lossText ? (
                <p className="text-sm font-extrabold">{lossText}</p>
              ) : null}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function FloatLayer({ floats }: { floats: readonly FloatNumber[] }) {
  if (floats.length === 0) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1 z-30 flex flex-col items-center" aria-hidden="true">
      {floats.map((f) => {
        const toneClass =
          f.tone === 'heal'
            ? 'text-healthy'
            : f.tone === 'crit'
              ? 'text-attention'
              : f.tone === 'status'
                ? 'text-text'
                : 'text-error'
        return (
          <motion.span
            key={f.id}
            initial={{ opacity: 0, y: 0 }}
            animate={{ opacity: [0, 1, 1, 0], y: -18 }}
            transition={{ duration: 0.3, delay: f.delayMs / 1000, ease: [0.2, 0.8, 0.2, 1] }}
            className={`tabular rounded-md bg-bg/85 px-1.5 py-0.5 text-[11px] font-black whitespace-nowrap ${toneClass}`}
          >
            {f.text}
          </motion.span>
        )
      })}
    </div>
  )
}

/** Where each lineup slot stands: front row on the near ground, back row further away. Slot 0 is the front. */
const PARTY_SLOTS = [
  { left: '36%', bottom: 12, z: 4 },
  { left: '8%', bottom: 12, z: 4 },
  { left: '24%', bottom: 104, z: 2 },
  { left: '-3%', bottom: 104, z: 2 },
] as const

function Unit({
  unitRef, layers, level, hp, maxHp, scale, bob, style, reduce, children, enemy, boss, stunned, tired,
}: {
  unitRef: (el: HTMLDivElement | null) => void
  layers: readonly SpriteLayer[]
  level: number
  hp: number
  maxHp: number
  scale: number
  bob: number
  style: CSSProperties
  reduce: boolean | null
  children?: ReactNode
  enemy?: boolean
  boss?: boolean
  stunned?: boolean
  tired?: boolean
}) {
  const fallen = hp <= 0
  const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0
  return (
    <div className="absolute" style={style}>
      <motion.div
        ref={unitRef}
        animate={{ opacity: fallen ? 0.3 : 1, rotate: fallen ? (enemy ? 8 : -8) : 0 }}
        transition={{ duration: reduce ? 0 : 0.25 }}
        className="relative flex flex-col items-center"
      >
        <span className="tabular mb-0.5 inline-flex items-center gap-0.5 rounded-md bg-bg/80 px-1.5 text-[10px] font-extrabold">
          {boss && <Crown size={10} weight="fill" className="text-attention" aria-label="Boss" />}
          Lv {level}
        </span>
        {/* Health sits right under the level, above the head, so it never blends into the ground. */}
        <div className="mb-0.5 h-[5px] overflow-hidden rounded-full bg-black/60 ring-1 ring-black/40" style={{ width: 20 * scale }}>
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${enemy ? 'bg-error' : 'bg-healthy-chip'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div
          className={`${reduce ? '' : 'bob'} ${stunned || tired ? 'grayscale' : ''} transition-[filter] duration-150`}
          style={{ animationDelay: `${bob * -0.4}s` }}
        >
          {/* Sprites are drawn facing right; the enemy mirrors so it faces the party. Own wrapper: .bob owns transform. */}
          <div className={enemy ? '-scale-x-100' : undefined}>
            <Sprite layers={layers} scale={scale} />
          </div>
        </div>
        {/* A soft shadow ties the sprite to the ground. */}
        <span aria-hidden className="-mt-2 h-2 rounded-[50%] bg-black/40" style={{ width: 18 * scale }} />
        {children}
      </motion.div>
    </div>
  )
}

/** Night field: sky, two hill lines, and the same grass-over-soil ground as the tower. Game art, drawn once. */
function BattleScene() {
  return (
    <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 330 220" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges">
      <defs>
        <linearGradient id="bp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#151827" />
          <stop offset="1" stopColor="#2a2f47" />
        </linearGradient>
      </defs>
      <rect width="330" height="220" fill="url(#bp-sky)" />
      {[[22, 18], [64, 40], [118, 14], [160, 32], [236, 16], [300, 40], [270, 52], [90, 54]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="2" height="2" fill="#ecebe8" opacity=".55" />
      ))}
      <circle cx="200" cy="28" r="12" fill="#eedc9a" opacity=".85" shapeRendering="geometricPrecision" />
      <path d="M0 90 L30 74 L62 84 L96 62 L132 78 L170 66 L206 82 L246 64 L284 78 L330 68 L330 220 L0 220Z" fill="#232741" />
      <path d="M0 104 L44 94 L88 100 L140 90 L190 98 L240 92 L292 100 L330 96 L330 220 L0 220Z" fill="#1c1f33" />
      <rect y="108" width="330" height="5" fill="#8fbf88" />
      <rect y="113" width="330" height="107" fill="#26211d" />
      <rect y="113" width="330" height="3" fill="#6f9a69" opacity=".5" />
      {[[30, 132], [96, 176], [150, 150], [214, 196], [276, 140], [318, 178], [60, 206], [182, 212], [120, 124], [250, 120]].map(([x, y]) => (
        <rect key={`d${x}`} x={x} y={y} width="4" height="4" fill="#3a322b" />
      ))}
    </svg>
  )
}

function Stat({ icon: Icon, value }: { icon: typeof Sword; value: string }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      <Icon size={10} weight="bold" className="text-muted" aria-hidden />
      {value}
    </span>
  )
}

const n = (v: number) => String(Math.max(0, Math.round(v)))

function StatsStrip({ battle, hp, enemyLevel }: { battle: CampaignBattle; hp: Record<string, number>; enemyLevel: number }) {
  const { enemy } = battle
  const unit = (c: TeamCard) => (
    <li key={c.id} className="min-w-0 rounded-[10px] bg-bg/60 px-2 py-1.5">
      <p className="truncate text-[11px] font-extrabold">{c.name}</p>
      <p className="tabular mt-0.5 flex flex-col gap-0.5 text-[10px] font-bold">
        <Stat icon={Heart} value={`${n(hp[c.id] ?? c.maxHp)}/${n(c.maxHp)}`} />
        <span className="flex gap-1.5">
          <Stat icon={Sword} value={n(c.atk)} />
          <Stat icon={Shield} value={n(c.def)} />
        </span>
      </p>
    </li>
  )
  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex items-center gap-2 rounded-[10px] bg-bg/60 px-2.5 py-1.5 text-[11px] font-extrabold">
        <span className="min-w-0 flex-1 truncate">
          {enemy.name} <span className="font-bold text-muted">· Lv {enemyLevel}{enemy.twist !== 'none' ? ` · ${ENEMY_TRAIT_TEXT[enemy.twist]}` : ''}</span>
        </span>
        <span className="tabular flex shrink-0 gap-2 text-[10px]">
          <Stat icon={Heart} value={`${n(hp.enemy ?? enemy.maxHp)}/${n(enemy.maxHp)}`} />
          <Stat icon={Sword} value={n(enemy.atk)} />
          <Stat icon={Shield} value={n(enemy.def)} />
        </span>
      </div>
      <ul className="grid grid-cols-4 gap-1.5">{battle.lineup.map(unit)}</ul>
    </div>
  )
}
