import { describe, expect, it } from 'vitest'
import { groupColor, groupOf, LIBRARY, poolFor } from './library'
import { MUSCLES } from './types'

// The drop pool from PRD 2.1, per muscle.
const POOL = {
  chest: ['db-bench-press', 'incline-db-press', 'db-floor-press', 'push-up', 'chest-dip', 'db-fly'],
  back: ['pull-up', 'chin-up', 'lat-pulldown', 'one-arm-db-row', 'chest-supported-db-row', 'db-pullover', 'straight-arm-pulldown'],
  shoulders: ['db-shoulder-press', 'arnold-press', 'pike-push-up', 'lateral-raise', 'face-pull', 'chest-supported-rear-delt-fly', 'incline-y-raise', 'shrugs'],
  biceps: ['db-curl', 'hammer-curl', 'incline-db-curl', 'concentration-curl'],
  triceps: ['dips', 'diamond-push-up', 'close-grip-db-press', 'cable-triceps-pushdown', 'cable-overhead-triceps-extension', 'db-skull-crusher', 'triceps-kickback'],
  quads: ['goblet-squat', 'bulgarian-split-squat', 'db-lunge', 'db-step-up', 'jump-squat'],
  hams: ['db-romanian-deadlift', 'single-leg-rdl', 'bench-hip-thrust', 'glute-bridge', 'db-calf-raise'],
  core: ['captain-s-chair-knee-raise', 'hanging-leg-raise', 'ab-wheel-rollout', 'cable-crunch', 'plank-reps-seconds', 'russian-twist', 'db-side-bend', 'dead-bug'],
}

// Old library ids kept out of the pool. They must never disappear: sessions reference them.
const RETIRED = [
  'rear-delt-fly', 'front-raise', 'upright-row', 'cable-lateral-raise', 'inverted-row', 'superman', 'renegade-row', 'seated-cable-row',
  'cable-curl', 'preacher-curl-ez-bar', 'overhead-triceps-extension', 'bodyweight-squat', 'crunch', 'mountain-climber', 'bicycle-crunch',
]

const ids = (xs: { id: string }[]) => xs.map((x) => x.id.replace(/^lib-/, '')).sort()

describe('poolFor', () => {
  it('matches the 2.1 table per muscle with all gear on (50 in total)', () => {
    for (const m of MUSCLES) expect(ids(poolFor(m)), m).toEqual([...POOL[m]].sort())
    expect(MUSCLES.flatMap((m) => poolFor(m))).toHaveLength(50)
  })

  it('drops exercises whose gear is not owned', () => {
    expect(ids(poolFor('back', ['pullupBar']))).toEqual(['chin-up', 'pull-up'])
    expect(ids(poolFor('chest', []))).toEqual(['push-up'])
    expect(poolFor('biceps', ['bench'])).toEqual([])
  })

  it('has a compound for every muscle except biceps and core', () => {
    const noCompound = MUSCLES.filter((m) => !poolFor(m).some((l) => l.compound))
    expect(noCompound).toEqual(['biceps', 'core'])
  })
})

describe('LIBRARY', () => {
  it('keeps retired ids out of the pool but still resolvable', () => {
    const retired = LIBRARY.filter((l) => !l.pool)
    expect(ids(retired)).toEqual([...RETIRED].sort())
    expect(groupOf('lib-preacher-curl-ez-bar')).toBe('Biceps')
  })

  it('has unique ids and an easier version for every pool exercise', () => {
    expect(new Set(LIBRARY.map((l) => l.id)).size).toBe(LIBRARY.length)
    expect(LIBRARY.filter((l) => l.pool && !l.easier)).toEqual([])
  })

  it('has a MuscleWiki exercise page or an exact YouTube form search for every pool exercise', () => {
    for (const { name, video } of LIBRARY.filter((l) => l.pool)) {
      const query = new URLSearchParams({ search_query: `${name} form` })
      const fallback = `https://www.youtube.com/results?${query}`
      expect(video === fallback || /^https:\/\/musclewiki\.com\/exercise\/[a-z0-9-]+$/.test(video ?? ''), name).toBe(true)
    }
  })

  it('labels and colors by muscle, custom exercises gray', () => {
    expect(groupOf('lib-pike-push-up')).toBe('Shoulders')
    expect(groupOf('lib-dips')).toBe('Triceps')
    expect(groupColor('lib-dips')).toBe(groupColor('lib-db-curl'))
    expect(groupOf('some-uuid')).toBe('Custom')
    expect(groupColor('some-uuid')).toBe('#A9ABAF')
  })
})
