import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useSyncExternalStore } from 'react'

type ToastAction = { label: string; onClick: () => void }

let current: { id: number; text: string; action?: ToastAction } | null = null
const subs = new Set<() => void>()
let n = 0

function dismiss(id: number) {
  if (current?.id !== id) return false
  current = null
  subs.forEach((f) => f())
  return true
}

export function toast(text: string, ms = 2200, action?: ToastAction) {
  const id = ++n
  current = { id, text, action }
  subs.forEach((f) => f())
  setTimeout(() => dismiss(id), ms)
}

export function Toaster() {
  const reduced = useReducedMotion()
  const t = useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => current,
  )
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center safe-top">
      <span role="status" className="sr-only">{t?.text}</span>
      <AnimatePresence>
        {t && (
          <motion.div
            key={t.id}
            className={`mt-2 rounded-full bg-text px-4 font-display text-sm font-extrabold text-bg ${t.action ? 'flex items-center gap-2' : 'py-2'}`}
            initial={reduced ? false : { y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduced ? undefined : { y: -20, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <span aria-hidden="true">{t.text}</span>
            {t.action && (
              <button
                type="button"
                autoFocus
                onClick={() => { if (dismiss(t.id)) t.action?.onClick() }}
                className="pointer-events-auto press min-h-11 rounded-full px-2 underline underline-offset-3 hover:bg-bg/10 focus-visible:outline-2 focus-visible:-outline-offset-2 motion-reduce:active:transform-none"
              >
                {t.action.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
