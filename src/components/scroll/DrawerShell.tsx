'use client'

import {
  Children,
  cloneElement,
  createContext,
  forwardRef,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
  version,
} from 'react'
import { SNAP_POINT } from '../../constants'
import type {
  DrawerProps,
  DrawerRef,
  SnapPoint,
  ViewportInfo,
} from '../../types'
import { DrawerHandle } from '../drawer/DrawerHandle'
import { DrawerOverlay } from '../drawer/DrawerOverlay'
import {
  DrawerContent,
  DrawerContentRefContext,
  DrawerEngine,
  DrawerScrollable,
} from './Drawer'

type Control = { open: boolean; onOpenChange: (open: boolean) => void }

const ControlContext = createContext<Control | null>(null)

function useControl(part: string): Control {
  const control = useContext(ControlContext)
  if (!control) throw new Error(`${part} must be used within Drawer`)
  return control
}

export type DrawerButtonProps = React.ComponentPropsWithoutRef<'button'> & {
  /** Use the single child element as the control instead of a `button`. */
  asChild?: boolean
}

type ChildProps = {
  onClick?: (event: React.MouseEvent<HTMLElement>) => void
  ref?: React.Ref<HTMLElement>
}

/** React 19 moved an element's ref into its props; reading the other place warns. */
function refOf(child: React.ReactElement<ChildProps>) {
  return Number.parseInt(version, 10) >= 19
    ? child.props.ref
    : (child as { ref?: React.Ref<HTMLElement> }).ref
}

type RefCleanup = (() => void) | undefined

function assignRef<T>(ref: React.Ref<T>, value: T | null): RefCleanup {
  if (typeof ref === 'function') return ref(value) as RefCleanup
  if (ref) (ref as React.MutableRefObject<T | null>).current = value
}

function composeRefs<T>(a: React.Ref<T>, b: React.Ref<T>): React.Ref<T> {
  if (!a || !b) return a || b
  return (value: T | null) => {
    const undoA = assignRef(a, value)
    const undoB = assignRef(b, value)
    if (!undoA && !undoB) return
    return () => {
      if (undoA) undoA()
      else assignRef(a, null)
      if (undoB) undoB()
      else assignRef(b, null)
    }
  }
}

const ControlButton = forwardRef<
  HTMLButtonElement,
  DrawerButtonProps & { part: string; next: boolean }
>(function ControlButton(
  { part, next, asChild, children, onClick, ...rest },
  ref,
) {
  const { onOpenChange } = useControl(part)
  const child =
    asChild && isValidElement<ChildProps>(children) ? children : null
  const childRef = (child && refOf(child)) ?? null
  const setRefs = useMemo(
    () => composeRefs(childRef, ref as React.Ref<HTMLElement>),
    [childRef, ref],
  )
  if (child) {
    return cloneElement(child, {
      ...rest,
      ref: setRefs,
      onClick: (event: React.MouseEvent<HTMLElement>) => {
        child.props.onClick?.(event)
        onClick?.(event as React.MouseEvent<HTMLButtonElement>)
        if (!event.defaultPrevented) onOpenChange(next)
      },
    })
  }
  return (
    <button
      type="button"
      ref={ref}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) onOpenChange(next)
      }}
      {...rest}
    >
      {children}
    </button>
  )
})

/**
 * Opens the drawer. As a child of `Drawer` it renders in place, outside the
 * sheet. A click handler that calls `preventDefault()` keeps it closed.
 */
export const DrawerTrigger = forwardRef<HTMLButtonElement, DrawerButtonProps>(
  function DrawerTrigger(props, ref) {
    return <ControlButton ref={ref} part="Drawer.Trigger" next {...props} />
  },
)

/** Closes the drawer. A click handler that calls `preventDefault()` keeps it open. */
export const DrawerClose = forwardRef<HTMLButtonElement, DrawerButtonProps>(
  function DrawerClose(props, ref) {
    return (
      <ControlButton ref={ref} part="Drawer.Close" next={false} {...props} />
    )
  },
)

