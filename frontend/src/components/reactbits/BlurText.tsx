import type { ReactNode } from 'react'

interface BlurTextProps {
  children: ReactNode
  className?: string
}

/**
 * React Bits-inspired BlurText entrance for headings with reduced-motion support.
 */
export function BlurText({ children, className = '' }: BlurTextProps) {
  return (
    <span
      className={`inline-block animate-[blurIn_320ms_ease-out] motion-reduce:animate-none ${className}`}
    >
      {children}
    </span>
  )
}
