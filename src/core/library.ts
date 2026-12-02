import { MUSCLE_COLOR, MUSCLE_LABEL } from './muscles'
import { GEAR, type Equipment, type Exercise, type Gear, type Muscle } from './types'

// Built-in exercise library. Weights in kg: per dumbbell, total for cable/barbell, added load for bodyweight.
// Library ids are stable ("lib-<slug>") so the same exercise shares history across presets. Never delete one.
// Pool = the drop pool (PRD 2.1). Items without one stay here with pool: false so old sessions still resolve.
type Pool = [compound: boolean, needs: Gear[], repMin: number, repMax: number, easier: string, video: string]
type Item = [name: string, emoji: string, muscle: Muscle, defaultWeight: number, defaultReps: number, equipment: Equipment, pool?: Pool]

const C = true // compound
const I = false // isolation

const ITEMS: Item[] = [
  // Chest
  ['DB bench press', '🛋️', 'chest', 12.5, 10, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'Lighter dumbbells, pause at the bottom',
    'https://musclewiki.com/exercise/dumbbell-bench-press']],
  ['Incline DB press', '📐', 'chest', 10, 10, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'Lower incline (15 to 30 degrees)',
    'https://musclewiki.com/exercise/dumbbell-incline-bench-press']],
  ['DB floor press', '🛏️', 'chest', 12.5, 10, 'dumbbell', [C, ['dumbbells'], 8, 12, 'Lighter dumbbells',
    'https://musclewiki.com/exercise/dumbbell-floor-press']],
  ['Push-up', '🫸', 'chest', 0, 12, 'bodyweight', [C, [], 8, 15, 'Hands on the bench (incline push-up)',
    'https://musclewiki.com/exercise/push-up']],
  ['Chest dip', '⤵️', 'chest', 0, 8, 'bodyweight', [C, ['dipStation'], 6, 12, 'Feet on the floor, partial range',
    'https://musclewiki.com/exercise/box-dips']],
  ['DB fly', '🦋', 'chest', 7.5, 12, 'dumbbell', [I, ['dumbbells', 'bench'], 10, 15, 'Bend the elbows more',
    'https://musclewiki.com/exercise/dumbbell-chest-fly']],
  // Back
  ['Pull-up', '🧗', 'back', 0, 6, 'bodyweight', [C, ['pullupBar'], 5, 10, 'Slow 5 s lowering only (negatives)',
    'https://musclewiki.com/exercise/pull-ups']],
  ['Chin-up', '🪝', 'back', 0, 6, 'bodyweight', [C, ['pullupBar'], 5, 10, 'Negatives',
    'https://musclewiki.com/exercise/chin-ups']],
  ['Lat pulldown', '⏬', 'back', 30, 10, 'cable', [C, ['pulldown'], 8, 12, 'Lighter stack',
    'https://musclewiki.com/exercise/machine-pulldown']],
  ['One-arm DB row', '🚣', 'back', 15, 10, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'Lighter dumbbell',
    'https://musclewiki.com/exercise/dumbbell-single-arm-row']],
  ['Chest-supported DB row', '🛶', 'back', 12.5, 10, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'Lighter dumbbells',
    'https://musclewiki.com/exercise/dumbbell-laying-incline-row']],
  ['DB pullover', '🌈', 'back', 10, 12, 'dumbbell', [I, ['dumbbells', 'bench'], 10, 15, 'Lighter dumbbell, shorter range',
    'https://musclewiki.com/exercise/dumbbell-pullover']],
  ['Straight-arm pulldown', '📏', 'back', 20, 12, 'cable', [I, ['pulldown'], 10, 15, 'Lighter stack',
    'https://musclewiki.com/exercise/cable-bent-over-bar-pullover']],
  ['Renegade row', '🛶', 'back', 7.5, 8, 'dumbbell'],
  ['Inverted row', '🔄', 'back', 0, 10, 'bodyweight'],
  ['Superman', '🦸', 'back', 0, 12, 'bodyweight'],
  ['Seated cable row', '🚤', 'back', 30, 10, 'cable'],
  // Shoulders
  ['DB shoulder press', '🏋️', 'shoulders', 10, 10, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'Seated with back support',
    'https://musclewiki.com/exercise/dumbbell-seated-overhead-press']],
  ['Arnold press', '🌀', 'shoulders', 7.5, 10, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'Plain seated press',
    'https://musclewiki.com/exercise/dumbbell-seated-arnold-press']],
  ['Pike push-up', '🔺', 'shoulders', 0, 8, 'bodyweight', [C, [], 6, 12, 'Hands on the bench, feet on the floor',
    'https://musclewiki.com/exercise/bodyweight-pike-press']],
  ['Lateral raise', '🪽', 'shoulders', 5, 12, 'dumbbell', [I, ['dumbbells'], 10, 15, 'Lighter, bent elbows',
    'https://musclewiki.com/exercise/dumbbell-lateral-raise']],
  ['Face pull', '🪢', 'shoulders', 15, 15, 'cable', [I, ['pulldown'], 10, 15, 'Kneeling, lighter stack',
    'https://musclewiki.com/exercise/cable-rope-kneeling-face-pull']],
  ['Chest-supported rear delt fly', '🦅', 'shoulders', 5, 12, 'dumbbell', [I, ['dumbbells', 'bench'], 10, 15, 'Lighter',
    'https://musclewiki.com/exercise/dumbbell-laying-reverse-fly']],
  ['Incline Y-raise', '🙆', 'shoulders', 2.5, 12, 'dumbbell', [I, ['dumbbells', 'bench'], 10, 15, 'No weight',
    'https://www.youtube.com/results?search_query=Incline+Y-raise+form']], // fallback
  ['Shrugs', '🤷', 'shoulders', 15, 12, 'dumbbell', [I, ['dumbbells'], 10, 15, 'Lighter',
    'https://musclewiki.com/exercise/dumbbell-shrug']],
  ['Front raise', '🙌', 'shoulders', 5, 12, 'dumbbell'],
  ['Rear delt fly', '🦅', 'shoulders', 5, 12, 'dumbbell'],
  ['Upright row', '🪜', 'shoulders', 7.5, 12, 'dumbbell'],
  ['Cable lateral raise', '🎐', 'shoulders', 5, 12, 'cable'],
  // Biceps
  ['DB curl', '💪', 'biceps', 10, 10, 'dumbbell', [I, ['dumbbells'], 10, 15, 'Lighter',
    'https://musclewiki.com/exercise/dumbbell-curl']],
  ['Hammer curl', '🔨', 'biceps', 10, 10, 'dumbbell', [I, ['dumbbells'], 10, 15, 'Lighter',
    'https://musclewiki.com/exercise/dumbbell-hammer-curl']],
  ['Incline DB curl', '📐', 'biceps', 7.5, 10, 'dumbbell', [I, ['dumbbells', 'bench'], 10, 15, 'Higher incline',
    'https://musclewiki.com/exercise/dumbbell-incline-curl']],
  ['Concentration curl', '🎯', 'biceps', 7.5, 10, 'dumbbell', [I, ['dumbbells', 'bench'], 10, 15, 'Lighter',
    'https://musclewiki.com/exercise/dumbbell-concentration-curl']],
  ['Cable curl', '🧵', 'biceps', 15, 12, 'cable'],
  ['Preacher curl (EZ bar)', '🙏', 'biceps', 20, 10, 'barbell'],
  // Triceps
  ['Dips', '⬇️', 'triceps', 0, 8, 'bodyweight', [C, ['dipStation'], 6, 12, 'Bench dips',
    'https://musclewiki.com/exercise/parralel-bar-dips']],
  ['Diamond push-up', '💎', 'triceps', 0, 10, 'bodyweight', [C, [], 6, 12, 'On the knees',
    'https://musclewiki.com/exercise/diamond-push-ups']],
  ['Close-grip DB press', '🤜', 'triceps', 12.5, 10, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'Lighter',
    'https://musclewiki.com/exercise/dumbbell-squeeze-press']],
  ['Cable triceps pushdown', '👇', 'triceps', 20, 12, 'cable', [I, ['pulldown'], 10, 15, 'Lighter stack',
    'https://musclewiki.com/exercise/cable-rope-pushdown']],
  ['Cable overhead triceps extension', '🔼', 'triceps', 15, 12, 'cable', [I, ['pulldown'], 10, 15, 'Lighter stack',
    'https://musclewiki.com/exercise/cable-rope-overhead-tricep-extension']],
  ['DB skull crusher', '💀', 'triceps', 7.5, 10, 'dumbbell', [I, ['dumbbells', 'bench'], 10, 15, 'Lighter',
    'https://musclewiki.com/exercise/dumbbell-skullcrusher']],
  ['Triceps kickback', '🐎', 'triceps', 5, 12, 'dumbbell', [I, ['dumbbells', 'bench'], 10, 15, 'Lighter',
    'https://musclewiki.com/exercise/dumbbell-tricep-kickback']],
  ['Overhead triceps extension', '🙆', 'triceps', 10, 12, 'dumbbell'],
  // Quads
  ['Goblet squat', '🏆', 'quads', 15, 10, 'dumbbell', [C, ['dumbbells'], 8, 12, 'Bodyweight squat to the bench',
    'https://musclewiki.com/exercise/dumbbell-goblet-squat']],
  ['Bulgarian split squat', '🦩', 'quads', 7.5, 8, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'Split squat with the back foot on the floor',
    'https://musclewiki.com/exercise/dumbbell-bulgarian-split-squat']],
  ['DB lunge', '🚶', 'quads', 10, 10, 'dumbbell', [C, ['dumbbells'], 8, 12, 'Bodyweight reverse lunge',
    'https://musclewiki.com/exercise/dumbbell-forward-lunge']],
  ['DB step-up', '📦', 'quads', 7.5, 10, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'No weight, lower step',
    'https://musclewiki.com/exercise/dumbbell-step-up']],
  ['Jump squat', '🦘', 'quads', 0, 12, 'bodyweight', [C, [], 10, 15, 'Bodyweight squat, no jump',
    'https://musclewiki.com/exercise/jump-squats']],
  ['Bodyweight squat', '🦵', 'quads', 0, 15, 'bodyweight'],
  // Hams (hamstrings, glutes, calves)
  ['DB Romanian deadlift', '🪵', 'hams', 15, 10, 'dumbbell', [C, ['dumbbells'], 8, 12, 'Lighter, shorter range',
    'https://musclewiki.com/exercise/dumbbell-romanian-deadlift']],
  ['Single-leg RDL', '🦢', 'hams', 10, 10, 'dumbbell', [C, ['dumbbells'], 8, 12, 'Hold the bench for balance',
    'https://musclewiki.com/exercise/dumbbell-single-leg-stiff-leg-deadlift']],
  ['Bench hip thrust', '🌉', 'hams', 15, 10, 'dumbbell', [C, ['dumbbells', 'bench'], 8, 12, 'Glute bridge on the floor',
    'https://musclewiki.com/exercise/dumbbell-hip-thrust']],
  ['Glute bridge', '🍑', 'hams', 0, 15, 'bodyweight', [I, [], 10, 15, 'Smaller range',
    'https://musclewiki.com/exercise/glute-bridge']],
  ['DB calf raise', '🦶', 'hams', 15, 15, 'dumbbell', [I, ['dumbbells'], 10, 15, 'No weight',
    'https://musclewiki.com/exercise/dumbbell-calf-raise']],
  // Core
  ["Captain's chair knee raise", '🪑', 'core', 0, 12, 'bodyweight', [I, ['dipStation'], 10, 15, 'Smaller range',
    'https://www.youtube.com/results?search_query=Captain%27s+chair+knee+raise+form']], // fallback
  ['Hanging leg raise', '🦿', 'core', 0, 10, 'bodyweight', [I, ['pullupBar'], 10, 15, 'Hanging knee raise',
    'https://www.youtube.com/results?search_query=Hanging+leg+raise+form']], // fallback
  ['Ab wheel rollout', '🛞', 'core', 0, 10, 'bodyweight', [I, ['abWheel'], 8, 12, 'From the knees, short range',
    'https://musclewiki.com/exercise/machine-roll-outs']],
  ['Cable crunch', '🙇', 'core', 25, 12, 'cable', [I, ['pulldown'], 10, 15, 'Lighter stack',
    'https://musclewiki.com/exercise/cable-rope-kneeling-crunch']],
  ['Plank (reps = seconds)', '🧱', 'core', 0, 30, 'bodyweight', [I, [], 30, 60, 'On the knees',
    'https://musclewiki.com/exercise/forearm-plank']],
  ['Russian twist', '🌪️', 'core', 5, 20, 'dumbbell', [I, ['dumbbells'], 10, 15, 'No weight',
    'https://musclewiki.com/exercise/dumbbell-russian-twist']],
  ['DB side bend', '🎋', 'core', 10, 12, 'dumbbell', [I, ['dumbbells'], 10, 15, 'Lighter',
    'https://musclewiki.com/exercise/dumbbell-side-bend']],
  ['Dead bug', '🪲', 'core', 0, 10, 'bodyweight', [I, [], 8, 12, 'Arms only, feet stay down',
    'https://musclewiki.com/exercise/dead-bug']],
  ['Crunch', '🔥', 'core', 0, 15, 'bodyweight'],
  ['Mountain climber', '🏔️', 'core', 0, 20, 'bodyweight'],
  ['Bicycle crunch', '🚲', 'core', 0, 20, 'bodyweight'],
]

