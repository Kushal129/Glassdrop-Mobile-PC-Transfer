'use client'

import { Switch as SwitchControl } from '@ui-sdk/react/switch'
import { useId } from 'react'

import { focusRing, useSyncedState, type Theme } from './shared'

export type SwitchProps = {
  checked?: boolean
  onChange?: (checked: boolean) => void
  label?: string
  description?: string
  theme?: Theme
  /** Accent colour while on (defaults to emerald #22c55e). */
  color?: string
  size?: 'sm' | 'md' | 'lg'
  labelSide?: 'left' | 'right'
  disabled?: boolean
  /** Submits with the form around it under this name while on. */
  name?: string
  /** Kept for API compatibility; unused in GPU-composited implementation. */
  lensScale?: number
  refraction?: number
  knobBounce?: number
}

const SIZES = {
  sm: { w: 40, h: 24, thumb: 18, pad: 3, travel: 16 },
  md: { w: 52, h: 30, thumb: 24, pad: 3, travel: 22 },
  lg: { w: 64, h: 36, thumb: 30, pad: 3, travel: 28 },
} as const

export function Switch({
  checked = false,
  onChange,
  label = 'Notifications',
  description,
  theme,
  color = '#22c55e',
  size = 'md',
  labelSide = 'right',
  disabled = false,
  name,
}: SwitchProps) {
  const id = useId()
  const [on, setOn] = useSyncedState(checked, onChange)
  const dims = SIZES[size]

  const control = (
    <SwitchControl
      id={id}
      checked={on}
      onCheckedChange={(next) => setOn(next)}
      disabled={disabled}
      name={name}
      className={`group relative shrink-0 cursor-pointer touch-manipulation overflow-hidden rounded-full bg-white/14 p-0 outline-none select-none [-webkit-tap-highlight-color:transparent] disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
      style={{ width: dims.w, height: dims.h }}
    >
      {/* Active emerald track (GPU opacity only) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          backgroundColor: color,
          opacity: on ? 1 : 0,
        }}
      />

      {/* Subtle glass top rim */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/12"
      />

      {/* Crisp sliding white thumb (GPU translate3d only) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.95)] will-change-transform transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-active:scale-[0.94]"
        style={{
          top: dims.pad,
          left: dims.pad,
          width: dims.thumb,
          height: dims.thumb,
          transform: `translate3d(${on ? dims.travel : 0}px, 0, 0)`,
        }}
      />
    </SwitchControl>
  )

  if (!label) {
    return (
      <span data-theme={theme} className="inline-flex">
        {control}
      </span>
    )
  }

  return (
    <div
      data-theme={theme}
      className={`inline-flex items-center gap-3 ${labelSide === 'left' ? 'flex-row-reverse' : ''}`}
    >
      {control}
      <label htmlFor={id} className="relative flex cursor-pointer flex-col select-none">
        <span className="text-[13px] font-medium text-white">{label}</span>
        {description && <span className="text-[12px] text-white/50">{description}</span>}
      </label>
    </div>
  )
}

export default Switch
