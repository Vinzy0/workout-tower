import { ArrowCounterClockwise, Flask } from '@phosphor-icons/react'
import { animate, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { BOSS_STAGE } from '../game/balance'
import { Card } from '../game/Card'
import { launchFocusDrop } from '../game/launchFocusDrop'
import { ATTACK_MS, buildPlaybackPlan, type FloatNumber, type ProjectileSpec } from '../game/playback'
import type { CampaignBattle } from '../game/team'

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
        const dy = step.actor === 'enemy' ? 24 : -24
        controls.push(animate(actorEl, { y: [0, dy, 0] }, { duration: ATTACK_MS / 1000, ease: [0.2, 0.8, 0.2, 1] }))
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
  const enemyFallen = enemyHp <= 0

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
              className="press text-xs font-bold text-muted underline underline-offset-2"
            >
              Tap to skip
            </button>
          </div>
        )}
      </div>

      <div ref={arenaRef} className="relative select-none">
        {/* Enemy card on top */}
        <div className="mx-auto mb-3 w-[156px]">
          <motion.div
            ref={setUnitRef('enemy')}
            animate={{ opacity: enemyFallen ? 0.35 : 1 }}
            transition={{ duration: reduce ? 0 : 0.25 }}
            className={`relative ${enemyStunned ? 'grayscale' : ''} transition-[filter] duration-150`}
          >
            <Card enemy={battle.enemy} level={enemyLevel} hp={enemyHp} />
            <FloatLayer floats={displayedFloats.filter((f) => f.target === 'enemy')} />
          </motion.div>
        </div>

        {/* 4 lineup cards in a row, front on the left */}
        <div className="grid grid-cols-4 gap-1">
          {battle.lineup.map((card) => {
            const cardHp = displayedHp[card.id] ?? card.maxHp
            const fallen = cardHp <= 0
            return (
              <motion.div
                key={card.id}
                ref={setUnitRef(card.id)}
                animate={{ opacity: fallen ? 0.35 : 1 }}
                transition={{ duration: reduce ? 0 : 0.25 }}
                className="relative min-w-0"
              >
                <Card card={card} hp={cardHp} />
                {guardFlashId === card.id && (
                  <motion.div
                    key={`guard-${activeStep?.id ?? 'flash'}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-20 rounded-[16px] border-2 border-white"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0, 1, 0] }}
                    transition={{ duration: 0.32 }}
                  />
                )}
                <FloatLayer floats={displayedFloats.filter((f) => f.target === card.id)} />
              </motion.div>
            )
          })}
        </div>

        {/* Projectile overlay (14 px circles flying actor -> target in 320 ms) */}
        <div className="pointer-events-none absolute inset-0 z-30 overflow-visible" aria-hidden="true">
          {displayedProjectiles.map((p) => (
            <motion.span
              key={p.id}
              className="absolute top-0 left-0 block h-[14px] w-[14px] rounded-full"
              style={{ backgroundColor: p.color }}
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

      {/* Outcome & loss reason */}
      {done && (
        <div className="mt-3 pt-1 text-center">
          {battle.result.won ? (
            <p className="text-sm font-extrabold">
              {winText ?? (battle.enemy.boss
                ? `${battle.enemy.name} defeated!`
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
                        ? 'press inline-flex min-h-11 items-center px-3 text-sm font-bold underline underline-offset-3 disabled:opacity-50'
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
