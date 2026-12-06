import { ArrowLeft, ArrowRight, Cards, CaretRight, Crown, Play, TrendUp } from '@phosphor-icons/react'
import { Reorder } from 'motion/react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { BattlePlayback } from '../components/BattlePlayback'
import { Sheet } from '../components/Sheet'
import type { Role } from '../core/types'
import { cardPortrait } from '../game/art/portraits'
import { BOSS_STAGE, CARD } from '../game/balance'
import { Card } from '../game/Card'
import {
  bossRush,
  endlessClimb,
  isBossRushAvailable,
  type BossRushResult,
  type EndlessResult,
} from '../game/modes'
import { Sprite } from '../game/Sprite'
import { RARITY_COLOR } from '../game/spritePixels'
import { deriveGame, type CampaignBattle, type TeamCard } from '../game/team'
import { moveRole, setRolePick, setTeamOrder, sortRoleCards, teamHeadline } from '../game/teamUi'
import { useGame } from '../game/useGame'
import { haptics } from '../platform/haptics'
import { storage } from '../platform/storage'

const ROLE_LABEL: Record<Role, string> = {
  tank: 'Tank',
  fighter: 'Fighter',
  mage: 'Mage',
  healer: 'Healer',
}

type EndlessModalState = {
  at: number
  run: EndlessResult
  lineup: TeamCard[]
  best: number
  isNewBest: boolean
}

type RushModalState = {
  season: number
  at: number
  run: BossRushResult
  lineup: TeamCard[]
  selectedBattle: number
  rewards: { key: string; card: TeamCard; label: 'New!' | '+1 star' | '+1 level' }[]
}

