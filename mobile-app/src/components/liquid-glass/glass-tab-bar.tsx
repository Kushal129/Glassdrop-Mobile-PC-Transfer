import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs'
import type { ComponentProps, CSSProperties, ReactNode } from 'react'

export type GlassOptics = Record<string, unknown>
export type GlassSurface = 'hybrid' | 'liquid' | 'frosted'

export type GlassTabBarItem<T extends string> = {
  value: T
  label: string
  /** Drawn cleanly inside the tab slot. */
  icon: ReactNode
  disabled?: boolean
}

export type GlassTabBarLens = 'frosted' | 'liquid'

export type GlassTabBarProps<T extends string> = {
  items: readonly GlassTabBarItem<T>[]
  value?: NoInfer<T>
  /** Where to start when the bar keeps its own value. Default: the first item. */
  defaultValue?: NoInfer<T>
  onValueChange?: (value: NoInfer<T>) => void
  'aria-label': string
  /** Kept for API compatibility. */
  surface?: GlassSurface
  /** Kept for API compatibility. */
  lens?: GlassTabBarLens
  /** Kept for API compatibility. */
  tint?: number
  /** Kept for API compatibility. */
  blur?: number
  /** Kept for API compatibility. */
  optics?: GlassOptics
  /** Kept for API compatibility. */
  live?: boolean
  /** Classes of the bar's place: its position and width. */
  className?: string
  style?: CSSProperties
  /** The panels (`GlassTabBarPanel`), one per item, before the bar in the page. */
  children?: ReactNode
}

function Bar<T extends string>({
  items,
  value,
  'aria-label': label,
}: Pick<GlassTabBarProps<T>, 'items' | 'aria-label'> & { value: T | null }) {
  const activeIndex = items.findIndex((item) => item.value === value)
  const count = Math.max(1, items.length)

  return (
    <TabsList
      aria-label={label}
      className="relative isolate flex h-[62px] w-full items-stretch rounded-full border border-white/[0.11] bg-[#0d0d10]/96 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.9)] select-none [-webkit-tap-highlight-color:transparent]"
    >
      {/* Pure GPU-composited sliding active pill */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-1.5 overflow-hidden rounded-full"
      >
        <div
          className={`h-full rounded-full border border-[#22c55e]/28 bg-[#22c55e]/14 transition-[transform,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none ${
            activeIndex < 0 ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            width: `${100 / count}%`,
            transform: `translate3d(${Math.max(0, activeIndex) * 100}%, 0, 0)`,
          }}
        />
      </div>

      {items.map((item) => {
        const active = item.value === value
        return (
          <TabsTab
            key={item.value}
            value={item.value}
            disabled={item.disabled}
            className={`relative z-10 flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] leading-3 font-semibold tracking-[0.01em] transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[#22c55e] focus-visible:ring-inset active:opacity-80 data-disabled:cursor-default data-disabled:opacity-40 ${
              active ? 'text-[#22c55e]' : 'text-white/55 hover:text-white/80'
            }`}
          >
            <span aria-hidden className="grid size-6 shrink-0 place-items-center">
              {item.icon}
            </span>
            <span className="max-w-full truncate">{item.label}</span>
          </TabsTab>
        )
      })}
    </TabsList>
  )
}

export function GlassTabBar<T extends string>({
  items,
  value,
  defaultValue,
  onValueChange,
  className = '',
  style,
  children,
  'aria-label': label,
}: GlassTabBarProps<T>) {
  return (
    <Tabs<T>
      value={value}
      defaultValue={defaultValue ?? items[0]?.value}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next)
      }}
      className="contents"
    >
      {({ value: chosen }) => (
        <>
          {children}
          <div className={`max-w-full ${className}`} style={{ width: items.length * 86 + 16, ...style }}>
            <Bar items={items} value={chosen} aria-label={label} />
          </div>
        </>
      )}
    </Tabs>
  )
}

/** What a tab shows. It stays mounted while another is chosen (`keepMounted`), and keeps its state. */
export function GlassTabBarPanel({ keepMounted = true, ...rest }: ComponentProps<typeof TabsPanel>) {
  return <TabsPanel keepMounted={keepMounted} {...rest} />
}

export default GlassTabBar
