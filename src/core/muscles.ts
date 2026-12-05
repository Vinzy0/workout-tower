import { MODES, type Combo, type Gear, type Mode, type Muscle, type Role } from './types'

export const MUSCLE_ROLE: Readonly<Record<Muscle, Role>> = {
  biceps: 'fighter', triceps: 'fighter', chest: 'mage', shoulders: 'mage',
  core: 'tank', back: 'tank', quads: 'healer', hams: 'healer',
}

// First match wins (PRD 2.7).
export const COMBOS: readonly { id: Combo; muscles: readonly Muscle[] }[] = [
  { id: 'upper-jackpot', muscles: ['chest', 'back', 'shoulders'] },
  { id: 'leg-day', muscles: ['quads', 'hams', 'core'] },
  { id: 'the-pump', muscles: ['biceps', 'triceps', 'shoulders'] },
]

export const COMBO_LABEL: Record<Combo, string> = {
  'upper-jackpot': 'Upper Jackpot',
  'leg-day': 'Leg Day',
  'the-pump': 'The Pump',
}

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  quads: 'Quads',
  hams: 'Hams',
  core: 'Core',
}

// Exercise tile pastels (PRD section 3), same colors the old muscle groups used.
export const MUSCLE_COLOR: Record<Muscle, string> = {
  chest: '#BFD3F0',
  shoulders: '#BFD3F0',
  back: '#C3DDBF',
  biceps: '#CFC3F0',
  triceps: '#CFC3F0',
  quads: '#F2CDB2',
  hams: '#F2CDB2',
  core: '#EEDC9A',
}

export const GEAR_LABEL: Record<Gear, string> = {
  dumbbells: 'Dumbbells',
  bench: 'Bench',
  pulldown: 'Lat pulldown',
  pullupBar: 'Pull-up bar',
  dipStation: 'Dip station',
  abWheel: 'Ab wheel',
}

/** Mode for a weekly goal: 2 or less chill, 3 steady, 4 grind, 5 or more hardcore. */
export const modeOf = (goal: number): Mode => MODES[Math.min(3, Math.max(0, goal - 2))]
export const goalOf = (mode: Mode) => MODES.indexOf(mode) + 2

export const MODE_LABEL: Record<Mode, string> = { chill: 'Chill', steady: 'Steady', grind: 'Grind', hardcore: 'Hardcore' }
export const MODE_NOTE: Record<Mode, string> = {
  chill: '2 a week · Maintenance',
  steady: '3 a week · 1 bag a week',
  grind: '4 a week',
  hardcore: '5 a week',
}
