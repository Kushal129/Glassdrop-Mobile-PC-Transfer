import { Button } from '@ui-sdk/react/button'
import { useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from 'react'

import { playConnectSweep } from '@/lib/sweep-fx'
export type GlassMaterial = 'clear' | 'tinted'
export type GlassSurface = 'hybrid' | 'liquid' | 'frosted'
export type SweepFrom = 'top' | 'bottom' | 'left' | 'right' | 'center'
export type SWEEP = Record<string, unknown>

export type GlassActionState = 'idle' | 'pending' | 'success'

/** Options for the post-success sweep transition. */
export type GlassActionSweep = {
  /** Called as the emerald/white wave crests across the viewport. */
  change?: () => unknown
  /** Kept for API compatibility. */
  from?: SweepFrom
  /** Kept for API compatibility. */
  colors?: readonly string[] | null
  /** Kept for API compatibility. */
  tune?: Partial<SWEEP>
}

export type GlassActionButtonProps = {
  /** The idle label; also the button's accessible name. */
  children: ReactNode
  /** Runs on press. Return a promise to stay pending until it settles. */
  onAction: () => unknown
  /** Called when `onAction` throws or rejects; the button returns to idle. */
  onActionError?: (error: unknown) => void
  /** Label while `onAction` runs. Default: the idle label. */
  pendingLabel?: ReactNode
  /** Label after `onAction` succeeds. Default: the idle label. */
  successLabel?: ReactNode
  /** Replaces the idle label after a failure, until the next press. Default: the idle label. */
  errorLabel?: ReactNode
  /** Milliseconds after a success before returning to idle. 0 (default) stays on success. */
  resetAfter?: number
  /** Change it to return to idle and ignore any in-flight result. */
  resetKey?: unknown
  /** The idle icon. Default: an arrow. */
  icon?: ReactNode
  /** Play the GPU-composited emerald + white wave sweep on success. */
  sweep?: boolean | GlassActionSweep
  /** Kept for API compatibility. */
  material?: GlassMaterial
  /** Kept for API compatibility. */
  surface?: GlassSurface
  size?: 'sm' | 'md' | 'lg'
  /** Kept for API compatibility. */
  tint?: number
  className?: string
} & Omit<ComponentProps<typeof Button>, 'children' | 'className' | 'onClick' | 'render' | 'pendingAnnouncement'>

const sizes = {
  sm: { host: 'h-9 px-4 gap-2 text-[13px]', icon: 'size-3.5' },
  md: { host: 'h-10 px-5 gap-2 text-sm', icon: 'size-4' },
  lg: { host: 'h-[52px] px-6 gap-2.5 text-[15px]', icon: 'size-[18px]' },
} as const

const svg = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

const Arrow = ({ className }: { className: string }) => (
  <svg {...svg} strokeWidth="2.2" className={className}>
    <path d="M4 12h14" />
    <path d="m11 5 7 7-7 7" />
  </svg>
)

const Spinner = ({ className }: { className: string }) => (
  <svg {...svg} strokeWidth="2.5" className={`${className} animate-spin`}>
    <path d="M21 12a9 9 0 1 1-6.22-8.56" />
  </svg>
)

const Check = ({ className }: { className: string }) => (
  <svg {...svg} strokeWidth="2.75" className={className}>
    <path d="M4.5 12.75l6 6 9-13.5" />
  </svg>
)

export function GlassActionButton({
  children,
  onAction,
  onActionError,
  pendingLabel,
  successLabel,
  errorLabel,
  resetAfter = 0,
  resetKey,
  icon,
  sweep = false,
  size = 'md',
  className = '',
  type = 'button',
  disabled = false,
  material: _material,
  surface: _surface,
  tint: _tint,
  ...rest
}: GlassActionButtonProps) {
  const s = sizes[size]
  const [state, setState] = useState<GlassActionState>('idle')
  const [failed, setFailed] = useState(false)
  const alive = useRef(true)
  const runId = useRef(0)
  const release = useRef<() => void>(undefined)
  const lastKey = useRef(resetKey)

  const label =
    state === 'pending'
      ? (pendingLabel ?? children)
      : state === 'success'
        ? (successLabel ?? children)
        : failed
          ? (errorLabel ?? children)
          : children

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    if (state !== 'success' || !resetAfter) return
    const id = setTimeout(() => setState('idle'), resetAfter)
    return () => clearTimeout(id)
  }, [state, resetAfter])

  useEffect(() => {
    if (Object.is(lastKey.current, resetKey)) return
    lastKey.current = resetKey
    runId.current++
    release.current?.()
    setState('idle')
    setFailed(false)
  }, [resetKey])

  const press = (event: MouseEvent<HTMLElement>) => {
    if (disabled || state !== 'idle') {
      event.preventDefault()
      return
    }
    return new Promise<void>((done) => {
      release.current = done
      run()
    })
  }

  const run = () => {
    const id = ++runId.current
    const current = () => alive.current && id === runId.current
    setFailed(false)
    setState('pending')

    const work = new Promise<unknown>((done) => done(onAction()))
    const land = () => {
      if (!current()) return
      setState('success')
      release.current?.()
    }
    const fail = (error: unknown) => {
      if (current()) {
        setState('idle')
        setFailed(true)
        release.current?.()
      }
      onActionError?.(error)
    }

    const opts = sweep === true ? {} : sweep || null
    if (!opts) {
      void work.then(land, fail)
      return
    }

    void work.then(() => {
      if (!current()) return
      land()
      playConnectSweep(() => opts.change?.())
    }, fail)
  }

  const visualState = disabled
    ? 'border border-white/[0.08] bg-[#141418] text-white/35 cursor-not-allowed active:scale-100'
    : state === 'success'
      ? 'border border-[#22c55e] bg-[#22c55e] text-[#000000] shadow-[0_8px_28px_rgba(34,197,94,0.32)] active:scale-[0.97]'
      : failed
        ? 'border border-rose-400/35 bg-rose-500/18 text-rose-200 active:scale-[0.97]'
        : 'border border-white bg-[#FFFFFF] text-[#000000] shadow-[0_8px_24px_rgba(255,255,255,0.12)] active:scale-[0.97]'

  return (
    <Button
      type={type}
      disabled={disabled}
      data-state={state}
      aria-disabled={disabled || state !== 'idle' || undefined}
      pendingAnnouncement=""
      onClick={press}
      className={`relative inline-flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full font-bold whitespace-nowrap outline-none select-none transition-[transform,background-color,opacity] duration-150 focus-visible:ring-2 focus-visible:ring-[#22c55e] focus-visible:ring-offset-2 focus-visible:ring-offset-black ${s.host} ${visualState} ${className}`}
      {...rest}
    >
      {/* Subtle top specular highlight on enabled white/emerald pill */}
      {!disabled && !failed && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-4 top-[1px] h-[44%] rounded-full bg-gradient-to-b from-white/75 to-transparent opacity-65"
        />
      )}

      <span aria-hidden className="relative z-10 inline-flex items-center">
        {label}
      </span>

      <span aria-hidden className="relative z-10 inline-flex shrink-0 items-center justify-center">
        {state === 'pending' ? (
          <Spinner className={s.icon} />
        ) : state === 'success' ? (
          <Check className={s.icon} />
        ) : icon ? (
          icon
        ) : (
          <Arrow className={s.icon} />
        )}
      </span>

      <span className="sr-only">{children}</span>
      <span role="status" className="sr-only">
        {state === 'pending'
          ? (pendingLabel ?? '')
          : state === 'success'
            ? (successLabel ?? '')
            : failed
              ? (errorLabel ?? '')
              : ''}
      </span>
    </Button>
  )
}

export default GlassActionButton
