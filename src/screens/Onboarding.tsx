import { CaretLeft } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { restoreFromText } from '../backup'
import { Avatar } from '../components/Avatar'
import { crop } from '../components/crop'
import { toast } from '../components/toast'
import { share } from '../platform/share'
import { PickerChoice } from '../components/PickerChoice'
import { ValueCard } from '../components/ValueCard'
import { goalOf, MODE_LABEL, MODE_NOTE } from '../core/muscles'
import { MODES, type Mode, type Picker } from '../core/types'
import { fmtNum, weightValues } from '../core/units'
import { createPreset } from '../data'
import { pickPhoto, resize } from '../platform/camera'
import { haptics } from '../platform/haptics'
import { storage } from '../platform/storage'

const STEPS = 6

/** First launch: what the tower is, mode (weekly goal), name, a practice number, first workout. */
export function Onboarding() {
  const nav = useNavigate()
  const settings = useLiveQuery(storage.getSettings)
  const [step, setStep] = useState(0)
  const [mode, setMode] = useState<Mode>('chill')
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState<string>()
  const [demo, setDemo] = useState(10)
  const [picker, setPicker] = useState<Picker>('bottom')

  const next = async () => {
    haptics.tap()
    if (step === 1) await storage.setGoal(goalOf(mode))
    if (step === 2 && settings) await storage.putSettings({ ...settings, profile: { ...settings.profile, name: name.trim(), avatar } })
    if (step === 4) await storage.putSettings({ ...(await storage.getSettings()), picker })
    setStep((s) => s + 1)
  }

  const restore = async () => {
    const text = await share.pickTextFile()
    if (!text) return
    try {
      const r = await restoreFromText(text)
      toast(`Welcome back. Restored ${r.sessions} workouts and ${r.photos} photos.`, 3500)
      nav('/', { replace: true })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not read that file')
    }
  }

  const screens = [
    {
      title: 'Build a tower, one week at a time',
      body: 'Hit your weekly workouts and a new block lands on top. Miss a week and it cracks. Miss two and it falls.',
      content: <MiniTower />,
      cta: "Let's go",
    },
    {
      title: 'Pick your mode',
      body: 'How many workouts a week. Pick something you can keep doing. You can change it anytime.',
      content: (
        <div className="w-full space-y-2">
          {MODES.map((m) => (
            <button
              key={m}
              onClick={() => {
                haptics.tick()
                setMode(m)
              }}
              className={`chunky flex h-16 w-full items-center justify-between gap-3 rounded-2xl px-5 text-left transition-colors ${
                m === mode ? 'bg-healthy text-on-pastel [--lip:#8fbf88]' : 'bg-surface [--lip:#26262b]'
              }`}
            >
              <span className="font-display text-xl font-black">{MODE_LABEL[m]}</span>
              <span className={`text-sm font-bold ${m === mode ? '' : 'text-muted'}`}>{MODE_NOTE[m]}</span>
            </button>
          ))}
        </div>
      ),
      cta: `${MODE_LABEL[mode]} it is`,
    },
    {
      title: 'What should we call you?',
      body: 'Just for you. It shows on your profile.',
      content: (
        <div className="flex w-full flex-col items-center gap-4">
          <button
            onClick={async () => {
              const raw = await pickPhoto('library')
              const cropped = raw && (await crop(await resize(raw, 1600)))
              if (cropped) setAvatar(cropped)
            }}
            className="press"
            aria-label="Pick a profile photo"
          >
            <Avatar profile={{ name, avatar }} size={104} />
          </button>
          <span className="text-xs font-bold text-muted">Tap to add a photo</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="h-14 w-full rounded-2xl bg-surface px-4 text-center font-display text-xl font-black outline-none placeholder:text-faint"
          />
        </div>
      ),
      cta: name.trim() ? 'Continue' : 'Skip',
    },
    {
      title: 'Log with one thumb',
      body: 'Hold the number, drag up or down, let go. Try it.',
      content: (
        <div className="w-40">
          <ValueCard values={weightValues(2.5, 'kg')} value={demo} onChange={setDemo} format={fmtNum} caption="kg each" title="Practice" />
          <p className={`mt-3 text-center font-extrabold transition-opacity ${demo !== 10 ? 'text-healthy opacity-100' : 'opacity-0'}`}>Nice, you got it.</p>
        </div>
      ),
      cta: 'Continue',
    },
    {
      title: 'Where should your exercises go?',
      body: 'Pick the layout for logging. You can switch it later in your profile.',
      content: <PickerChoice value={picker} onChange={setPicker} />,
      cta: picker === 'bottom' ? 'Bottom it is' : 'Side it is',
    },
    {
      title: 'Make your first workout',
      body: 'Pick exercises from the library. Takes under a minute.',
      content: <MiniTower small />,
      cta: 'Pick exercises',
    },
  ]
  const sc = screens[step]

  const finish = async (pick: boolean) => {
    haptics.success()
    if (pick) nav(`/presets/${(await createPreset()).id}?add=1`, { replace: true })
    else nav('/', { replace: true })
  }

  return (
    <div className="safe-top safe-bottom flex h-full flex-col px-[18px]">
      <div className="flex items-center gap-3 py-2">
        <button
          aria-label="Back"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className={`press grid h-10 w-10 place-items-center rounded-xl text-muted ${step === 0 ? 'invisible' : ''}`}
        >
          <CaretLeft size={22} weight="bold" />
        </button>
        <div className="bar flex-1">
          <div className="bg-healthy" style={{ width: `${((step + 1) / STEPS) * 100}%` }} />
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 text-center"
        >
          {sc.content}
          <div>
            <h1 className="text-[28px] leading-tight">{sc.title}</h1>
            <p className="mt-2 font-semibold text-muted">{sc.body}</p>
          </div>
        </motion.div>
      </AnimatePresence>
      <button onClick={() => (step === STEPS - 1 ? finish(true) : next())} className="btn-primary chunky h-14 w-full text-lg">
        {sc.cta}
      </button>
      {step === 0 && (
        <button onClick={restore} className="h-10 text-sm font-bold text-muted">
          Reinstalling? Restore from a backup
        </button>
      )}
      {step === STEPS - 1 && (
        <button onClick={() => finish(false)} className="h-10 text-sm font-bold text-muted">
          Later, take me to my tower
        </button>
      )}
    </div>
  )
}

function MiniTower({ small = false }: { small?: boolean }) {
  const blocks = ['slab-gold', 'slab-stone', 'slab-wood']
  return (
    <div className={`flex flex-col items-center gap-2.5 ${small ? 'scale-75' : ''}`}>
      {blocks.map((b, i) => (
        <motion.div
          key={b}
          initial={{ y: -260, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 18, delay: 0.15 + (2 - i) * 0.25 }}
          className={`slab ${b} grid h-12 place-items-center font-display text-xl font-black`}
          style={{ width: 150 + i * 30 }}
        >
          {3 - i}
        </motion.div>
      ))}
    </div>
  )
}
