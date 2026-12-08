import { CaretRight, Check } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { backupNow, restoreFromText, type BackupState } from '../backup'
import { ask } from '../components/ask'
import { toast } from '../components/toast'
import { Segmented } from '../components/ui'
import { rotationFor, SEASON_WEEKS } from '../core/drops'
import { GEAR_LABEL, goalOf, MODE_LABEL, MODE_NOTE, modeOf, MUSCLE_LABEL } from '../core/muscles'
import { notificationTime } from '../core/notifications'
import { goalAt, nextMonday } from '../core/tower'
import { GEAR, MODES, MUSCLES, type Settings } from '../core/types'
import { auth } from '../platform/auth'
import { notifications } from '../platform/notifications'
import { share } from '../platform/share'
import { sound } from '../platform/sound'
import { storage } from '../platform/storage'
import { widget } from '../platform/widget'
import { DriveSection } from './DriveSection'
import { ProgressPhotos } from './ProgressPhotos'
import { useCurrentSeason } from './useCurrentSeason'

/** All settings, shown inline on the Profile page (one tap from the Tower). */
export function SettingsSections() {
  const goals = useLiveQuery(storage.listGoals)
  const settings = useLiveQuery(storage.getSettings)
  if (!goals || !settings) return null
  const now = Date.now()
  const cur = goalAt(goals, now)
  const next = goalAt(goals, nextMonday(now))

  return (
    <div className="space-y-6">
      <ProgressPhotos />
      {/* Backup first: it is what keeps workouts safe across reinstalls. */}
      <BackupSection />
      {auth.available && <DriveSection />}
      <Section title="Mode" hint={`${MODE_NOTE[modeOf(next)]}.${next !== cur ? ' Starts Monday.' : ''}`}>
        <Segmented options={MODES} value={modeOf(next)} format={(m) => MODE_LABEL[m]} onChange={(m) => goalOf(m) !== next && storage.setGoal(goalOf(m))} />
      </Section>

      {notifications.available && <NotificationSettings settings={settings} />}
      {widget.available && <WidgetSettings />}

      <Section title="Gear" hint="Drops only pick moves you have the gear for.">
        <div className="space-y-1">
          {GEAR.map((g) => {
            const owned = settings.gear ?? GEAR
            const on = owned.includes(g)
            return (
              <button
                key={g}
                role="checkbox"
                aria-checked={on}
                onClick={() => storage.putSettings({ ...settings, gear: GEAR.filter((x) => (x === g ? !on : owned.includes(x))) })}
                className="row press flex h-12 w-full items-center gap-3 px-4 text-left font-extrabold"
              >
                <span className="flex-1">{GEAR_LABEL[g]}</span>
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full transition-all duration-200 ${on ? 'bg-healthy text-on-pastel' : 'bg-surface-hover'}`}
                >
                  {on && <Check size={16} weight="bold" />}
                </span>
              </button>
            )
          })}
        </div>
      </Section>

      <Section title="Unit">
        <Segmented options={['kg', 'lb'] as const} value={settings.unit} onChange={(unit) => storage.putSettings({ ...settings, unit })} />
      </Section>

      <Section title="Exercise list in a workout" hint="Bottom keeps the exercises in your thumb zone. Side puts them in a column.">
        <Segmented
          options={['Bottom', 'Side'] as const}
          value={settings.picker === 'side' ? 'Side' : 'Bottom'}
          onChange={(v) => storage.putSettings({ ...settings, picker: v === 'Side' ? 'side' : 'bottom' })}
        />
      </Section>

      <Section title="Sounds">
        <Segmented
          options={['On', 'Off'] as const}
          value={settings.sound === false ? 'Off' : 'On'}
          onChange={(v) => {
            storage.putSettings({ ...settings, sound: v === 'On' })
            if (v === 'On') setTimeout(sound.done, 50)
          }}
        />
      </Section>

      <SeasonSection settings={settings} />

      <Section title="Delete all data" hint="Removes every workout, photo, your tower and profile from this app. Backup files in Documents/Tower are not touched.">
        <button onClick={deleteEverything} className="row press h-12 w-full font-extrabold text-error">
          Delete all data…
        </button>
      </Section>
    </div>
  )
}

function SeasonSection({ settings }: { settings: Settings }) {
  const season = useCurrentSeason(useLiveQuery(storage.listDrops))
  const { dropSeed, gear } = settings
  if (!season || !dropSeed) return null
  const { index, week } = season
  const rotation = MUSCLES.map((muscle) => ({ muscle, exercises: rotationFor(muscle, dropSeed, index, gear) }))
  return (
    <Section title={`Season ${index + 1}: week ${week} of ${SEASON_WEEKS}`} hint="Exercises in this season’s drops">
      <div className="space-y-2">
        {index > 0 && (
          <Link to={`/season-recap/${index - 1}`} state={{ fromApp: true }} className="row press flex min-h-12 items-center justify-between gap-2 px-4 font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:active:transform-none">
            Season {index} recap <CaretRight size={18} aria-hidden="true" />
          </Link>
        )}
        <dl className="space-y-1">
          {rotation.filter(({ exercises }) => exercises.length).map(({ muscle, exercises }) => (
            <div key={muscle} className="rounded-xl bg-surface px-4 py-2.5">
              <dt className="text-xs font-bold text-muted">{MUSCLE_LABEL[muscle]}</dt>
              <dd className="text-sm font-extrabold">{exercises.map((exercise) => exercise.name).join(' · ')}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  )
}

function NotificationSettings({ settings }: { settings: Settings }) {
  const [granted, setGranted] = useState<boolean>()
  const [requesting, setRequesting] = useState(false)
  const [showSettingsHint, setShowSettingsHint] = useState(false)

  useEffect(() => {
    let active = true
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return
      const allowed = await notifications.isGranted()
      if (active) setGranted(allowed)
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const enable = async () => {
    setRequesting(true)
    const allowed = await notifications.requestPermission()
    setGranted(allowed)
    setShowSettingsHint(!allowed)
    setRequesting(false)
    if (allowed) toast('Notifications are on')
  }

  return (
    <Section title="Notifications">
      <label className="row flex min-h-14 items-center justify-between gap-2 px-4 font-extrabold">
        Notification time
        <input
          type="time"
          name="notifyAt"
          autoComplete="off"
          value={notificationTime(settings.notifyAt)}
          onChange={(e) => {
            const notifyAt = e.currentTarget.value
            if (notifyAt) void storage.putSettings({ ...settings, notifyAt })
          }}
          className="tabular min-h-11 rounded-xl bg-surface-hover px-2 focus-visible:outline-2 focus-visible:outline-text"
        />
      </label>
      <div className="mt-2">
        <Segmented
          options={['Lots', 'Drops only'] as const}
          value={settings.reminders === 'drops' ? 'Drops only' : 'Lots'}
          onChange={(v) => storage.putSettings({ ...settings, reminders: v === 'Lots' ? 'lots' : 'drops' })}
        />
        <p className="mt-1.5 text-xs font-semibold text-muted">
          {settings.reminders === 'drops'
            ? 'One reminder when a drop lands.'
            : 'Drop follow-ups through the day, weekly pace, and a nudge after 2 days off.'}
        </p>
      </div>
      {granted === false && (
        <div className="row mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1.5">
          <p className="text-sm font-bold text-muted">Notifications are off</p>
          <button
            type="button"
            onClick={enable}
            disabled={requesting}
            className="btn-soft my-1.5 text-sm"
          >
            {requesting ? 'Requesting…' : 'Enable notifications'}
          </button>
          {showSettingsHint && <p role="status" className="w-full pb-2 text-xs text-muted">You can also enable them in Android settings.</p>}
        </div>
      )}
    </Section>
  )
}

function WidgetSettings() {
  const [adding, setAdding] = useState(false)
  const [showHint, setShowHint] = useState(false)

  const add = async () => {
    setAdding(true)
    setShowHint(false)
    const requested = await widget.requestWidget()
    setShowHint(!requested)
    setAdding(false)
  }

  return (
    <div>
      <button
        type="button"
        disabled={adding}
        onClick={add}
        className="row press min-h-12 w-full px-4 text-left font-extrabold focus-visible:outline-2 focus-visible:outline-text disabled:opacity-50"
      >
        {adding ? 'Adding…' : 'Add widget'}
      </button>
      {showHint && <p role="status" className="mt-2 text-xs font-semibold text-muted">You can also add the Tower widget from your home screen.</p>}
    </div>
  )
}

/** Asks twice, then wipes the local database and restarts the app. */
async function deleteEverything() {
  if (!(await ask('Delete ALL your data?\nEvery workout, photo, your tower and profile on this phone.', 'Continue'))) return
  if (!(await ask('Are you really sure?\nThis cannot be undone. Make a backup first if you might want it back.', 'Delete everything'))) return
  await storage.wipeAll()
  window.location.replace(window.location.pathname) // restart at the start (onboarding)
}

function BackupSection() {
  const state = useLiveQuery(() => storage.getKv<BackupState>('backup'))
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true)
    try {
      const msg = await fn()
      if (msg) toast(msg)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }
  const restore = () =>
    run(async () => {
      const text = await share.pickTextFile()
      if (!text) return
      const r = await restoreFromText(text)
      return `Restored ${r.sessions} workouts and ${r.photos} photos`
    })

  return (
    <Section
      title="Backup"
      hint={
        share.writesToDocuments
          ? 'Saved automatically after every workout to Documents/Tower on your phone, so it survives uninstalling the app. Includes photos.'
          : 'Download a file with your workouts, settings and photos. Restore merges, it never deletes.'
      }
    >
      {share.writesToDocuments && (
        <div className="row mb-2 flex items-center gap-2 px-4 py-3 text-sm font-semibold">
          <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${state?.error ? 'bg-error' : state?.at ? 'bg-healthy-chip' : 'bg-faint'}`} />
          <span className="min-w-0 flex-1 truncate">
            {state?.error
              ? `Last backup failed: ${state.error}`
              : state?.at
                ? `Last backup ${new Date(state.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${state.path}`
                : 'No backup yet'}
          </span>
        </div>
      )}
      <div className="flex gap-2">
        <button disabled={busy} onClick={() => run(async () => `Saved to ${await backupNow()}`)} className="row press h-12 flex-1 font-extrabold disabled:opacity-50">
          {share.writesToDocuments ? 'Back up now' : 'Export'}
        </button>
        <button disabled={busy} onClick={restore} className="row press h-12 flex-1 font-extrabold disabled:opacity-50">
          Restore from file
        </button>
      </div>
    </Section>
  )
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 text-base">{title}</h2>
      {hint && <p className="mb-2 text-xs font-semibold text-muted">{hint}</p>}
      {children}
    </section>
  )
}