const DEFAULT_SNAP_POINTS: SnapPoint[] = [SNAP_POINT.AUTO]
/** Tallest first. */
const TOP_STOPS: SnapPoint[] = [
  SNAP_POINT.SCREEN,
  SNAP_POINT.FULL,
  SNAP_POINT.MAX,
]
const DEFAULT_KEYBOARD_TOP_INSET = 'env(safe-area-inset-top, 0px)'

const NOT_TYPED = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

function typingIn(root: HTMLElement | null): boolean {
  const el = document.activeElement
  if (!root || !(el instanceof HTMLElement) || !root.contains(el)) return false
  if (el instanceof HTMLInputElement) return !NOT_TYPED.has(el.type)
  return el instanceof HTMLTextAreaElement || el.isContentEditable
}

function cssLengthPx(length: string): number | null {
  const probe = document.createElement('div')
  probe.style.cssText =
    'position:fixed;top:0;visibility:hidden;pointer-events:none'
  probe.style.paddingTop = length
  document.body.appendChild(probe)
  const px = Number.parseFloat(getComputedStyle(probe).paddingTop)
  probe.remove()
  return Number.isFinite(px) ? px : null
}

const SLIDES = ['translate', 'transform']

/**
 * Running, finite animations that move `el` on screen: its own or an
 * ancestor's. An endless one would never let a measurement through.
 */
function slidingAnimations(el: Element): Animation[] {
  if (!document.getAnimations || typeof KeyframeEffect === 'undefined')
    return []
  return document.getAnimations().filter((animation) => {
    if (animation.playState !== 'running') return false
    const effect = animation.effect
    if (!(effect instanceof KeyframeEffect)) return false
    if (effect.getTiming().iterations === Infinity) return false
    const target = effect.target
    if (!(target instanceof Element) || !target.contains(el)) return false
    return effect
      .getKeyframes()
      .some((frame) => SLIDES.some((property) => property in frame))
  })
}

