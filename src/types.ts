import type { ReactNode, PointerEvent as ReactPointerEvent } from 'react'

/**
 * Optional class names applied from `Drawer`’s `slots` prop. Merge order for each
 * part is: package defaults → `slots.*` → part’s own `className` (and handle’s
 * `indicatorClassName` where applicable).
 */
export type DrawerSlots = {
  contentClassName?: string
  handleClassName?: string
  handleIndicatorClassName?: string
}

/**
 * A single snap point.
 *
 * - `number` ≤ 1 → fraction of available drawer height (e.g. `0.5` is half)
 * - `number` > 1 → pixel height (e.g. `480` is 480px)
 * - `'auto'`     → measured intrinsic content height (live, via `ResizeObserver`)
 * - `'full'`     → full available drawer height (viewport minus top inset)
 * - `'screen'`   → the whole scroller, ignoring `topInsetPx`: the viewport
 *   less `bottomInsetPx` (`LegacyDrawer`: the whole viewport)
 *
 * Use as elements of `Drawer`’s `snapPoints` array, or as the type of a
 * `defaultSnapPoint` / `activeSnapPoint` value.
 */
export type SnapPoint = number | 'auto' | 'full' | 'screen'

export interface DrawerProps {
  /**
   * Controlled open state. Pair with `onOpenChange` for fully controlled mode.
   * Omit (and use `defaultOpen`) for uncontrolled mode.
   */
  open?: boolean
  /**
   * Called when the drawer requests an open/close transition. Required in
   * controlled mode; optional in uncontrolled mode.
   */
  onOpenChange?: (open: boolean) => void
  /**
   * Called whenever the drawer transitions from open to closed — whether
   * triggered internally (drag-dismiss, overlay click, escape, `dismiss()`)
   * or by the parent flipping a controlled `open` prop. Mirrors vaul's
   * `onClose` for consumers that want a single hook for close-only side
   * effects without filtering `onOpenChange`.
   */
  onClose?: () => void
  /**
   * Initial open state for uncontrolled mode. Ignored when `open` is provided.
   */
  defaultOpen?: boolean
  /**
   * Snap stops, evaluated bottom-to-top after sorting by resolved pixel height.
   * Defaults to `[‘auto’]` — the drawer height follows the intrinsic content
   * height. Pass `[‘full’]` for a single full-height drawer, or mix tokens
   * with numeric stops, e.g. `[‘auto’, 480, ‘full’]`.
   */
  snapPoints?: SnapPoint[]
  /**
   * Which snap to open to. When omitted, opens at the largest stop.
   */
  defaultSnapPoint?: SnapPoint
  /**
   * Controlled active snap point. Pair with `onSnapPointChange` to observe
   * snap changes initiated by this component; update this prop to drive the
   * drawer to a specific stop from outside.
   */
  activeSnapPoint?: SnapPoint
  /**
   * Called when the drawer initiates a snap change — on drag end, ref control
   * calls (`snapTo`, `expand`, `collapse`), or `defaultSnapPoint` resolution on
   * open. The resolved index is passed alongside the raw `SnapPoint` value for
   * callers that need it.
   *
   * **Not** called for parent-driven updates: when the parent sets
   * `activeSnapPoint` directly the drawer animates to that stop but does not
   * echo the value back via this callback — the parent is already the source
   * of truth and echoing would risk feedback loops.
   */
  onSnapPointChange?: (point: SnapPoint, index: number) => void
  /** Drag below lowest snap dismisses the drawer (default true) */
  dismissible?: boolean
  /** Show overlay + lock body scroll (default true) */
  modal?: boolean
  /**
   * When `modal` is true, keep keyboard focus within the panel (default true).
   * Set to false if you need to interact with the rest of the page while open
   * or manage focus yourself. The scroll engine still moves focus into a
   * modal sheet on open and hands it back on close without the trap.
   */
  focusTrap?: boolean
  /**
   * When `true`, only a `Drawer.Handle` element can initiate a drag — touches
   * on the rest of the content area are ignored. Useful when the content area
   * contains its own gestures (e.g. a map or canvas).
   */
  handleOnly?: boolean
  /**
   * Index into `snapPoints` at which the overlay becomes fully opaque (0-based,
   * evaluated against the px-sorted snap array). Below that snap the overlay
   * fades in proportionally as the drawer rises. When omitted, the overlay
   * fades in as the sheet rises to its lowest stop and stays full at every
   * stop.
   *
   * @example
   *   // snapPoints={[‘auto’, ‘full’]} — no overlay at ‘auto’, full overlay at ‘full’
   *   fadeFromIndex={1}
   */
  fadeFromIndex?: number
  /**
   * Disables velocity-based snap-skipping: with a fast swipe the drawer only
   * moves one snap stop at a time rather than flying past intermediate stops.
   * Position-based snapping (slow drag, nearest-stop) is unaffected.
   */
  snapToSequentialPoint?: boolean
  /**
   * @deprecated `LegacyDrawer` only; the scroll engine ignores it, as a
   * drawer opened from another never drags both. Set to `true` when
   * this drawer is rendered inside another drawer. Stops pointer events from
   * bubbling to the outer drawer’s drag handlers so the two drawers do not
   * fight over the same gesture.
   */
  nested?: boolean
  /**
   * Accessible name when you do not pass `title` (e.g. a short label for screen
   * readers). Prefer `title` (or a visible title in content) for modal drawers.
   */
  ariaLabel?: string
  /**
   * Shown to assistive technology only and referenced as the dialog’s title via
   * `aria-labelledby`. Matches the old Radix pattern: you can pass content here
   * and style it, or use `className` with a visually hidden class on your own
   * markup in `children` instead.
   */
  title?: ReactNode
  /**
   * Shown to assistive technology only and linked with `aria-describedby` when
   * provided.
   */
  description?: ReactNode
  /**
   * Px kept clear above the sheet at `'full'` and fractional stops: they
   * resolve against the scroller's height less this. The soft keyboard
   * doesn't change it; `LegacyDrawer` subtracts it from the visual viewport
   * instead. Default leaves top space for map chrome (`DRAWER_TOP_INSET_PX`).
   * Use `0` for edge-to-top panels (e.g. full-screen search).
   */
  topInsetPx?: number
  /**
   * How far below the top of the screen a `'screen'` stop stops while the
   * soft keyboard is up. Any CSS length, such as `'71px'` or
   * `'calc(var(--sai-top) + 12px)'`; it is resolved to px once each time the
   * keyboard comes up, so a variable that changes while it is down is picked
   * up. Defaults to `'env(safe-area-inset-top, 0px)'`, which is flush against
   * the status bar or Dynamic Island and is `0` in Android WebViews that
   * publish the inset another way.
   *
   * Applies only when `snapPoints` includes `'screen'`; otherwise
   * `topInsetPx` is used. `LegacyDrawer` ignores it.
   */
  keyboardTopInset?: string
  /**
   * Pixels the panel is held off the BOTTOM of the viewport, and subtracted
   * from the height snap points resolve against — the mirror of
   * `topInsetPx`.
   *
   * For sheets that must coexist with persistent bottom chrome (a fixed nav
   * bar, a tab bar) instead of covering it. The panel is portaled to
   * `document.body`, so a consumer cannot offset it from the outside; this is
   * the supported way.
   *
   * The soft keyboard still wins: while it is up the panel rides the larger
   * of this and the keyboard inset, because chrome the keyboard has already
   * covered should not also hold the sheet up.
   *
   * `SNAP_POINT.SCREEN` honors this: it fills the scroller, which stops
   * here. `LegacyDrawer` ignores it there, as it ignores `topInsetPx`.
   */
  bottomInsetPx?: number
  /**
   * Bottom safe-area handling (home indicator). `true` (default) pads the
   * panel with `env(safe-area-inset-bottom, 0px)` and grows `'auto'` snap
   * heights by the resolved inset so content still fits. Pass a number to
   * force an explicit pixel inset, or `false` to opt out (e.g. when the app
   * already pads its drawer content). `LegacyDrawer` also exposes the active
   * inset on the panel as `--drawer-safe-area-bottom`.
   */
  safeAreaBottom?: boolean | number
  children: React.ReactNode

