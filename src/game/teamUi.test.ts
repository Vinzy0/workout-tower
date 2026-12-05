import { describe, expect, it } from 'vitest'
import { isoDate } from '../core/drops'
import { addWeeks } from '../core/tower'
import type { Drop, Muscle, Rarity } from '../core/types'
import { DEFAULT_ORDER } from './balance'
import { bossRushPull, deriveGame, previewPull, pullCard } from './team'
import {
  collectionRows,
  moveRole,
  normalizeOrder,
  reorderRoles,
  setRolePick,
  setTeamOrder,
  sortRoleCards,
  teamHeadline,
} from './teamUi'
import { memoDeriveGame } from './useGame'

const EPOCH = new Date(2026, 0, 5).getTime()
const DAY = 86_400_000
const SEASON_TWO = addWeeks(EPOCH, 6)

function clear(id: string, muscles: Muscle[], rarity: Rarity = 'common', at = EPOCH): Drop {
  return {
    id, muscles, rarity, kind: 'summon', day: isoDate(at), openedAt: at, updatedAt: at,
    clearedAt: at, exerciseIds: [...muscles], sets: 3,
  }
}

describe('previewPull', () => {
  it('marks unowned cards as New! and already-owned cards as +1 star', () => {
    const baseGame = deriveGame([], {}, EPOCH)
    // Starters are common swordsman, fire-mage, shieldbearer, cleric; rare pull is always New!
    const fresh = previewPull({ id: 'pull-5', muscles: ['core', 'biceps', 'chest', 'quads'], rarity: 'rare' }, baseGame)
    expect(fresh?.card.id).toBe(pullCard('pull-5', ['core', 'biceps', 'chest', 'quads'], 'rare')?.id)
    expect(fresh).toMatchObject({ isNew: true, bonusLevel: false, label: 'New!', card: { stars: 1, era: 1 } })

    // Pulling a duplicate of a starter common shows +1 star with 2 stars previewed.
    const dupDrop = { id: 'dup-starter', muscles: ['biceps'] as Muscle[], rarity: 'common' as Rarity }
    const expectedId = pullCard(dupDrop.id, dupDrop.muscles, dupDrop.rarity)!.id
    const starterOwned = baseGame.owned.some((c) => c.id === expectedId)
    const dupGame = starterOwned ? baseGame : deriveGame([clear(dupDrop.id, dupDrop.muscles, dupDrop.rarity)], {}, EPOCH)
    const dup = previewPull(dupDrop, dupGame)
    expect(dup).toMatchObject({ isNew: false, bonusLevel: false, label: '+1 star', card: { id: expectedId, stars: 2 } })
  })

  it('marks copies past 5 stars as +1 level and raises era in later worlds', () => {
    const fiveCopies = Array.from({ length: 5 }, (_, i) => clear(`leg-${i}`, ['quads'], 'legendary', EPOCH + i * DAY))
    const maxedGame = deriveGame(fiveCopies, {}, EPOCH + 4 * DAY)
    const extra = previewPull({ id: 'leg-5', muscles: ['hams'], rarity: 'legendary' }, maxedGame)
    expect(extra).toMatchObject({ isNew: false, bonusLevel: true, label: '+1 level', card: { id: 'liora', stars: 5 } })

    // In world 2, a duplicate raises era to 2.
    const groups: Muscle[][] = [['core', 'biceps', 'chest', 'quads'], ['back', 'triceps', 'shoulders', 'hams']]
    const beatW1 = Array.from({ length: 12 }, (_, i) => clear(`campaign-${i + 1}`, groups[i % 2], 'legendary', EPOCH + i * DAY))
    const w2Game = deriveGame(beatW1, {}, SEASON_TWO)
    expect(w2Game.world).toBe(2)
    const w2Dup = previewPull({ id: 'world-2-pull', muscles: ['triceps'], rarity: 'legendary' }, w2Game)
    expect(w2Dup).toMatchObject({ isNew: false, label: '+1 star', card: { id: 'kael', era: 2 } })
  })

  it('returns undefined when a drop has no muscles', () => {
    const game = deriveGame([], {}, EPOCH)
    expect(previewPull({ id: 'empty', muscles: [], rarity: 'common' }, game)).toBeUndefined()
  })
})

describe('teamHeadline', () => {
  it('formats normal stage, Victory lap, and Boss gate', () => {
    expect(teamHeadline({ world: 1, stage: 4, victoryLap: false, bossGate: false })).toBe('World 1 · stage 1-4')
    expect(teamHeadline({ world: 2, stage: 10, victoryLap: false, bossGate: false })).toBe('World 2 · stage 2-10')
    expect(teamHeadline({ world: 1, stage: 11, victoryLap: true, bossGate: false })).toBe('Victory lap')
    expect(teamHeadline({ world: 1, stage: 10, victoryLap: false, bossGate: true })).toBe('Boss gate')
  })
})

