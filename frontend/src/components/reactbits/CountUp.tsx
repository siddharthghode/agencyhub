import { useEffect, useState } from 'react'

interface CountUpProps {
  to: number
  durationMs?: number
  className?: string
}

/**
 * React Bits-inspired CountUp for KPI numerals with reduced-motion fallback.
 */
export function CountUp({ to, durationMs = 450, className = '' }: CountUpProps) {
  const [display, setDisplay] = useState(to)

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)

    if (prefersReduced || to === 0) {
      setDisplay(to)
      return
    }

    let frameId = 0
    const start = performance.now()
    const from = 0

    const tick = (now: number) => {
      const progress = Math.min((now - start) / durationMs, 1)
      const eased = 1 - (1 - progress) ** 3
      setDisplay(Math.round(from + (to - from) * eased))
      if (progress < 1) {
        frameId = requestAnimationFrame(tick)
      }
    }

    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [to, durationMs])

  return <span className={`tabular-nums ${className}`}>{display.toLocaleString()}</span>
}
