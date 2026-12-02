import { Crown, Heart, Shield, Sword } from '@phosphor-icons/react'
import { useMemo } from 'react'
import { cardPortrait, enemyPortrait } from './art/portraits'
import type { Enemy } from './battle'
import { SKILL_TEXT } from './cards'
import { ENEMY_TRAIT_TEXT } from './enemyTraits'
import { Sprite } from './Sprite'
import { RARITY_COLOR } from './spritePixels'
import type { TeamCard } from './team'

export type CardProps = { hp?: number; showSkill?: boolean } & (
  | { card: TeamCard; enemy?: never }
  | { card?: never; enemy: Enemy; level: number }
)

const formatStat = (value: number) => String(Math.round(value))
const capitalise = (value: string) => value[0].toUpperCase() + value.slice(1)

export function Card(props: CardProps) {
  const { card, enemy, hp, showSkill } = props
  const { name, atk, def, maxHp } = card ?? enemy
  const role = card?.role
  const skill = card?.skill
  const rarity = card?.rarity
  const portrait = useMemo(() => role && skill && rarity ? cardPortrait({ role, skill, rarity }) : enemyPortrait(name),
    [role, skill, rarity, name])
  const boss = enemy?.boss ?? false
  const level = props.enemy ? props.level : props.card.level
  const color = RARITY_COLOR[rarity ?? (boss ? 'legendary' : 'common')]
  const health = Math.max(0, Math.min(hp ?? maxHp, maxHp))
  const healthPercent = maxHp > 0 ? (health / maxHp) * 100 : 0
  const subline = card
    ? `${capitalise(card.role)} · ${card.rarity} · ${card.stars} ${card.stars === 1 ? 'star' : 'stars'}`
    : `Trait: ${ENEMY_TRAIT_TEXT[enemy.twist]}`
  const stats = [
    { label: 'ATK', value: atk, Icon: Sword },
    { label: 'DEF', value: def, Icon: Shield },
    { label: 'HP', value: maxHp, Icon: Heart },
  ]

  return (
    <article
      className="@container flex h-full min-w-0 flex-col rounded-[16px] bg-surface p-1 text-center @min-[130px]:p-2"
      style={{ border: `${boss ? 3 : 2}px solid ${color}` }}
    >
      <div className="relative grid justify-items-center overflow-hidden rounded-[10px] bg-bg pt-5 pb-1">
        <span className="absolute top-1 left-1 z-10 rounded-md bg-surface px-1 text-[10px] font-extrabold tabular-nums @min-[130px]:px-1.5 @min-[130px]:text-[11px]">
          Lv {level}
        </span>
        {boss && <Crown size={16} weight="fill" className="absolute top-1 right-1" color={color} aria-label="Boss" />}
        <div className={`grid h-16 place-items-center ${card?.tired ? 'grayscale' : ''}`}>
          {portrait && <Sprite layers={portrait} />}
        </div>
      </div>
      <h3 className="mt-1 text-[10.5px] leading-tight text-balance @min-[130px]:mt-1.5 @min-[130px]:text-sm">{name}</h3>
      <p className="mt-0.5 text-[9.5px] leading-tight text-pretty text-muted @min-[130px]:text-[11px]">{subline}</p>
      {showSkill && card && (
        <p className="mt-1.5 text-[11px] leading-snug text-muted">{SKILL_TEXT[card.skill]}</p>
      )}
      {card?.tired && <span className="sr-only">Tired</span>}
      <dl className="mt-auto grid grid-cols-3 gap-0.5 pt-1.5 tabular-nums @min-[130px]:gap-1 @min-[130px]:pt-2">
        {stats.map(({ label, value, Icon }) => (
          <div key={label} className="min-w-0">
            <dt className="grid justify-items-center text-[8px] leading-tight font-extrabold text-muted @min-[130px]:text-[10px]">
              <Icon className="size-3 @min-[130px]:size-3.5" aria-hidden="true" />
              {label}
            </dt>
            <dd className="text-[10.5px] leading-tight font-extrabold @min-[130px]:text-xs">{formatStat(value)}</dd>
          </div>
        ))}
      </dl>
      <div
        className="bar mt-1.5 h-2"
        role="progressbar"
        aria-label="Health"
        aria-valuemin={0}
        aria-valuemax={maxHp}
        aria-valuenow={health}
        aria-valuetext={`${formatStat(health)} of ${formatStat(maxHp)} HP`}
      >
        <div className={enemy ? 'bg-error' : 'bg-healthy-chip'} style={{ width: `${healthPercent}%` }} />
      </div>
    </article>
  )
}