const DrawerShell = forwardRef<DrawerRef, DrawerProps>(function Drawer(
  {
    open: controlledOpen,
    defaultOpen,
    onOpenChange,
    children,
    focusOnOpen,
    keyboardExpand = false,
    onSettledRectChange,
    snapPoints,
    topInsetPx,
    keyboardTopInset,
    onViewportChange,
    ...rest
  },
  ref,
) {
  const [ownOpen, setOwnOpen] = useState(defaultOpen ?? false)
  const controlled = controlledOpen !== undefined
  const open = controlled ? controlledOpen : ownOpen
  const onOpenChangeRef = useRef(onOpenChange)
  useInsertionEffect(() => {
    onOpenChangeRef.current = onOpenChange
  })
  const change = useCallback(
    (next: boolean) => {
      if (!controlled) setOwnOpen(next)
      onOpenChangeRef.current?.(next)
    },
    [controlled],
  )
  const control = useMemo(
    () => ({ open, onOpenChange: change }),
    [open, change],
  )

  const engineRef = useRef<DrawerRef | null>(null)
  const setRefs = useCallback(
    (instance: DrawerRef | null) => {
      engineRef.current = instance
      if (typeof ref === 'function') ref(instance)
      else if (ref) ref.current = instance
    },
    [ref],
  )
  const contentRef = useRef<HTMLElement | null>(null)

  const focusedRef = useRef(false)
  const typingRef = useRef(false)
  const lastTopRef = useRef(Number.NaN)
  const [typingTopInsetPx, setTypingTopInsetPx] = useState<number | null>(null)
  useEffect(() => {
    if (open) return
    focusedRef.current = false
    typingRef.current = false
    lastTopRef.current = Number.NaN
    setTypingTopInsetPx(null)
  }, [open])

  // `snapTo` lands on the nearest stop, so the keyboard needs a top stop to
  // rise to. The engine still opens at the tallest of the stops given.
  const given = snapPoints ?? DEFAULT_SNAP_POINTS
  const givenTop = TOP_STOPS.find((stop) => given.includes(stop))
  const addsTop = keyboardExpand && givenTop === undefined
  const stops = useMemo(
    () => (addsTop ? [...given, SNAP_POINT.MAX] : snapPoints),
    [addsTop, given, snapPoints],
  )
  const topStop = givenTop ?? SNAP_POINT.MAX

  const handleViewportChange = useCallback(
    (viewport: ViewportInfo) => {
      if (keyboardExpand) {
        const typing = viewport.isKeyboardOpen && typingIn(contentRef.current)
        if (typing !== typingRef.current) {
          setTypingTopInsetPx(
            typing
              ? cssLengthPx(keyboardTopInset ?? DEFAULT_KEYBOARD_TOP_INSET)
              : null,
          )
          // Only as the keyboard comes up: a later resize (the autocomplete
          // bar) mustn't fight someone who has dragged the sheet down since.
          if (typing) engineRef.current?.snapTo(topStop)
          typingRef.current = typing
        }
      }
      onViewportChange?.(viewport)
    },
    [keyboardExpand, keyboardTopInset, onViewportChange, topStop],
  )

  // Read when it is called: a slide can outlast the callback it began under.
  const onSettledRectChangeRef = useRef(onSettledRectChange)
  useInsertionEffect(() => {
    onSettledRectChangeRef.current = onSettledRectChange
  })
  const waitingRef = useRef(false)
  const publishRect = useCallback((atRest: () => boolean) => {
    const el = contentRef.current
    if (!onSettledRectChangeRef.current || !el || !atRest()) return
    const sliding = slidingAnimations(el)
    if (sliding.length > 0) {
      if (waitingRef.current) return
      waitingRef.current = true
      void Promise.allSettled(sliding.map((a) => a.finished)).then(() => {
        waitingRef.current = false
        publishRect(atRest)
      })
      return
    }
    const rect = el.getBoundingClientRect()
    const top = Math.round(rect.top)
    if (top === lastTopRef.current) return
    lastTopRef.current = top
    onSettledRectChangeRef.current(rect)
  }, [])

  const handleRest = useCallback(
    (atRest: () => boolean) => {
      publishRect(atRest)
      if (!focusOnOpen || focusedRef.current) return
      focusedRef.current = true
      focusOnOpen.current?.focus()
    },
    [publishRect, focusOnOpen],
  )

  const triggers: React.ReactNode[] = []
  const inside: React.ReactNode[] = []
  for (const child of Children.toArray(children)) {
    if (isValidElement(child) && child.type === DrawerTrigger)
      triggers.push(child)
    else inside.push(child)
  }

  return (
    <ControlContext.Provider value={control}>
      {triggers}
      <DrawerContentRefContext.Provider value={contentRef}>
        <DrawerEngine
          ref={setRefs}
          open={open}
          onOpenChange={change}
          snapPoints={stops}
          givenStops={addsTop ? given : undefined}
          topInsetPx={typingTopInsetPx ?? topInsetPx}
          keyboardTopInset={keyboardTopInset}
          onViewportChange={handleViewportChange}
          onRest={handleRest}
          {...rest}
        >
          <ControlContext.Provider value={control}>
            {inside}
          </ControlContext.Provider>
        </DrawerEngine>
      </DrawerContentRefContext.Provider>
    </ControlContext.Provider>
  )
})

DrawerShell.displayName = 'Drawer'

/**
 * A bottom sheet whose track is a native scroll-snap container, so a swipe
 * runs on the compositor instead of a JavaScript animation loop.
 *
 * Touch drags the sheet from anywhere except `[data-drawer-no-drag]`, and on
 * a modeless sheet not from fields either.
 * A mouse drags it from anywhere except buttons and links, unless they sit
 * inside `[data-drawer-drag]`, and never from fields or `[data-drawer-no-drag]`.
 */
export const Drawer = Object.assign(DrawerShell, {
  Content: DrawerContent,
  Scrollable: DrawerScrollable,
  Handle: DrawerHandle,
  Trigger: DrawerTrigger,
  Close: DrawerClose,
  /** @deprecated Renders nothing; the backdrop is built in. */
  Overlay: DrawerOverlay,
})
