import { useMemo, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { TopBar } from '../components/ui'
import type { Role } from '../core/types'
import { cardPortrait } from '../game/art/portraits'
import { Card } from '../game/Card'
import { CARDS, type Card as CardDef } from '../game/cards'
import { Sprite } from '../game/Sprite'
import type { TeamCard } from '../game/team'
import { collectionRows } from '../game/teamUi'
import { useGame } from '../game/useGame'
import { haptics } from '../platform/haptics'

const ROLE_LABEL: Record<Role, string> = {
  tank: 'Tank',
  fighter: 'Fighter',
  mage: 'Mage',
  healer: 'Healer',
}

/** Collection screen: 4 role rows sorted by rarity; owned cards full, unowned dark silhouette with "?". */
export function Collection() {
  const { game } = useGame()
  const [selected, setSelected] = useState<TeamCard | null>(null)
  const rows = useMemo(() => (game ? collectionRows(game.owned) : []), [game])

  if (!game) return null

  return (
    <div className="flex h-full flex-col">
      <TopBar
        back="/team"
        title={
          <h1 className="tabular truncate font-display text-xl font-black">
            {game.owned.length}/{CARDS.length} collected
          </h1>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-[18px] pb-6">
        <div className="stagger space-y-5">
          {rows.map((row) => (
            <section key={row.role} aria-label={ROLE_LABEL[row.role]}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-base">{ROLE_LABEL[row.role]}</h2>
                <span className="tabular text-xs font-extrabold text-muted">
                  {row.ownedCount}/{row.total}
                </span>
              </div>

              <div className="no-scrollbar -mx-[18px] flex items-stretch gap-2 overflow-x-auto px-[18px] pb-1">
                {row.slots.map(({ card, owned }) =>
                  owned ? (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        haptics.tap()
                        setSelected(owned)
                      }}
                      className="press flex w-[136px] shrink-0 flex-col items-stretch text-left"
                    >
                      <Card card={owned} />
                    </button>
                  ) : (
                    <UnownedCard key={card.id} card={card} />
                  ),
                )}
              </div>
            </section>
          ))}
        </div>
      </div>

      <Sheet
        open={selected != null}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.name} · ${ROLE_LABEL[selected.role]}` : ''}
      >
        {selected && (
          <div className="min-h-0 space-y-3 overflow-y-auto pb-3 text-center">
            <div className="mx-auto w-[196px]">
              <Card card={selected} showSkill />
            </div>
            <p className="tabular text-xs font-bold text-muted">
              Era {selected.era} · {selected.stars} {selected.stars === 1 ? 'star' : 'stars'}
            </p>
          </div>
        )}
      </Sheet>
    </div>
  )
}

function UnownedCard({ card }: { card: CardDef }) {
  const portrait = useMemo(() => cardPortrait(card), [card])
  return (
    <article
      aria-label={`Unowned ${ROLE_LABEL[card.role]}, ${card.rarity}`}
      className="flex w-[136px] shrink-0 flex-col rounded-[16px] border-2 border-[#26262b] bg-surface p-2 text-center"
    >
      <div className="relative grid justify-items-center overflow-hidden rounded-[10px] bg-bg pt-5 pb-1">
        <div className="grid h-16 place-items-center opacity-70 brightness-0 invert-[0.16]" aria-hidden="true">
          <Sprite layers={portrait} />
        </div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid place-items-center font-display text-3xl font-black text-muted"
        >
          ?
        </span>
      </div>
      <h3 className="mt-1.5 text-sm leading-tight text-faint">?</h3>
      <p className="mt-0.5 text-[11px] leading-tight text-muted">
        {ROLE_LABEL[card.role]} · {card.rarity}
      </p>
      <div className="mt-auto pt-3 text-[11px] font-extrabold text-faint">Unowned</div>
    </article>
  )
}
