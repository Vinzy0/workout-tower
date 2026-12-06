import { animate, motion, useInView, useReducedMotion } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'

// Celebration motion (Done, Cardio finish). Vince allows these past DESIGN.md's 300 ms cap; none block input.
// They start when scrolled into view (a drop's battle can push them below the fold).
// Reduced motion: every helper renders its final state instantly.

/** Counts up from 0 over ~650 ms, ease-out (DESIGN.md "numbers changing"). Pass a stable `format`. */
export function CountUp({ value, format = String, delay = 0 }: { value: number; format?: (n: number) => string; delay?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduce = useReducedMotion()
  const seen = useInView(ref, { once: true })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const show = (n: number) => (el.textContent = format(n))
    if (reduce) return void show(value)
    show(0)
    if (!seen) return
    const c = animate(0, value, { duration: 0.65, delay, ease: [0.33, 1, 0.68, 1], onUpdate: (v) => show(Math.round(v)) })
    return () => c.stop()
  }, [value, format, delay, reduce, seen])
  // React never owns the text, so the count can write it directly without a re-render per frame.
  return <span ref={ref} />
}

/** The thick `.bar`, filling from `from`% to `pct`% with a spring (transform only). */
export function FillBar({ pct, from = 0, delay = 0.2 }: { pct: number; from?: number; delay?: number }) {
  const reduce = useReducedMotion()
  const start = from < pct ? from / pct : 0
  return (
    <div className="bar">
      <motion.div
        className="bg-healthy"
        style={{ width: `${pct}%`, originX: 0 }}
        {...(!reduce &&
          pct > 0 && {
            initial: { scaleX: start },
            whileInView: { scaleX: 1 },
            viewport: { once: true },
            transition: { type: 'spring', stiffness: 160, damping: 13, delay },
          })}
      />
    </div>
  )
}

const BURST = ['#EEDC9A', '#C3DDBF', '#ECEBE8']

/** One small pixel burst around the parent (which must be `relative`). Plays once. */
export function Burst({ delay = 0 }: { delay?: number }) {
  const reduce = useReducedMotion()
  if (reduce) return null
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {BURST.concat(BURST, BURST.slice(0, 2)).map((color, i) => {
        const a = (i / 8) * Math.PI * 2
        const d = i % 2 ? 26 : 18
        return (
          <motion.span
            key={i}
            className="absolute top-1/2 left-1/2 -mt-[3px] -ml-[3px] size-1.5 rounded-[1px]"
            style={{ background: color }}
            initial={{ x: 0, y: 0, scale: 0 }}
            animate={{ x: Math.cos(a) * d, y: Math.sin(a) * d, scale: [0, 1.3, 0] }}
            transition={{ duration: 0.6, delay, ease: 'easeOut' }}
          />
        )
      })}
    </span>
  )
}