export type LibraryExercise = Omit<Exercise, 'updatedAt'> & {
  muscle: Muscle
  compound: boolean
  needs: Gear[]
  repMin: number
  repMax: number
  easier: string
  video?: string
  pool: boolean
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export const LIBRARY: LibraryExercise[] = ITEMS.map(([name, emoji, muscle, defaultWeight, defaultReps, equipment, pool]) => {
  // Non-pool items never reach a drop, so their range is just the default reps.
  const [compound, needs, repMin, repMax, easier, video] = pool ?? [false, [], defaultReps, defaultReps, '']
  return {
    id: `lib-${slug(name)}`,
    name,
    emoji,
    muscle,
    stepSize: 2.5,
    bodyweight: equipment === 'bodyweight',
    equipment,
    defaultWeight,
    defaultReps,
    defaultSets: 3,
    compound,
    needs,
    repMin,
    repMax,
    easier,
    video,
    pool: !!pool,
  }
})

/** Drop pool exercises for a muscle whose `needs` are all in `gear`. */
export const poolFor = (muscle: Muscle, gear: Gear[] = GEAR) =>
  LIBRARY.filter((l) => l.pool && l.muscle === muscle && l.needs.every((g) => gear.includes(g)))

// Muscle label and pastel, used on the workout screen's exercise tiles. Custom exercises are gray.
const byId = new Map(LIBRARY.map((l) => [l.id, l]))
export const libraryExercise = (exerciseId: string) => byId.get(exerciseId)
export const groupOf = (exerciseId: string) => {
  const l = byId.get(exerciseId)
  return l ? MUSCLE_LABEL[l.muscle] : 'Custom'
}
export const groupColor = (exerciseId: string) => {
  const l = byId.get(exerciseId)
  return l ? MUSCLE_COLOR[l.muscle] : '#A9ABAF'
}

// One-line "what it hits / how" shown under each exercise in the library.
const DESC: Record<string, string> = {
  'DB shoulder press': 'Front + side delts. Press overhead from ear height.',
  'Arnold press': 'All three delt heads. Rotate palms out as you press.',
  'Lateral raise': 'Side delts. Lift out to shoulder height, slow down.',
  'Front raise': 'Front delts. Raise straight ahead to eye level.',
  'Rear delt fly': 'Rear delts + upper back. Hinge over, open the arms.',
  'Upright row': 'Side delts + traps. Pull up along the body to the chest.',
  Shrugs: 'Traps. Lift shoulders to ears, pause, lower.',
  'Cable lateral raise': 'Side delts with constant tension. One arm at a time.',
  'Face pull': 'Rear delts + rotator cuff. Rope to the face, elbows high.',
  'Chest-supported rear delt fly': 'Rear delts. Chest on an incline bench, open the arms wide.',
  'Incline Y-raise': 'Lower traps + delts. Chest on an incline bench, raise the arms in a Y.',
  'DB bench press': 'Chest, front delts, triceps. Lower to chest level.',
  'Incline DB press': 'Upper chest. Bench at 30 to 45 degrees.',
  'DB floor press': 'Chest + triceps, shoulder friendly. Elbows touch the floor.',
  'DB fly': 'Chest stretch. Wide arc, slight bend in the elbows.',
  'Push-up': 'Chest, triceps, core. Body in one straight line.',
  'Chest dip': 'Lower chest + triceps. Lean forward, elbows out a little.',
  'Diamond push-up': 'Triceps focus. Hands together under the chest.',
  'Pike push-up': 'Shoulders. Hips high, head toward the floor.',
  'One-arm DB row': 'Lats + mid back. Pull the elbow to the hip.',
  'Chest-supported DB row': 'Mid back + lats. Chest on an incline bench, row to the hips.',
  'Straight-arm pulldown': 'Lats. Arms straight, sweep the bar down to the thighs.',
  'Renegade row': 'Back + core. Row from a plank without twisting.',
  'DB pullover': 'Lats + chest. Arc the weight behind your head.',
  'Pull-up': 'Lats + biceps. Overhand grip, chin over the bar.',
  'Chin-up': 'Biceps + lats. Palms facing you.',
  'Inverted row': 'Upper back. Pull your chest to a low bar.',
  Superman: 'Lower back + glutes. Lift arms and legs off the floor.',
  'Lat pulldown': 'Lats. Pull the bar to your upper chest.',
  'Seated cable row': 'Mid back. Squeeze the shoulder blades together.',
  'DB curl': 'Biceps. Elbows pinned, no swinging.',
  'Hammer curl': 'Biceps + forearms. Neutral grip, thumbs up.',
  'Incline DB curl': 'Biceps long head. Lean back on an incline bench, arms hang straight.',
  'Concentration curl': 'Biceps peak. Elbow braced on the inner thigh.',
  'Overhead triceps extension': 'Triceps long head. Lower behind the head.',
  'Triceps kickback': 'Triceps. Hinge over, straighten the arm back.',
  'DB skull crusher': 'Triceps. Lying down, lower to the sides of the head.',
  'Close-grip DB press': 'Triceps + chest. Squeeze the dumbbells together as you press.',
  Dips: 'Triceps + chest. Lower until elbows hit 90 degrees.',
  'Cable triceps pushdown': 'Triceps. Push the bar or rope down, elbows still.',
  'Cable overhead triceps extension': 'Triceps long head. Face away, press overhead.',
  'Cable curl': 'Biceps with constant tension. Elbows by your sides.',
  'Preacher curl (EZ bar)': 'Biceps. Arms on the pad, no cheating.',
  'Goblet squat': 'Quads + glutes. Hold one dumbbell at the chest.',
  'DB lunge': 'Quads + glutes. Step forward, back knee toward the floor.',
  'Bulgarian split squat': 'Quads + glutes. Back foot up on a bench.',
  'DB Romanian deadlift': 'Hamstrings + glutes. Hinge at the hips, flat back.',
  'Single-leg RDL': 'Hamstrings + glutes + balance. Hinge on one leg, flat back.',
  'Bench hip thrust': 'Glutes. Upper back on the bench, drive the hips up.',
  'DB step-up': 'Quads + glutes. Drive up through the front heel.',
  'DB calf raise': 'Calves. Full stretch at the bottom, pause at the top.',
  'Glute bridge': 'Glutes. Squeeze at the top for a second.',
  'Bodyweight squat': 'Quads + glutes. Sit back, chest up.',
  'Jump squat': 'Power + legs. Squat, then explode up.',
  'Plank (reps = seconds)': 'Core. Log the seconds you held as reps.',
  Crunch: 'Abs. Curl the shoulders off the floor.',
  'Russian twist': 'Obliques. Rotate side to side, feet up if you can.',
  'Hanging leg raise': 'Lower abs. Raise legs without swinging.',
  "Captain's chair knee raise": 'Lower abs. Back on the pad, knees up to the chest.',
  'Ab wheel rollout': 'Abs. Roll out slowly, keep the lower back flat.',
  'Cable crunch': 'Abs. Kneel, crunch the rope down toward the knees.',
  'Dead bug': 'Deep core. Lower opposite arm and leg, back stays flat.',
  'Mountain climber': 'Core + cardio. Drive knees to chest fast.',
  'Bicycle crunch': 'Abs + obliques. Elbow to opposite knee.',
  'DB side bend': 'Obliques. Lean side to side, one dumbbell.',
}
const descById = new Map(LIBRARY.map((l) => [l.id, DESC[l.name]]))
export const descOf = (exerciseId: string) => descById.get(exerciseId)
