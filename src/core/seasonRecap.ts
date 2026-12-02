import { SEASON_WEEKS } from './drops'
import { performed } from './stats'
import { addWeeks } from './tower'
import { MUSCLES, type Drop, type Muscle, type Session } from './types'

/** Finished drop workouts in this season, including work logged in partial drops. */
export function recapFor(epoch: number, season: number, drops: readonly Drop[], sessions: readonly Session[]) {
  const start = addWeeks(epoch, season * SEASON_WEEKS)
  const end = addWeeks(start, SEASON_WEEKS)
  const finished = sessions.filter((s) => s.finished && !s.deleted && s.dropId)
  const byId = new Map(finished.map((s) => [s.id, s]))
  const byDrop = new Map(finished.map((s) => [s.dropId, s]))
  const setsByMuscle = new Map<Muscle, number>(MUSCLES.map((m) => [m, 0]))
  let cleared = 0
  let sets = 0
  let prs = 0
  for (const drop of drops) {
    if (drop.deleted) continue
    const session = drop.sessionId ? byId.get(drop.sessionId) : byDrop.get(drop.id)
    const date = drop.clearedAt ?? (drop.partial ? session?.date : undefined)
    if (date == null || date < start || date >= end) continue
    if (drop.clearedAt != null && !drop.partial) cleared++
    prs += drop.prs?.length ?? 0
    if (!session) continue
    for (const entry of performed(session)) {
      sets += entry.sets.length
      const muscle = drop.muscles[drop.exerciseIds.indexOf(entry.exerciseId)]
      if (setsByMuscle.has(muscle)) setsByMuscle.set(muscle, setsByMuscle.get(muscle)! + entry.sets.length)
    }
  }
  const counts = [...setsByMuscle.values()]
  const most = Math.max(...counts)
  const least = Math.min(...counts)
  return {
    cleared,
    sets,
    prs,
    mostTrained: most ? MUSCLES.filter((m) => setsByMuscle.get(m) === most) : [],
    leastTrained: most ? MUSCLES.filter((m) => setsByMuscle.get(m) === least) : [],
    musclesTrained: counts.filter((count) => count > 0).length,
  }
}
