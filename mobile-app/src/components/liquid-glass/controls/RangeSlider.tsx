'use client'

import { useId, useRef, useState, type PointerEvent } from 'react'

import { Icon, type IconName } from './Icon'
import { useSyncedState, type Theme } from './shared'

export type RangeSliderProps = {
  value?: number
  onChange?: (value: number) => void
  min?: number
  max?: number
  step?: number
  label?: string
  /** Submits the value with the form around it under this name. */
  name?: string
  theme?: Theme
  /** Colour of the filled part of the track (defaults to emerald #22c55e). */
  color?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  startIcon?: IconName | 'none'
  endIcon?: IconName | 'none'
  showValue?: boolean
  /** Kept for API compatibility; unused in GPU-composited implementation. */
  restFrost?: number
  lensScale?: number
  refraction?: number
  dispersion?: number
  rimIntensity?: number
  magnification?: number
  motionStretch?: number
  motionSmoothing?: number
  pressSpeed?: number
  pressBounce?: number
}

const trackHeights = { sm: 'h-2', md: 'h-2.5', lg: 'h-3', xl: 'h-4' } as const

function clampAndStep(raw: number, min: number, max: number, step: number) {
  const clamped = Math.min(max, Math.max(min, raw))
  if (step <= 0) return clamped
  const stepped = Math.round((clamped - min) / step) * step + min
  const precision = Math.max(0, (step.toString().split('.')[1] ?? '').length)
  return Math.min(max, Math.max(min, Number(stepped.toFixed(precision))))
}

export function RangeSlider({
  value = 50,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label = 'Volume',
  name,
  theme,
  color = '#22c55e',
  size = 'md',
  startIcon = 'none',
  endIcon = 'none',
  showValue = true,
}: RangeSliderProps) {
  const id = useId()
  const [current, setCurrent] = useSyncedState(value, onChange)
  const [dragging, setDragging] = useState(false)
  const trackRef = useRef<HTMLDivElement>(null)
  const activePointerId = useRef<number | null>(null)

  const span = max > min ? max - min : 1
  const fraction = Math.min(1, Math.max(0, (current - min) / span))
  const pct = fraction * 100
  const displayValue = min === 0 && max === 100 ? `${Math.round(current)}%` : `${Math.round(pct)}%`

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    const next = clampAndStep(min + ratio * span, min, max, step)
    if (next !== current) setCurrent(next)
  }

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || activePointerId.current !== null) return
    activePointerId.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    updateFromClientX(e.clientX)
  }

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return
    updateFromClientX(e.clientX)
  }

  const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return
    activePointerId.current = null
    setDragging(false)
  }

  return (
    <div data-theme={theme} className="flex w-full flex-col gap-2.5 select-none">
      {(label || showValue) && (
        <div className="flex items-center justify-between px-0.5 text-[13px] font-medium">
          <label htmlFor={id} className="text-white/90">
            {label}
          </label>
          {showValue && (
            <span className="tabular-nums font-semibold text-white">{displayValue}</span>
          )}
        </div>
      )}

      <div className="flex items-center gap-3 text-white/55">
        {startIcon !== 'none' && <Icon name={startIcon} size={16} className="shrink-0" />}

        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="group relative flex h-8 flex-1 cursor-pointer touch-pan-y items-center [-webkit-tap-highlight-color:transparent]"
        >
          {/* Sleek dark track */}
          <div
            aria-hidden="true"
            className={`relative w-full overflow-hidden rounded-full bg-white/12 ring-1 ring-inset ring-white/8 ${trackHeights[size]}`}
          >
            {/* Emerald filled bar */}
            <div
              className={`absolute inset-y-0 left-0 rounded-full will-change-[width] ${
                dragging ? '' : 'transition-[width] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]'
              }`}
              style={{ width: `${pct}%`, backgroundColor: color }}
            />
          </div>

          {/* Glossy white pill thumb centered on value */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 h-6 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.95)] will-change-transform group-active:scale-105 ${
              dragging ? 'scale-105' : 'transition-[left,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]'
            }`}
            style={{
              left: `clamp(20px, ${pct}%, calc(100% - 20px))`,
            }}
          />

          {/* Accessible native range input */}
          <input
            id={id}
            type="range"
            name={name}
            min={min}
            max={max}
            step={step}
            value={current}
            onChange={(e) => setCurrent(Number(e.target.value))}
            aria-label={label || undefined}
            className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        {endIcon !== 'none' && <Icon name={endIcon} size={16} className="shrink-0" />}
      </div>
    </div>
  )
}

export default RangeSlider
