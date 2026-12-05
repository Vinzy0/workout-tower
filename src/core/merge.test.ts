import { describe, expect, it } from 'vitest'
import { isDump, mergeById, mergeDumps } from './merge'
import type { DataDump, Drop, Settings } from './types'

describe('mergeById', () => {
  it('keeps records from both sides and the newer copy of shared ids', () => {
    const local = [
      { id: 'a', updatedAt: 1, v: 'local-old' },
      { id: 'b', updatedAt: 5, v: 'local-only' },
    ]
    const remote = [
      { id: 'a', updatedAt: 2, v: 'remote-new' },
      { id: 'c', updatedAt: 1, v: 'remote-only' },
    ]
    const out = Object.fromEntries(mergeById(local, remote).map((r) => [r.id, r.v]))
    expect(out).toEqual({ a: 'remote-new', b: 'local-only', c: 'remote-only' })
  })
})

const drop = (id: string, updatedAt: number, extra: Partial<Drop> = {}): Drop => ({
  id, kind: 'summon', day: '2026-12-02', openedAt: 1, muscles: ['chest'], exerciseIds: ['x'], sets: 2, rarity: 'common', updatedAt, ...extra,
})
const settings = (updatedAt: number, dropSeed?: string): Settings => ({ id: 'settings', unit: 'kg', updatedAt, dropSeed })
const dump = (d: Partial<DataDump>): DataDump => ({
  app: 'workout-tower', version: 2, updatedAt: 0, exercises: [], presets: [], sessions: [], goals: [], drops: [], settings: null, ...d,
})

describe('mergeDumps', () => {
  it('imports a version 1 dump (no drops) and keeps local drops', () => {
    const v1 = { ...dump({ version: 1, sessions: [{ id: 's', presetId: 'p', date: 1, finished: true, entries: [], updatedAt: 1 }] }) }
    delete v1.drops
    expect(isDump(v1)).toBe(true)
    const out = mergeDumps(dump({ drops: [drop('d', 1)] }), v1)
    expect(out.version).toBe(2)
    expect(out.drops?.map((d) => d.id)).toEqual(['d'])
    expect(out.sessions.map((s) => s.id)).toEqual(['s'])
    expect(mergeDumps(v1, v1).drops).toEqual([])
  })

  it('merges drops by id, newer wins, deletes survive', () => {
    const local = dump({ drops: [drop('a', 1), drop('b', 5, { clearedAt: 5 })] })
    const remote = dump({ drops: [drop('a', 2, { deleted: true }), drop('c', 1)] })
    const out = Object.fromEntries(mergeDumps(local, remote).drops!.map((d) => [d.id, d]))
    expect(Object.keys(out).sort()).toEqual(['a', 'b', 'c'])
    expect(out.a.deleted).toBe(true)
    expect(out.b.clearedAt).toBe(5)
  })

  it('keeps the dropSeed when newer settings come from a version without one', () => {
    expect(mergeDumps(dump({ settings: settings(1, 'aaaa') }), dump({ settings: settings(2) })).settings?.dropSeed).toBe('aaaa')
    expect(mergeDumps(dump({ settings: settings(2) }), dump({ settings: settings(1, 'bbbb') })).settings?.dropSeed).toBe('bbbb')
    // A fresh device's seed record (updatedAt 0) loses to synced settings.
    expect(mergeDumps(dump({ settings: settings(0, 'new') }), dump({ settings: settings(1, 'old') })).settings?.dropSeed).toBe('old')
  })

  it('rejects a dump whose drops is not a list', () => {
    expect(isDump({ ...dump({}), drops: {} })).toBe(false)
  })
})
