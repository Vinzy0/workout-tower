import { isoDate } from './drops'

export const PROGRESS_PHOTO_PREFIX = 'progress-'

export const monthKey = (now: number) => isoDate(now).slice(0, 7)

export const progressPhotoId = (month: string) => `${PROGRESS_PHOTO_PREFIX}${month}`

export const showMonthlyPhoto = (hasPhoto: boolean, skipped?: boolean) => !hasPhoto && !skipped

export function progressPhotosNewestFirst(ids: Iterable<string>): string[] {
  return Array.from(ids)
    .filter((id) => /^progress-\d{4}-(0[1-9]|1[0-2])$/.test(id))
    .sort((a, b) => b.localeCompare(a))
}

export function selectProgressPhoto(selected: readonly string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((item) => item !== id) : [...selected.slice(-1), id]
}
