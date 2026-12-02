import { MUSCLE_COLOR, MUSCLE_LABEL } from '../core/muscles'
import type { Muscle } from '../core/types'
import { Sheet } from './Sheet'

/** Pick a muscle for a focus drop. Only muscles eligible in the current bag are listed (PRD section 3). */
export function FocusSheet({ open, muscles, onClose, onPick }: { open: boolean; muscles: Muscle[]; onClose: () => void; onPick: (m: Muscle) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Focus">
      <div className="stagger min-h-0 space-y-1.5 overflow-y-auto">
        {muscles.map((m) => (
          <button key={m} onClick={() => onPick(m)} className="row press flex w-full items-center gap-3 px-4 py-3.5 text-left">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: MUSCLE_COLOR[m] }} />
            <span className="text-base font-extrabold">{MUSCLE_LABEL[m]}</span>
          </button>
        ))}
      </div>
      <p className="py-3 text-center text-xs font-semibold text-muted">Only muscles left in this bag.</p>
    </Sheet>
  )
}
