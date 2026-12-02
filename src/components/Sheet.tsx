import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

function showModal(dialog: HTMLDialogElement | null) {
  if (!dialog) return
  dialog.showModal()
  return () => dialog.close()
}

export function Sheet({ open, onClose, children, title, modal }: {
  open: boolean
  onClose: () => void
  children: ReactNode
  title?: string
  modal?: boolean
}) {
  const titleId = useId()
  const reduce = useReducedMotion()
  if (modal) {
    return open && createPortal(
      <dialog
        ref={showModal}
        aria-labelledby={titleId}
        className="fixed inset-x-0 top-auto bottom-0 mx-auto max-h-[88dvh] w-full max-w-[480px] overflow-y-auto overscroll-contain rounded-t-3xl bg-[#121215] text-text backdrop:bg-black/60 motion-safe:animate-[rise_.2s_var(--ease-out-soft)_both]"
        onCancel={(e) => {
          e.preventDefault()
          onClose()
        }}
        onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      >
        <div className="safe-bottom px-[18px] pt-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 id={titleId} className="text-xl">{title}</h2>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="press min-h-11 rounded-xl px-3 text-sm font-extrabold underline underline-offset-3 hover:bg-surface-hover focus-visible:outline-2 motion-reduce:active:transform-none"
            >
              Close
            </button>
          </div>
          {children}
        </div>
      </dialog>,
      document.body,
    )
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
        >
          <motion.div
            className="safe-bottom flex max-h-[88dvh] flex-col rounded-t-3xl bg-[#121215] px-[18px] pt-3"
            initial={reduce ? false : { y: '100%' }}
            animate={{ y: 0 }}
            exit={reduce ? undefined : { y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 380 }}
            onClick={(e) => e.stopPropagation()}
          >
            {title && <h2 className="mb-3 mt-2 text-xl">{title}</h2>}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
