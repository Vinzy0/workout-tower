import type { NavigateFunction } from 'react-router'
import { ask } from '../components/ask'
import { toast } from '../components/toast'
import { deriveBag, focusOptions, isOpen } from '../core/drops'
import type { Muscle } from '../core/types'
import { discardUnfinished, openDrop } from '../data'
import { haptics } from '../platform/haptics'
import { storage } from '../platform/storage'

const DISCARD = 'Discard your unfinished workout and start this one?'

/** Opens a Focus drop for `muscle` if still eligible, respecting the one-open-drop rule. */
export async function launchFocusDrop(muscle: Muscle, nav: NavigateFunction): Promise<boolean> {
  const [drops, draft, settings] = await Promise.all([
    storage.listDrops(),
    storage.getDraft(),
    storage.getSettings(),
  ])
  const eligible = settings.dropSeed ? focusOptions(deriveBag(drops, settings.dropSeed), settings.gear) : []
  if (!eligible.includes(muscle)) {
    toast('Coming up in your next drops.')
    return false
  }
  const hasOpen = Boolean(draft || drops.some(isOpen))
  if (hasOpen && !(await ask(DISCARD, 'Discard'))) return false
  haptics.tap()
  await discardUnfinished()
  try {
    const drop = await openDrop('focus', muscle)
    nav(`/drop/${drop.id}`, { state: { fresh: true } })
    return true
  } catch {
    toast('Coming up in your next drops.')
    return false
  }
}