  /**
   * Merged with the default overlay (`fixed inset-0 z-50 bg-black/50`) when
   * `modal` is true. Use for dimmer, translucent, or invisible backdrops.
   */
  overlayClassName?: string
  /**
   * Class names merged into `Drawer.Content` and `Drawer.Handle` before each
   * part’s own `className` (and handle `indicatorClassName`).
   */
  slots?: DrawerSlots

  onDragStart?: (
    event: MouseEvent | TouchEvent | PointerEvent,
    info: DragInfo,
  ) => void
  onDrag?: (
    event: MouseEvent | TouchEvent | PointerEvent,
    info: DragInfo,
  ) => void
  onDragEnd?: (
    event: MouseEvent | TouchEvent | PointerEvent,
    info: DragEndInfo,
  ) => void
  onAnimationStart?: (from: number, to: number) => void
  onAnimationComplete?: (snapPoint: SnapPoint) => void
  onViewportChange?: (viewport: ViewportInfo) => void
  /**
   * Scroll engine only. `'top'` (default): `Drawer.Scrollable` scrolls once
   * the sheet is at its top stop (or `contentScrollFrom`), and below that a
   * swipe on it moves the sheet. `'always'`: it scrolls at every stop; the sheet then moves from
   * the handle and other chrome, or when the list's scroll chains at its top.
   * Either way `Drawer.Content` is laid out for the stop the sheet rests at.
   */
  contentScroll?: 'top' | 'always'
  /**
   * Scroll engine only, with `contentScroll="top"`: the lowest stop at which
   * `Drawer.Scrollable` scrolls; below it a swipe on the list moves the sheet.
   * Defaults to the top stop. Set it when the top stop is one users don't rest
   * at, such as a full-screen stop added for the software keyboard.
   */
  contentScrollFrom?: SnapPoint
  /**
   * Scroll engine only. Stacking variant: while another `stack` drawer is
   * open on top of this one, this one recedes, driven by the top drawer's
   * swipe, and once more per further drawer stacked above. Tune it with
   * `--scroll-drawer-stack-scale` (default 0.92) and
   * `--scroll-drawer-stack-shift` (default -8px) on the drawer behind. A
   * drawer stacked above another dims the page less, to
   * `--scroll-drawer-backdrop-max` (default 0.3), so backdrops don't compound
   * to black.
   */
  stack?: boolean
  /**
   * Scroll engine only. Visible sheet height in px, at most once per frame
   * while it moves. Read from `scrollTop`, so it costs no layout. Use it to
   * keep page chrome clear of the sheet; a `ResizeObserver` on the sheet
   * never fires, because the sheet scrolls rather than resizes.
   */
  onHeightChange?: (height: number) => void
  /**
   * Scroll engine only. Focused once per open, when the opening slide has
   * settled at its stop. Focusing sooner brings the soft keyboard up mid-slide,
   * and the content is then laid out for a half-risen sheet.
   */
  focusOnOpen?: React.RefObject<HTMLElement | null>
  /**
   * Scroll engine only. When the soft keyboard opens for a field inside
   * `Drawer.Content`, the sheet rises to its top stop and stays there: it does
   * not drop back when the keyboard closes, unlike
   * `useDrawerKeyboardSnapMobile`. While typing, the top stop is raised to
   * `keyboardTopInset` from the top of the screen.
   *
   * A sheet with no `1`, `'full'` or `'screen'` stop gets `1` added, so it can
   * also be dragged there; it still opens at the tallest stop you gave, and
   * `contentScrollFrom` defaults to that stop. A keyboard that was already up
   * for a field on the page behind doesn't count. Pass it only on phones: a
   * desktop window that gets shorter reads as a keyboard too.
   */
  keyboardExpand?: boolean
  /**
   * Scroll engine only. The rectangle of `Drawer.Content` once the sheet has
   * stopped sliding, each time its top edge has moved by a pixel or more.
   * `getBoundingClientRect()` read mid-slide includes the slide's transform,
   * so a sheet reopened before its exit ends reads as off screen.
   */
  onSettledRectChange?: (rect: DOMRect) => void
}

