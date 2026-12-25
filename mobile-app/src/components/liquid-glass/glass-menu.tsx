'use client'

import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  type MenuProps,
} from '@ui-sdk/react/menu'
import { Children, type ComponentProps, type ReactElement, type ReactNode } from 'react'

export type GlassMenuProps = MenuProps & {
  /** Kept for API compatibility. */
  tempo?: 'default' | 'quick'
  /** Kept for API compatibility. */
  surface?: 'hybrid' | 'liquid' | 'frosted'
}

type GlassMenuTriggerProps = {
  children?: ReactNode
  asChild?: boolean
  className?: string
} & Omit<ComponentProps<typeof MenuTrigger>, 'children' | 'className' | 'render'>

type GlassMenuContentProps = {
  children?: ReactNode
  className?: string
} & Omit<ComponentProps<typeof MenuContent>, 'children' | 'className' | 'render'>

type GlassMenuItemProps = {
  className?: string
} & Omit<ComponentProps<typeof MenuItem>, 'className' | 'render'>

const ROW =
  'relative flex h-10 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-[14px] font-medium whitespace-nowrap text-white/92 outline-none select-none transition-colors duration-100 data-[highlighted]:bg-white/10 active:bg-white/14 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[destructive]:text-red-400 [&_svg]:size-4 [&_svg]:shrink-0'

export function GlassMenu({ children, tempo: _tempo, surface: _surface, ...options }: GlassMenuProps) {
  return <Menu {...options}>{children}</Menu>
}

export function GlassMenuTrigger({ children, asChild = false, className = '', ...rest }: GlassMenuTriggerProps) {
  if (asChild) {
    return <MenuTrigger render={Children.only(children) as ReactElement} {...rest} />
  }

  return (
    <MenuTrigger
      className={`inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-white/12 bg-white/[0.08] px-4 text-[14px] font-medium whitespace-nowrap text-white outline-none select-none transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-white/[0.12] active:scale-95 focus-visible:ring-2 focus-visible:ring-[#22c55e] focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0 ${className}`}
      {...rest}
    >
      {children}
    </MenuTrigger>
  )
}

export function GlassMenuContent({
  children,
  className = '',
  side = 'bottom',
  align = 'end',
  sideOffset = 8,
  ...rest
}: GlassMenuContentProps) {
  return (
    <MenuContent
      side={side}
      align={align}
      sideOffset={sideOffset}
      className={`z-50 min-w-48 origin-(--transform-origin) rounded-2xl border border-white/12 bg-[#0e0e12] p-1.5 text-white shadow-[0_16px_44px_rgba(0,0,0,0.9)] outline-none will-change-[transform,opacity] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 motion-reduce:scale-100! ${className}`}
      {...rest}
    >
      <div className="flex flex-col">{children}</div>
    </MenuContent>
  )
}

export function GlassMenuItem({ className = '', ...rest }: GlassMenuItemProps) {
  return <MenuItem className={`${ROW} ${className}`} {...rest} />
}

export function GlassMenuSeparator({ className = '' }: { className?: string }) {
  return <MenuSeparator className={`mx-2 my-1 h-px shrink-0 bg-white/10 ${className}`} />
}

export default GlassMenu
