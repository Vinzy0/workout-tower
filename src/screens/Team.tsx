import { ArrowLeft, ArrowRight, Cards, Play, TrendUp } from '@phosphor-icons/react'
import { Reorder } from 'motion/react'
import { useRef, useState } from 'react'
import { BattlePlayback } from '../components/BattlePlayback'
import { Sheet } from '../components/Sheet'
import type { Role } from '../core/types'
import { cardPortrait } from '../game/art/portraits'
import { BOSS_STAGE } from '../game/balance'
import { Card } from '../game/Card'
import { Sprite } from '../game/Sprite'
import { RARITY_COLOR } from '../game/spritePixels'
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

/** Team tab: current enemy, 4-card lineup (swap + drag reorder), and battle/mode entries. */
export function Team() {
  const { game, settings } = useGame()
  const [selectedRole, setSelectedRole] = useState<Role | null>(null)
  const [replayOpen, setReplayOpen] = useState(false)
  const [optimisticOrder, setOptimisticOrder] = useState<{ baseKey: string; order: Role[] } | null>(null)
  const dragging = useRef(false)
  const dragOrderRef = useRef<Role[] | null>(null)

  if (!game || !settings) return null

  const currentOrder = game.lineup.map((card) => card.role)
  const currentOrderKey = currentOrder.join(',')
  const displayOrder = optimisticOrder && optimisticOrder.baseKey === currentOrderKey ? optimisticOrder.order : currentOrder
  const lineupByRole = new Map(game.lineup.map((card) => [card.role, card]))
  const enemyLevel = (game.world - 1) * BOSS_STAGE + game.stage
  const lastBattle = game.battles.at(-1)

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

          <button
            type="button"
            disabled
            aria-disabled="true"
            className="row flex w-full cursor-default items-center gap-3 px-4 py-3.5 text-left opacity-55"
          >
            <TrendUp size={20} weight="regular" className="shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold">Endless Climb</div>
              <div className="truncate text-xs font-semibold text-muted">
                {settings.endlessBest ? `Best floor ${settings.endlessBest} · Coming soon` : 'Coming soon'}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled
            aria-disabled="true"
            className="row flex w-full cursor-default items-center gap-3 px-4 py-3.5 text-left opacity-55"
          >
            <Cards size={20} weight="regular" className="shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold">Collection</div>
              <div className="truncate text-xs font-semibold text-muted">
                {game.owned.length}/36 collected · Coming soon
              </div>
            </div>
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
    </div>
  )
}
