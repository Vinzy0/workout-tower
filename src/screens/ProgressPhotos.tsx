import { Camera, Check, Trash } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { autoBackup } from '../backup'
import { Sheet } from '../components/Sheet'
import { toast } from '../components/toast'
import { monthKey, progressPhotoId, progressPhotosNewestFirst, selectProgressPhoto, showMonthlyPhoto } from '../core/progressPhotos'
import { pickPhoto, resize } from '../platform/camera'
import { haptics } from '../platform/haptics'
import { sound } from '../platform/sound'
import { storage } from '../platform/storage'

const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' })
const monthLabel = (id: string) => monthFormat.format(new Date(`${id.slice(-7)}-01T00:00:00Z`))
const linkButton = 'btn-soft min-h-11 text-sm focus-visible:outline-2 motion-reduce:active:transform-none'

function useProgressCamera() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const capture = async (id: string) => {
    setBusy(true)
    setError('')
    try {
      const raw = await pickPhoto('camera')
      if (!raw) return
      const [full, thumb] = await Promise.all([resize(raw, 1280), resize(raw, 240, true)])
      await storage.putPhoto(id, full, thumb)
      autoBackup()
      sound.shutter()
      haptics.success()
      return true
    } catch {
      setError('Could not save the photo. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, capture, error, setError }
}

/** True while this month's progress photo is neither taken nor skipped. */
export function useMonthlyPhotoDue(month: string) {
  const id = progressPhotoId(month)
  return useLiveQuery(async () => {
    const [hasPhoto, skipped] = await Promise.all([storage.hasPhoto(id), storage.getKv<boolean>(`progressPhotoSkipped:${month}`)])
    return showMonthlyPhoto(hasPhoto, skipped)
  }, [id, month])
}

/** Profile: this month's photo prompt, shown only while it is due. */
function MonthlyPhotoPrompt({ month }: { month: string }) {
  const id = progressPhotoId(month)
  const due = useMonthlyPhotoDue(month)
  const [skipping, setSkipping] = useState(false)
  const { busy, capture, error } = useProgressCamera()

  const skip = async () => {
    setSkipping(true)
    try {
      await storage.setKv(`progressPhotoSkipped:${month}`, true)
    } catch {
      setSkipping(false)
      toast('Could not skip this month. Try again.')
    }
  }

  if (!due) return null
  return (
    <div className="row mb-3 p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-attention text-on-pastel">
          <Camera size={22} weight="duotone" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-extrabold">{monthLabel(id)} photo</p>
          <p className="text-xs font-semibold text-muted">One a month, so you can see the change</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="btn-primary chunky h-11 flex-1 text-sm disabled:opacity-60"
          disabled={busy || skipping}
          onClick={async () => { if (await capture(id)) toast('Progress photo saved') }}
        >
          {busy ? 'Taking photo…' : 'Take photo'}
        </button>
        <button type="button" className={`${linkButton} h-11`} disabled={busy || skipping} onClick={skip}>
          Skip this month
        </button>
      </div>
      {error && <p role="status" className="mt-2 text-sm font-bold text-error">{error}</p>}
    </div>
  )
}

export function ProgressPhotos() {
  const thumbs = useLiveQuery(storage.listProgressThumbs)
  const [selected, setSelected] = useState<string[]>([])
  const [viewedAt, setViewedAt] = useState<number | null>(null)
  const { busy, capture, error, setError } = useProgressCamera()
  const heading = useRef<HTMLHeadingElement>(null)
  const deleting = useRef(false)
  const ids = thumbs ? progressPhotosNewestFirst(thumbs.keys()) : []
  const selection = selected.filter((id) => thumbs?.has(id))
  const currentId = viewedAt === null ? undefined : progressPhotoId(monthKey(viewedAt))

  const close = () => {
    setViewedAt(null)
    setSelected([])
    setError('')
  }

  const remove = async (id: string) => {
    if (deleting.current) return
    deleting.current = true
    setError('')
    try {
      const photo = await storage.deletePhoto(id)
      if (!photo) return
      close()
      toast('Progress photo deleted', 6000, {
        label: 'Undo',
        onClick: async () => {
          heading.current?.focus({ preventScroll: true })
          try {
            await storage.putPhoto(id, photo.full, photo.thumb, { replace: false })
          } catch {
            toast('Could not restore the photo.')
          }
        },
      })
    } catch {
      const message = 'Could not delete the photo. Try again.'
      if (viewedAt === null) toast(message)
      else setError(message)
    } finally {
      deleting.current = false
    }
  }

  return (
    <section>
      <h2 ref={heading} tabIndex={-1} className="mb-1 text-base">Progress photos</h2>
      <MonthlyPhotoPrompt key={monthKey(Date.now())} month={monthKey(Date.now())} />
      {thumbs && (
        <p className="mb-2 text-xs font-semibold text-muted">
          {ids.length > 0 ? 'Select two to compare. Press and hold a photo to delete.' : 'Your monthly photos will appear here.'}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {ids.map((id) => (
          <ProgressThumb
            key={id}
            thumb={thumbs?.get(id)}
            label={monthLabel(id)}
            selected={selection.includes(id)}
            onPick={() => {
              const next = selectProgressPhoto(selection, id)
              setSelected(next)
              if (next.length === 2) setViewedAt(Date.now())
            }}
            onDelete={() => remove(id)}
          />
        ))}
      </div>
      {selection.length === 1 && (
        <button type="button" onClick={() => setViewedAt(Date.now())} className={`${linkButton} mt-1`}>
          View {monthLabel(selection[0])} photo
        </button>
      )}
      <Sheet modal open={viewedAt !== null && selection.length > 0} onClose={close} title={selection.length === 2 ? 'Compare photos' : 'Progress photo'}>
        <div className={`grid gap-2 ${selection.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {selection.toSorted().map((id) => (
            <ProgressPhoto
              key={id}
              id={id}
              busy={busy}
              onDelete={() => remove(id)}
              onRetake={id === currentId ? () => capture(id) : undefined}
            />
          ))}
        </div>
        {error && <p role="status" className="mt-1 text-sm font-bold text-error">{error}</p>}
      </Sheet>
    </section>
  )
}

function ProgressThumb({ thumb, label, selected, onPick, onDelete }: {
  thumb?: string
  label: string
  selected: boolean
  onPick: () => void
  onDelete: () => void
}) {
  const press = useRef<{ timer: number; x: number; y: number }>(null)
  const held = useRef(false)
  const stop = () => {
    window.clearTimeout(press.current?.timer)
    press.current = null
  }
  useEffect(() => () => window.clearTimeout(press.current?.timer), [])

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={(e) => { if (e.detail === 0 || !held.current) onPick() }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        held.current = false
        press.current = {
          x: e.clientX,
          y: e.clientY,
          timer: window.setTimeout(() => {
            held.current = true
            onDelete()
          }, 500),
        }
      }}
      onPointerMove={(e) => {
        const start = press.current
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) stop()
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      className="row press no-select relative min-w-0 touch-pan-y rounded-[14px] p-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:active:transform-none"
    >
      <img src={thumb} alt="" width={240} height={240} loading="lazy" draggable={false} className="pointer-events-none aspect-square w-full rounded-[10px] object-cover" />
      {selected && (
        <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-text text-bg">
          <Check size={15} weight="bold" aria-hidden="true" />
        </span>
      )}
      <span className="block px-1 py-1.5 text-xs font-extrabold">{label}</span>
    </button>
  )
}

function ProgressPhoto({ id, busy, onDelete, onRetake }: {
  id: string
  busy: boolean
  onDelete: () => void
  onRetake?: () => void
}) {
  const photo = useLiveQuery(() => storage.getPhoto(id), [id])
  const month = monthLabel(id)
  return (
    <div className="min-w-0">
      <figure className="text-center">
        <div className="relative aspect-square max-h-[55dvh] overflow-hidden rounded-[14px] bg-surface">
          {photo && <img src={photo} alt={`Progress photo for ${month}`} width={1280} height={1280} className="absolute inset-0 h-full w-full object-contain" />}
        </div>
        <figcaption className="mt-2 text-sm font-extrabold">{month}</figcaption>
      </figure>
      <div className="flex flex-wrap justify-center gap-x-2 text-sm">
        {onRetake && (
          <button type="button" className={linkButton} disabled={busy} onClick={onRetake}>
            {busy ? 'Taking photo…' : 'Retake'}
          </button>
        )}
        <button
          type="button"
          className={`${linkButton} btn-danger gap-1`}
          disabled={busy}
          aria-label={`Delete ${month} photo`}
          onClick={onDelete}
        >
          <Trash size={18} aria-hidden="true" />
          Delete
        </button>
      </div>
    </div>
  )
}