describe('lineup reorder and swap helpers', () => {
  it('normalizes missing and duplicate roles into a 4-role order', () => {
    expect(normalizeOrder(undefined)).toEqual(['tank', 'fighter', 'mage', 'healer'])
    expect(normalizeOrder(['mage', 'mage', 'healer'])).toEqual(['mage', 'healer', 'tank', 'fighter'])
  })

  it('reorders by index and moves a role left/right clamped at the edges', () => {
    expect(reorderRoles(['tank', 'fighter', 'mage', 'healer'], 0, 2)).toEqual(['fighter', 'mage', 'tank', 'healer'])
    expect(moveRole(['tank', 'fighter', 'mage', 'healer'], 'fighter', -1)).toEqual(['fighter', 'tank', 'mage', 'healer'])
    expect(moveRole(['tank', 'fighter', 'mage', 'healer'], 'tank', -1)).toEqual(['tank', 'fighter', 'mage', 'healer'])
    expect(moveRole(['tank', 'fighter', 'mage', 'healer'], 'healer', 1)).toEqual(['tank', 'fighter', 'mage', 'healer'])
  })

  it('updates picks and order without clobbering the other field', () => {
    const withPick = setRolePick({ order: ['mage', 'tank', 'fighter', 'healer'] }, 'fighter', 'kael')
    expect(withPick).toEqual({ order: ['mage', 'tank', 'fighter', 'healer'], picks: { fighter: 'kael' } })

    const withOrder = setTeamOrder(withPick, ['healer', 'tank', 'fighter', 'mage'])
    expect(withOrder).toEqual({ order: ['healer', 'tank', 'fighter', 'mage'], picks: { fighter: 'kael' } })
  })

  it('sorts owned cards of a role with strongest first', () => {
    const drops = [
      clear('a', ['biceps'], 'rare', EPOCH),
      clear('b', ['triceps'], 'legendary', EPOCH + DAY),
    ]
    const game = deriveGame(drops, {}, EPOCH + DAY)
    const fighters = sortRoleCards(game.owned, 'fighter')
    expect(fighters[0].id).toBe('kael')
    expect(fighters.at(-1)?.rarity).toBe('common')
  })
})

describe('memoDeriveGame', () => {
  it('returns the cached reference for unchanged drops and settings and recomputes when inputs change', () => {
    const drops = [clear('m1', ['core', 'biceps', 'chest'], 'rare', EPOCH)]
    const settings = { id: 'settings' as const, unit: 'kg' as const, updatedAt: EPOCH, dropSeed: '0123456789abcdef' }

    const first = memoDeriveGame(drops, settings, EPOCH)
    const second = memoDeriveGame([...drops], { ...settings }, EPOCH)
    expect(second).toBe(first)

    const reordered = memoDeriveGame(drops, {
      ...settings,
      updatedAt: EPOCH + 1,
      team: { order: ['fighter', 'tank', 'mage', 'healer'] },
    }, EPOCH)
    expect(reordered).not.toBe(first)
    expect(reordered.lineup[0].role).toBe('fighter')

    const withNewDrop = memoDeriveGame([...drops, clear('m2', ['quads'], 'common', EPOCH + DAY)], settings, EPOCH + DAY)
    expect(withNewDrop).not.toBe(first)
    expect(withNewDrop.levels.healer).toBe(1)

    const withRush = memoDeriveGame(drops, {
      ...settings,
      bossRush: { 0: { beaten: 1, at: EPOCH } },
    }, EPOCH)
    expect(withRush).not.toBe(first)
    expect(withRush.owned.some((card) => card.id === bossRushPull(settings.dropSeed, 0, 0).id)).toBe(true)
  })
})

describe('collectionRows', () => {
  it('groups all 36 cards into 4 role rows sorted by rarity and maps owned vs unowned', () => {
    const starterGame = deriveGame([], {}, EPOCH)
    const rows = collectionRows(starterGame.owned)
    expect(rows.map((row) => row.role)).toEqual([...DEFAULT_ORDER])
    expect(rows.reduce((sum, row) => sum + row.total, 0)).toBe(36)

    const expectedRarities = [
      'common', 'common',
      'uncommon', 'uncommon',
      'rare', 'rare',
      'epic', 'epic',
      'legendary',
    ]
    for (const row of rows) {
      expect(row.total).toBe(9)
      expect(row.ownedCount).toBe(1) // 1 starter per role
      expect(row.slots.map((slot) => slot.card.rarity)).toEqual(expectedRarities)
      expect(row.slots[0].owned?.id).toBe(row.slots[0].card.id)
      expect(row.slots.slice(1).every((slot) => slot.owned == null)).toBe(true)
    }

    const withLegendary = deriveGame([clear('l1', ['biceps'], 'legendary', EPOCH)], {}, EPOCH)
    const fighterRow = collectionRows(withLegendary.owned).find((row) => row.role === 'fighter')!
    expect(fighterRow.ownedCount).toBe(2)
    expect(fighterRow.slots.at(-1)?.owned?.id).toBe('kael')
  })
})