export interface DrawerRef {
  snapTo: (point: SnapPoint) => void
  expand: () => void
  collapse: () => void
  dismiss: () => void
  /** The stop the sheet rests at; `null` while it is entering or closing. */
  getActiveSnapPoint: () => SnapPoint | null
  /** Visible sheet height in px. */
  getHeight: () => number
}

export interface DragInfo {
  /** Px the sheet has moved since the drag started, positive downward. */
  y: number
  /** Px/s, positive while the sheet moves down. */
  velocity: number
  /**
   * 0 to 1 at the top stop, clamped. 0 is closed, or the lowest stop on a
   * non-dismissible sheet; on `LegacyDrawer` it is always the lowest stop.
   */
  progress: number
}

export interface DragEndInfo extends DragInfo {
  targetSnapPoint: SnapPoint
}

export interface ViewportInfo {
  height: number
  offsetTop: number
  /**
   * `innerHeight - height`, or, while a text field is focused, the tallest
   * layout height seen at this width less `height`: iOS can shrink
   * `innerHeight` with the keyboard and pan the page instead.
   */
  keyboardHeight: number
  /** `keyboardHeight` is over 50px. */
  isKeyboardOpen: boolean
  /**
   * Pixels to add to `bottom` for `position: fixed` elements so the bottom edge
   * aligns with the **visual** viewport on mobile Safari (layout vs. visual
   * viewport). Equals `max(0, innerHeight - height - offsetTop)`.
   */
  layoutBottomInset: number
}

/** Internal: drag events from motion may be React synthetic pointer events */
export type DrawerDragEvent =
  ReactPointerEvent<Element> | MouseEvent | TouchEvent | PointerEvent
