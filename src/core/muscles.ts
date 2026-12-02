import type { Gear, Muscle } from './types'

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
