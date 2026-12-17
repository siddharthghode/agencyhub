import type { ReactNode } from 'react'

interface ShinyTextProps {
  children: ReactNode
  className?: string
}

/**
 * React Bits-inspired ShinyText highlight for live platform badges.
 */
export function ShinyText({ children, className = '' }: ShinyTextProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 bg-gradient-to-r from-indigo-600 via-sky-500 to-indigo-600 bg-[length:200%_auto] bg-clip-text font-semibold text-transparent animate-[shimmer_3s_linear_infinite] motion-reduce:animate-none ${className}`}
    >
      {children}
    </span>
  )
}
