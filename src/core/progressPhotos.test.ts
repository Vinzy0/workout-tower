import { describe, expect, it } from 'vitest'
import { monthKey, progressPhotoId, progressPhotosNewestFirst, selectProgressPhoto, showMonthlyPhoto } from './progressPhotos'

describe('monthly progress photos', () => {
  it('uses the local calendar month across a year boundary and reuses the ID within a month', () => {
    const idAt = (date: Date) => progressPhotoId(monthKey(date.getTime()))
    expect(idAt(new Date(2026, 11, 31, 23, 59))).toBe('progress-2026-12')
    expect(idAt(new Date(2027, 0, 1, 0, 0))).toBe('progress-2027-01')
    expect(idAt(new Date(2027, 0, 31, 23, 59))).toBe('progress-2027-01')
  })

  it.each([
    [false, undefined, true],
    [false, false, true],
    [false, true, false],
    [true, undefined, false],
    [true, true, false],
  ])('shows the tile with photo=%s and skipped=%s only when eligible', (hasPhoto, skipped, visible) => {
    expect(showMonthlyPhoto(hasPhoto, skipped)).toBe(visible)
  })

  it('orders valid progress months newest first and leaves workout photos out', () => {
    const ids = ['progress-2026-02', 'workout-id', 'progress-2027-01', 'progress-2026-11', 'progress-2027-13']
    expect(progressPhotosNewestFirst(ids)).toEqual(['progress-2027-01', 'progress-2026-11', 'progress-2026-02'])
    expect(ids[0]).toBe('progress-2026-02')
  })

  it('selects two distinct photos and toggles a selected photo off', () => {
    const jan = 'progress-2026-01'
    const feb = 'progress-2026-02'
    const mar = 'progress-2026-03'
    const one = selectProgressPhoto([], jan)
    expect(one).toEqual([jan])
    const two = selectProgressPhoto(one, feb)
    expect(two).toEqual([jan, feb])
    expect(selectProgressPhoto(two, jan)).toEqual([feb])
    expect(selectProgressPhoto(two, mar)).toEqual([feb, mar])
    expect(one).toEqual([jan])
  })
})