/** Team tab: current enemy, 4-card lineup (swap + drag reorder), and battle/mode entries. */
export function Team() {
  const nav = useNavigate()
  const { game, drops, settings, cardioAt, now } = useGame()
  const [selectedRole, setSelectedRole] = useState<Role | null>(null)
  const [replayOpen, setReplayOpen] = useState(false)
  const [endlessModal, setEndlessModal] = useState<EndlessModalState | null>(null)
  const [rushModal, setRushModal] = useState<RushModalState | null>(null)
  const [runningRush, setRunningRush] = useState(false)
  const [optimisticOrder, setOptimisticOrder] = useState<{ baseKey: string; order: Role[] } | null>(null)
  const dragging = useRef(false)
  const dragOrderRef = useRef<Role[] | null>(null)

  if (!game || !drops || !settings) return null

  const currentOrder = game.lineup.map((card) => card.role)
  const currentOrderKey = currentOrder.join(',')
  const displayOrder = optimisticOrder && optimisticOrder.baseKey === currentOrderKey ? optimisticOrder.order : currentOrder
  const lineupByRole = new Map(game.lineup.map((card) => [card.role, card]))
  const enemyLevel = (game.world - 1) * BOSS_STAGE + game.stage
  const lastBattle = game.battles.at(-1)
  const bossRushReady = isBossRushAvailable(drops, settings, game, now)

  const subtitle = game.victoryLap
    ? `World ${game.world} cleared · bonus pull on each drop`
    : game.bossGate
      ? `Beat ${game.enemy?.name ?? 'the boss'} to open World ${game.world + 1}`
      : game.enemy?.boss
        ? 'Boss stage · clear a drop to challenge'
        : 'Clear a drop to fight'

  const saveOrder = async (next: Role[]) => {
    if (next.every((role, i) => role === currentOrder[i])) {
      setOptimisticOrder(null)
      return
    }
    setOptimisticOrder({ baseKey: currentOrderKey, order: next })
    haptics.tick()
    try {
      const fresh = await storage.getSettings()
      await storage.putSettings({ ...fresh, team: setTeamOrder(fresh.team, next) })
    } catch {
      setOptimisticOrder(null)
    }
  }

  const savePick = async (role: Role, cardId: string) => {
    haptics.tick()
    const fresh = await storage.getSettings()
    await storage.putSettings({ ...fresh, team: setRolePick(fresh.team, role, cardId) })
  }

  const runEndless = async () => {
    haptics.tap()
    const run = endlessClimb(game.lineup)
    const prevBest = settings.endlessBest ?? 0
    const isNewBest = run.floor > prevBest
    const best = Math.max(prevBest, run.floor)
    setEndlessModal({ at: Date.now(), run, lineup: game.lineup, best, isNewBest })
    if (isNewBest) {
      haptics.success()
      const fresh = await storage.getSettings()
      if (run.floor > (fresh.endlessBest ?? 0)) {
        await storage.putSettings({ ...fresh, endlessBest: run.floor })
      }
    }
  }

  const runBossRush = async () => {
    if (!bossRushReady || runningRush) return
    setRunningRush(true)
    haptics.tap()
    try {
      const fresh = await storage.getSettings()
      if (fresh.bossRush?.[game.season.index] != null) return
      const run = bossRush(game.lineup, game.beatenBosses, fresh.dropSeed ?? '', game.season.index)
      const at = Math.max(Date.now(), now)
      const priorStars = new Map(game.owned.map((card) => [card.id, card.stars]))
      const nextSettings = {
        ...fresh,
        bossRush: { ...(fresh.bossRush ?? {}), [game.season.index]: { beaten: run.beaten, at } },
      }
      await storage.putSettings(nextSettings)
      const nextGame = deriveGame(drops, nextSettings, at, cardioAt)
      const ownedById = new Map(nextGame.owned.map((card) => [card.id, card]))
      const rewards = run.pulls.flatMap((pulled, idx) => {
        const ownedCard = ownedById.get(pulled.id)
        if (!ownedCard) return []
        const prev = priorStars.get(pulled.id) ?? 0
        const label: 'New!' | '+1 star' | '+1 level' =
          prev === 0 ? 'New!' : prev === CARD.maxStars ? '+1 level' : '+1 star'
        priorStars.set(pulled.id, Math.min(CARD.maxStars, prev + 1))
        return [{ key: `${pulled.id}-${idx}`, card: ownedCard, label }]
      })
      if (run.beaten > 0) haptics.success()
      setRushModal({
        season: game.season.index,
        at,
        run,
        lineup: game.lineup,
        selectedBattle: Math.max(0, run.battles.length - 1),
        rewards,
      })
    } finally {
      setRunningRush(false)
    }
  }

  const selectedCard = selectedRole ? lineupByRole.get(selectedRole) : undefined
  const selectedIndex = selectedRole ? currentOrder.indexOf(selectedRole) : -1
  const swapCandidates = selectedRole ? sortRoleCards(game.owned, selectedRole) : []

  return (
    <div className="flex h-full flex-col">
      <header className="safe-top px-[18px] pb-3">
        <h1 className="text-[30px] leading-tight">{teamHeadline(game)}</h1>
        <p className="text-sm font-bold text-muted">{subtitle}</p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-[18px] pb-4">
        {/* Current enemy card (with trait) or Victory lap notice */}
        {game.enemy ? (
          <div className="mx-auto w-[184px]">
            <Card enemy={game.enemy} level={enemyLevel} />
          </div>
        ) : (
          <div className="row p-4 text-center">
            <p className="font-display text-lg font-black">World {game.world} cleared</p>
            <p className="mt-1 text-xs font-bold text-muted">
              Every cleared drop grants a bonus pull until World {game.world + 1} opens.
            </p>
          </div>
        )}

        {/* 4 lineup cards in a row, front on the left */}
        <section className="mt-4" aria-label="Lineup">
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <h2 className="text-base">Lineup</h2>
            <span className="text-[11px] font-bold text-muted">Front ← · Tap to swap · Drag</span>
          </div>

          <Reorder.Group
            as="div"
            axis="x"
            values={displayOrder}
            onReorder={(next) => {
              dragOrderRef.current = next
              setOptimisticOrder({ baseKey: currentOrderKey, order: next })
            }}
            className="flex gap-1.5"
          >
            {displayOrder.map((role, index) => {
              const card = lineupByRole.get(role)
              if (!card) return null
              return (
                <Reorder.Item
                  as="div"
                  key={role}
                  value={role}
                  className="flex min-w-0 flex-1 cursor-grab flex-col select-none active:cursor-grabbing"
                  onDragStart={() => {
                    dragging.current = true
                  }}
                  onDragEnd={() => {
                    const next = dragOrderRef.current
                    dragOrderRef.current = null
                    setTimeout(() => {
                      dragging.current = false
                    }, 80)
                    if (next) void saveOrder(next)
                    else setOptimisticOrder(null)
                  }}
                >
                  <button
                    type="button"
                    draggable={false}
                    aria-label={`${card.name}, ${ROLE_LABEL[role]}, slot ${index + 1}${index === 0 ? ' (front)' : ''}`}
                    onClick={() => {
                      if (dragging.current) return
                      haptics.tap()
                      setSelectedRole(role)
                    }}
                    className="press flex w-full flex-1 flex-col items-stretch text-left"
                  >
                    <Card card={card} />
                  </button>
                  <p className="mt-1 shrink-0 text-center text-[10px] font-extrabold text-muted">
                    {index === 0 ? 'Front' : `#${index + 1}`}
                  </p>
                </Reorder.Item>
              )
            })}
          </Reorder.Group>
        </section>

        {/* Battle replay & modes */}
        <section className="stagger mt-4 space-y-1.5" aria-label="Modes and history">
          <button
            type="button"
            disabled={!lastBattle}
            onClick={() => {
              if (!lastBattle) return
              haptics.tap()
              setReplayOpen(true)
            }}
            className={`row flex w-full items-center gap-3 px-4 py-3.5 text-left ${
              lastBattle ? 'press' : 'cursor-default opacity-55'
            }`}
          >
            <Play size={20} weight="regular" className="shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold">Last battle</div>
              <div className="truncate text-xs font-semibold text-muted">
                {lastBattle
                  ? `World ${lastBattle.world} · stage ${lastBattle.world}-${lastBattle.stage} · ${lastBattle.result.won ? 'Victory' : 'Defeat'}`
                  : 'Clear a drop to fight your first battle'}
              </div>
            </div>
            {lastBattle && (
              <span className={`chip shrink-0 ${lastBattle.result.won ? 'bg-healthy' : 'bg-[#26262b] text-text'}`}>
                Replay
              </span>
            )}
          </button>

          {bossRushReady && (
            <button
              type="button"
              disabled={runningRush}
              onClick={() => void runBossRush()}
              className="chunky flex w-full items-center gap-3 rounded-[18px] bg-attention px-4 py-3.5 text-left text-on-pastel [--lip:#d9be55]"
            >
              <Crown size={22} weight="duotone" className="shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="font-display font-black">Boss Rush</div>
                <div className="truncate text-xs font-bold opacity-80">
                  Season {game.season.index + 1} · {game.beatenBosses} {game.beatenBosses === 1 ? 'boss' : 'bosses'} · Rare+ pulls
                </div>
              </div>
              <span className="chip shrink-0 bg-attention-chip">Fight</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void runEndless()}
            className="row press flex w-full items-center gap-3 px-4 py-3.5 text-left"
          >
            <TrendUp size={20} weight="regular" className="shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold">Endless Climb</div>
              <div className="tabular truncate text-xs font-semibold text-muted">
                {settings.endlessBest ? `Best floor ${settings.endlessBest}` : 'Climb until your first loss'}
              </div>
            </div>
            <span className="shrink-0 text-xs font-extrabold text-muted underline underline-offset-3">Climb</span>
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.tap()
              nav('/collection')
            }}
            className="row press flex w-full items-center gap-3 px-4 py-3.5 text-left"
          >
            <Cards size={20} weight="regular" className="shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold">Collection</div>
              <div className="tabular truncate text-xs font-semibold text-muted">
                {game.owned.length}/36 collected
              </div>
            </div>
            <CaretRight size={18} weight="regular" className="shrink-0 text-muted" aria-hidden="true" />
          </button>
        </section>
      </div>

      {/* Card detail sheet: full card with skill, accessible position controls, and Swap list */}
      <Sheet
        open={selectedCard != null}
        onClose={() => setSelectedRole(null)}
        title={selectedCard ? `${selectedCard.name} · ${ROLE_LABEL[selectedCard.role]}` : ''}
      >
        {selectedCard && selectedRole && (
          <div className="min-h-0 space-y-4 overflow-y-auto pb-3">
            <div className="mx-auto w-[196px]">
              <Card card={selectedCard} showSkill />
            </div>

            <div className="row flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-extrabold">Lineup position</div>
                <div className="text-xs font-semibold text-muted">
                  Slot {selectedIndex + 1} of 4{selectedIndex === 0 ? ' (Front)' : selectedIndex === 3 ? ' (Back)' : ''}
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={selectedIndex <= 0}
                  aria-label="Move left toward front"
                  onClick={() => void saveOrder(moveRole(currentOrder, selectedRole, -1))}
                  className="press inline-flex min-h-10 items-center gap-1 rounded-xl bg-surface-hover px-3 text-xs font-extrabold disabled:opacity-35"
                >
                  <ArrowLeft size={14} weight="bold" />
                  Left
                </button>
                <button
                  type="button"
                  disabled={selectedIndex < 0 || selectedIndex >= currentOrder.length - 1}
                  aria-label="Move right toward back"
                  onClick={() => void saveOrder(moveRole(currentOrder, selectedRole, 1))}
                  className="press inline-flex min-h-10 items-center gap-1 rounded-xl bg-surface-hover px-3 text-xs font-extrabold disabled:opacity-35"
                >
                  Right
                  <ArrowRight size={14} weight="bold" />
                </button>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm">Swap {ROLE_LABEL[selectedRole]}</h3>
              <div className="space-y-1.5">
                {swapCandidates.map((candidate) => {
                  const active = candidate.id === selectedCard.id
                  const frame = RARITY_COLOR[candidate.rarity]
                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      disabled={active}
                      onClick={() => void savePick(selectedRole, candidate.id)}
                      className={`row flex w-full items-center gap-3 px-3 py-2.5 text-left ${
                        active ? 'cursor-default' : 'press'
                      }`}
                    >
                      <div
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-bg"
                        style={{ border: `2px solid ${frame}` }}
                      >
                        <Sprite layers={cardPortrait(candidate)} scale={1} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-extrabold">{candidate.name}</div>
                        <div className="truncate text-xs font-semibold text-muted">
                          {candidate.rarity} · {candidate.stars} {candidate.stars === 1 ? 'star' : 'stars'} · Era {candidate.era}
                        </div>
                        <div className="tabular text-[11px] font-bold text-muted">
                          ATK {Math.round(candidate.atk)} · DEF {Math.round(candidate.def)} · HP {Math.round(candidate.maxHp)}
                        </div>
                      </div>
                      {active ? (
                        <span className="chip shrink-0 bg-healthy">Active</span>
                      ) : (
                        <span className="shrink-0 text-xs font-extrabold text-muted underline underline-offset-3">Swap</span>
                      )}
                    </button>
                  )
                })}
              </div>
              {swapCandidates.length <= 1 && (
                <p className="mt-2 text-center text-xs font-semibold text-muted">
                  Clear more drops to pull other {ROLE_LABEL[selectedRole]} cards.
                </p>
              )}
            </div>
          </div>
        )}
      </Sheet>

      {/* Last battle replay sheet */}
      <Sheet open={replayOpen && lastBattle != null} onClose={() => setReplayOpen(false)} title="Last battle">
        {lastBattle && (
          <div className="min-h-0 overflow-y-auto pb-3">
            <BattlePlayback battle={lastBattle} onTrained={() => setReplayOpen(false)} />
          </div>
        )}
      </Sheet>

      {/* Endless Climb sheet */}
      <Sheet open={endlessModal != null} onClose={() => setEndlessModal(null)} title="Endless Climb">
        {endlessModal && (() => {
          const { run, lineup, best, isNewBest, at } = endlessModal
          const finalFloor = run.finalBattle
          const playbackBattle: CampaignBattle = {
            dropId: `endless-${finalFloor.floor}`,
            at,
            world: finalFloor.world,
            stage: finalFloor.stage,
            lineup,
            enemy: finalFloor.enemy,
            crit: false,
            result: finalFloor.result,
          }
          return (
            <div className="min-h-0 space-y-3 overflow-y-auto pb-3">
              <div className="row flex items-center justify-between gap-3 px-4 py-3.5">
                <div>
                  <div className="text-xs font-bold text-muted">Floor reached</div>
                  <div className="tabular font-display text-[30px] leading-tight font-black">
                    Floor {run.floor}
                  </div>
                  <div className="tabular text-xs font-bold text-muted">
                    Best ever: Floor {best}
                  </div>
                </div>
                {isNewBest && <span className="chip shrink-0 bg-healthy">New best</span>}
              </div>

              <BattlePlayback
                battle={playbackBattle}
                title={`Floor ${finalFloor.floor} · ${finalFloor.enemy.name}`}
                enemyLevel={finalFloor.floor}
                winText={`Floor ${finalFloor.floor} cleared`}
                lossText={
                  run.floor > 0
                    ? `Cleared ${run.floor} ${run.floor === 1 ? 'floor' : 'floors'} · stopped by ${finalFloor.enemy.name}`
                    : `Stopped on floor 1 by ${finalFloor.enemy.name}`
                }
              />
            </div>
          )
        })()}
      </Sheet>

      {/* Boss Rush sheet */}
      <Sheet open={rushModal != null} onClose={() => setRushModal(null)} title="Boss Rush">
        {rushModal && (() => {
          const { run, lineup, at, season, selectedBattle, rewards } = rushModal
          const active = run.battles[selectedBattle]
          const playbackBattle: CampaignBattle | undefined = active
            ? {
                dropId: `rush-${season}-${active.world}`,
                at,
                world: active.world,
                stage: active.stage,
                lineup,
                enemy: active.enemy,
                crit: false,
                result: active.result,
              }
            : undefined
          return (
            <div className="min-h-0 space-y-3 overflow-y-auto pb-3">
              <div className="row flex items-center justify-between gap-3 px-4 py-3.5">
                <div>
                  <div className="text-xs font-bold text-muted">Season {season + 1} Boss Rush</div>
                  <div className="tabular font-display text-[26px] leading-tight font-black">
                    {run.beaten}/{run.total} {run.total === 1 ? 'boss' : 'bosses'} beaten
                  </div>
                  <div className="text-xs font-bold text-muted">
                    {run.beaten > 0
                      ? `${run.beaten} Rare+ ${run.beaten === 1 ? 'pull' : 'pulls'} added to your collection`
                      : 'Train up and try again next season'}
                  </div>
                </div>
                {run.beaten > 0 && <span className="chip shrink-0 bg-healthy">+{run.beaten}</span>}
              </div>

              {rewards.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm">Rewards</h3>
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {rewards.map(({ key, card, label }) => (
                      <div key={key} className="flex w-[144px] shrink-0 flex-col items-center gap-1.5">
                        <div className="w-full">
                          <Card card={card} />
                        </div>
                        <span className={`chip ${label === 'New!' ? 'bg-healthy' : 'bg-attention'}`}>
                          {label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {run.battles.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {run.battles.map((b, idx) => (
                    <button
                      key={b.world}
                      type="button"
                      onClick={() => setRushModal({ ...rushModal, selectedBattle: idx })}
                      className={`press rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                        idx === selectedBattle ? 'bg-text text-bg' : 'bg-surface text-muted'
                      }`}
                    >
                      W{b.world} {b.enemy.name} · {b.result.won ? 'Win' : 'Loss'}
                    </button>
                  ))}
                </div>
              )}

              {playbackBattle && active && (
                <BattlePlayback
                  battle={playbackBattle}
                  title={`World ${active.world} Boss · ${active.enemy.name}`}
                  winText={`${active.enemy.name} defeated!`}
                  lossText={`Stopped by ${active.enemy.name}`}
                />
              )}
            </div>
          )
        })()}
      </Sheet>
    </div>
  )
}
