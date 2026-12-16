import type { ReactNode } from 'react'

interface FadeContentProps {
  children: ReactNode
  className?: string
}

/**
 * React Bits-inspired FadeContent wrapper for clean section mounting.
 */
export function FadeContent({ children, className = '' }: FadeContentProps) {
  return (
    <div
      className={`animate-[fadeIn_180ms_ease-out] motion-reduce:animate-none ${className}`}
    >
      {children}
    </div>
  )
}
