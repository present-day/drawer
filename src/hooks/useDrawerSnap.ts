'use client'

import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'

import {
  DISMISS_THRESHOLD_PX,
  DRAWER_TOP_INSET_PX,
  VELOCITY_THRESHOLD,
} from '../constants'
import type { SnapPoint } from '../types'

/** Used only when we have not received a real measurement yet (0 / null). */
const AUTO_FALLBACK_HEIGHT_PX = 0

export function resolveSnapValueToPx(
  value: SnapPoint,
  availableHeight: number,
  measuredAutoHeight?: number | null,
  autoExtraPx = 0,
  /**
   * Raw viewport height, i.e. `availableHeight` plus both insets. Only
   * `'screen'`
   * needs it — every other stop is defined relative to the available height.
   * Optional so existing internal callers keep compiling; when omitted,
   * `'screen'` degrades to `'full'` rather than resolving to 0.
   */
  viewportHeight?: number,
): number {
  // String tokens describe height policies, not literal numbers:
  //   - 'auto' uses the live measured content height (capped at the viewport)
  //   - 'full' uses the full available drawer height
  if (value === 'auto') {
    // `autoExtraPx` is panel chrome outside the measured content (safe-area
    // bottom padding); it only applies once a real measurement exists so the
    // 0 "not measured yet" state keeps gating the intro animation.
    const base = Math.max(0, Math.round(measuredAutoHeight ?? 0))
    return Math.min(
      Math.max(0, availableHeight),
      base > 0 ? base + Math.max(0, Math.round(autoExtraPx)) : 0,
    )
  }
  if (value === 'full') {
    return Math.max(0, availableHeight)
  }
  // The whole viewport, deliberately ignoring topInsetPx: this is the stop a
  // drawer uses when it IS the screen (long list, or a field with the keyboard
  // up) rather than a sheet floating over content.
  if (value === 'screen') {
    return Math.max(0, Math.round(viewportHeight ?? availableHeight))
  }
  if (value <= 1) {
    return Math.max(0, Math.round(value * availableHeight))
  }
  return Math.max(0, Math.round(value))
}

/**
 * Resolve a `snapPoints` array to ascending pixel heights and the raw values
 * that produced them. The `'auto'` slot grows or shrinks with `measuredAutoHeight`;
 * the `'full'` slot always equals the full available drawer height. Duplicate
 * resolved heights are removed (first occurrence wins after sorting).
 */
export function resolveSnapPointsToHeights(
  snapPoints: readonly SnapPoint[],
  availableHeight: number,
  measuredAutoHeight?: number | null,
  autoExtraPx = 0,
  viewportHeight?: number,
): { heights: number[]; rawValues: SnapPoint[] } {
  const cap = Math.max(0, availableHeight)

  // Empty array: caller passed `snapPoints={[]}` (rare but legal). Keep the
  // hook output empty so the Drawer renders nothing snappable.
  if (snapPoints.length === 0) {
    return { heights: [], rawValues: [] }
  }

  // Single 'auto' fast-path: this is the default sizing case. We don't take
  // the generic path here because we want a 0 fallback height while the
  // measurement is still pending — the generic path's dedupe-after-sort
  // would still produce the same result, but this keeps the hot default
  // free of array allocation/sort overhead.
  //
  // NOTE: rawValues preserves the original `'auto'` token (not the resolved
  // pixel height). Downstream consumers — `getActiveSnapPoint()` and
  // `useDrawerKeyboardSnapMobile` (saves the active snap before the keyboard
  // opens, restores after it closes) — rely on the raw being `'auto'` so
  // the slot continues to track measured content after restore. Returning
  // the resolved pixel height here would freeze the stop at whatever size
  // the content was at save time.
  if (snapPoints.length === 1 && snapPoints[0] === 'auto') {
    const base = Math.max(0, Math.round(measuredAutoHeight ?? 0))
    const measured = Math.min(
      cap,
      base > 0 ? base + Math.max(0, Math.round(autoExtraPx)) : 0,
    )
    const fallback = Math.min(AUTO_FALLBACK_HEIGHT_PX, cap)
    // Trust any positive measure (including very short UIs). The old
    // "minimum shelf" used when measured < 120px caused short content to
    // jump to 200px. `measured === 0` means layout has not reported size yet.
    const resolvedHeight = measured > 0 ? measured : fallback
    return { heights: [resolvedHeight], rawValues: ['auto'] }
  }

  const pairs = snapPoints.map((raw) => ({
    raw,
    px: resolveSnapValueToPx(
      raw,
      cap,
      measuredAutoHeight,
      autoExtraPx,
      viewportHeight,
    ),
  }))
  pairs.sort((a, b) => a.px - b.px)

  const heights: number[] = []
  const rawValues: SnapPoint[] = []
  for (const p of pairs) {
    if (!heights.includes(p.px)) {
      heights.push(p.px)
      rawValues.push(p.raw)
    }
  }

  return { heights, rawValues }
}

export function heightToSnapRawValue(
  heightPx: number,
  rawValues: SnapPoint[],
  heights: number[],
  availableHeight: number,
): SnapPoint {
  const idx = heights.indexOf(heightPx)
  const rawAtHeight = rawValues[idx]
  if (idx >= 0 && rawAtHeight !== undefined) {
    return rawAtHeight
  }
  const nearest = nearestHeightIndex(heightPx, heights)
  const raw = rawValues[nearest]
  if (raw !== undefined) return raw
  const h = heights[nearest]
  if (h === undefined) return 0.5
  return availableHeight > 0 ? h / availableHeight : 0.5
}

const MOVING = ['transform', 'translate', 'scale']

/**
 * Running animations under `el` that move or scale something. A transformed
 * box counts toward its scroll container's `scrollHeight`, so an element that
 * starts enlarged or slides in reads as overflow until its animation ends.
 */
function movingAnimations(el: HTMLElement): Animation[] {
  if (typeof el.getAnimations !== 'function') return []
  return el.getAnimations({ subtree: true }).filter((animation) => {
    if (animation.playState !== 'running') return false
    const effect = animation.effect
    if (typeof KeyframeEffect === 'undefined') return false
    if (!(effect instanceof KeyframeEffect)) return false
    if (effect.getTiming().iterations === Infinity) return false
    return effect
      .getKeyframes()
      .some((frame) => MOVING.some((property) => property in frame))
  })
}

/** Told of the animations that kept `container`'s overflow out of a measurement. */
export type MovingListener = (
  animations: Animation[],
  container: HTMLElement,
) => void

/**
 * WebKit keeps the `scrollHeight` an animation stretched after it has ended,
 * until the container is laid out again. Adding and removing an empty element
 * is the lightest change found that makes it do so.
 */
function refreshScrollHeight(container: HTMLElement): void {
  if (!container.isConnected) return
  const probe = document.createElement('span')
  container.appendChild(probe)
  void container.offsetHeight
  probe.remove()
}

/** A listener that calls `measure` once the animations it is told of have ended. */
export function measureAfterMoving(measure: () => void): MovingListener {
  let waiting = false
  const moved = new Set<HTMLElement>()
  return (animations, container) => {
    moved.add(container)
    if (waiting) return
    waiting = true
    void Promise.allSettled(animations.map((a) => a.finished)).then(() => {
      waiting = false
      for (const el of moved) refreshScrollHeight(el)
      moved.clear()
      measure()
    })
  }
}

/**
 * Max `scrollHeight - clientHeight` for an element and its descendants. Picks up
 * clipped scroll regions whose extra height does not change the content root’s
 * `contentRect` (common with `overflow: auto` on a child that is not
 * `[data-drawer-scroll]`). Overflow under a running move or scale animation is
 * left out and the animations are passed to `onMoving`.
 */
export function maxDescendantScrollOverflow(
  el: HTMLElement,
  onMoving?: MovingListener,
): number {
  let max = 0
  const stack: HTMLElement[] = [el]
  while (stack.length > 0) {
    const node = stack.pop()
    if (!node) continue
    const overflow = node.scrollHeight - node.clientHeight
    if (overflow > max) {
      const moving = movingAnimations(node)
      if (moving.length > 0) onMoving?.(moving, node)
      else max = overflow
    }
    for (const ch of node.children) {
      if (ch instanceof HTMLElement) stack.push(ch)
    }
  }
  return Math.max(0, max)
}

const px = (value: string) => Number.parseFloat(value) || 0

function hasAutoMargin(
  style: CSSStyleDeclaration,
  side: 'top' | 'bottom',
): boolean {
  return side === 'top'
    ? style.marginTop === 'auto' || style.marginBlockStart === 'auto'
    : style.marginBottom === 'auto' || style.marginBlockEnd === 'auto'
}

let autoMarginSelectors: {
  at: number
  top: string[]
  bottom: string[]
} | null = null

/** Selectors of rules that set an `auto` block margin, for browsers without `computedStyleMap`. */
function scanAutoMargins() {
  const now = Date.now()
  if (autoMarginSelectors && now - autoMarginSelectors.at < 1000)
    return autoMarginSelectors
  const found = { at: now, top: [] as string[], bottom: [] as string[] }
  const visit = (rules: CSSRuleList) => {
    for (const rule of rules) {
      const style = (rule as CSSStyleRule).style
      const selector = (rule as CSSStyleRule).selectorText
      if (style && selector) {
        if (hasAutoMargin(style, 'top')) found.top.push(selector)
        if (hasAutoMargin(style, 'bottom')) found.bottom.push(selector)
      }
      const nested = (rule as CSSGroupingRule).cssRules
      if (nested) visit(nested)
    }
  }
  for (const sheet of document.styleSheets) {
    try {
      visit(sheet.cssRules)
    } catch {
      // A stylesheet from another origin can't be read.
    }
  }
  autoMarginSelectors = found
  return found
}

/**
 * Whether a block margin is `auto`. Its used value is the free space it took
 * up, which is the sheet's size, not the content's.
 */
function isAutoMargin(el: HTMLElement, side: 'top' | 'bottom'): boolean {
  if (typeof el.computedStyleMap === 'function') {
    return el.computedStyleMap().get(`margin-${side}`)?.toString() === 'auto'
  }
  const { marginTop, marginBottom, marginBlockStart, marginBlockEnd } = el.style
  const inline =
    side === 'top'
      ? [marginTop, marginBlockStart]
      : [marginBottom, marginBlockEnd]
  if (inline.some(Boolean)) return inline.includes('auto')
  return scanAutoMargins()[side].some((selector) => {
    try {
      return el.matches(selector)
    } catch {
      return false
    }
  })
}

function collapse(a: number, b: number): number {
  return Math.max(a, b, 0) + Math.min(a, b, 0)
}

/**
 * The space `root` lays out around and between its children: their block
 * margins, its row gap, and its own block padding and borders.
 */
function spaceAround(root: HTMLElement): number {
  const style = getComputedStyle(root)
  let space =
    px(style.paddingTop) +
    px(style.paddingBottom) +
    px(style.borderTopWidth) +
    px(style.borderBottomWidth)
  const flow: { top: number; bottom: number }[] = []
  // Margins don't collapse in a flex or grid container, and can be `auto`.
  const separate = /flex|grid/.test(style.display)
  for (const child of root.children) {
    if (!(child instanceof HTMLElement)) continue
    const cs = getComputedStyle(child)
    if (cs.display === 'none' || /absolute|fixed/.test(cs.position)) continue
    const margin = (side: 'top' | 'bottom') => {
      const used = px(side === 'top' ? cs.marginTop : cs.marginBottom)
      return separate && used > 0 && isAutoMargin(child, side) ? 0 : used
    }
    flow.push({ top: margin('top'), bottom: margin('bottom') })
  }
  if (separate) {
    for (const margin of flow) space += margin.top + margin.bottom
    space += px(style.rowGap) * Math.max(0, flow.length - 1)
    return space
  }
  flow.forEach((margin, index) => {
    const before = flow[index - 1]
    // The first and last margins stay inside only behind padding or a border.
    if (before) space += collapse(before.bottom, margin.top)
    else if (px(style.paddingTop) + px(style.borderTopWidth) > 0)
      space += margin.top
    if (
      index === flow.length - 1 &&
      px(style.paddingBottom) + px(style.borderBottomWidth) > 0
    )
      space += margin.bottom
  })
  return space
}

/** What a scroll region measured when it last overflowed. */
const overflowed = new WeakMap<
  HTMLElement,
  { inner: number; reach: number; space: number; natural: number }
>()

/**
 * Intrinsic height for the `'auto'` snap point: sums each **direct** child’s
 * layout block size, using `scrollHeight` for `[data-drawer-scroll]` so the
 * value reflects full scrollable content instead of the flex-clamped layout
 * height (which `ResizeObserver`’s `contentRect` on the content root tracks).
 * Other direct children add **layout height plus** the max descendant
 * `(scrollHeight − clientHeight)` under that child so unmarked scroll areas
 * still expand AUTO. For non-scroll children, when `offsetHeight` collapses to
 * 0 (a flex child while the panel height is still animating short), fall back
 * to `scrollHeight` so AUTO does not under-measure. We deliberately do NOT use
 * `getBoundingClientRect().height` as a floor: for stretchy children that
 * fill the panel, that value tracks the panel height and creates a feedback
 * loop where the measured height grows in lockstep with the animating panel —
 * the user-visible symptom is the drawer sliding upward pixel-by-pixel.
 * The children's margins, the root's row gap and its own padding and borders
 * are added; an `auto` margin counts as none. Overflow under a running move
 * or scale animation is left out and reported through `onMoving`, so the
 * caller can measure again when it ends.
 * Prefer `Drawer.Handle` and `Drawer.Scrollable` as direct children of
 * `Drawer.Content` when possible.
 */
export function measureIntrinsicAutoHeight(
  root: HTMLElement,
  onMoving?: MovingListener,
): number {
  let sum = 0
  let sawScrollRegion = false
  for (const child of root.children) {
    if (!(child instanceof HTMLElement)) continue
    if (child.hasAttribute('data-drawer-scroll')) {
      sawScrollRegion = true
      // When content overflows the scroll container, `scrollHeight` reports
      // the natural overflow content size — exactly what AUTO wants in order
      // to expand the drawer to fit. When content fits, however, `scrollHeight`
      // equals `clientHeight`, which tracks the (possibly animating) container
      // height. Using it directly there feeds the panel's height back into
      // the measurement and produces a slow upward drift. In the no-overflow
      // case sum the direct children's own offsetHeights so the measurement
      // reflects intrinsic content rather than the stretched container.
      const scrollOverflow = child.scrollHeight - child.clientHeight
      let inner = 0
      // Content can spill out of a child without changing the child's height.
      let reach = 0
      for (const grand of child.children) {
        if (!(grand instanceof HTMLElement)) continue
        inner += grand.offsetHeight
        reach += grand.scrollHeight
      }
      const space = spaceAround(child)
      if (scrollOverflow > 0) {
        sum += child.scrollHeight
        overflowed.set(child, {
          inner,
          reach,
          space,
          natural: child.scrollHeight,
        })
      } else {
        // The children's heights leave out their margins and the region's
        // padding, which `scrollHeight` had while it overflowed. Sized by the
        // smaller number the region overflows again, and the sheet would
        // step between the two for good.
        const seen = overflowed.get(child)
        sum +=
          inner > 0 &&
          seen?.inner === inner &&
          seen.reach === reach &&
          seen.space === space
            ? seen.natural
            : inner
      }
    } else {
      const withDescendantOverflow =
        child.offsetHeight + maxDescendantScrollOverflow(child, onMoving)
      // Only use scrollHeight as a fallback when the layout collapsed the
      // child to 0 (flex item during the intro animation). Otherwise trust
      // `offsetHeight` so we don't inflate AUTO to the panel height for
      // children that currently stretch to fill it.
      const contribution =
        withDescendantOverflow === 0
          ? child.scrollHeight
          : withDescendantOverflow
      sum += contribution
    }
  }
  if (sawScrollRegion || sum > 0) {
    return Math.ceil(Math.max(0, sum + spaceAround(root)))
  }
  // No scroll region / no direct children: overflow or text directly on the root
  return Math.ceil(Math.max(0, root.scrollHeight, root.offsetHeight))
}

function bindAutoMeasureObservers(
  root: HTMLElement,
  onMeasure: (height: number) => void,
): () => void {
  let raf = 0
  let stopped = false

  const runMeasure = () => {
    onMeasure(measureIntrinsicAutoHeight(root, onMoving))
  }

  const schedule = () => {
    if (stopped) return
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(() => {
      raf = 0
      runMeasure()
    })
  }

  const onMoving = measureAfterMoving(schedule)

  const observed = new WeakSet<HTMLElement>()
  const observeIfNeeded = (el: HTMLElement, ro: ResizeObserver) => {
    if (observed.has(el)) return
    observed.add(el)
    ro.observe(el)
  }

  const resubscribeTargets = (ro: ResizeObserver) => {
    observeIfNeeded(root, ro)
    for (const node of root.querySelectorAll('*')) {
      if (node instanceof HTMLElement) {
        observeIfNeeded(node, ro)
      }
    }
  }

  const ro = new ResizeObserver(() => {
    schedule()
  })
  resubscribeTargets(ro)

  let moRaf = 0
  const mo = new MutationObserver(() => {
    if (moRaf) return
    moRaf = requestAnimationFrame(() => {
      moRaf = 0
      resubscribeTargets(ro)
      schedule()
    })
  })
  mo.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'data-state'],
  })

  root.addEventListener('load', schedule, true)
  schedule()

  return () => {
    stopped = true
    cancelAnimationFrame(raf)
    cancelAnimationFrame(moRaf)
    root.removeEventListener('load', schedule, true)
    ro.disconnect()
    mo.disconnect()
  }
}

function nearestHeightIndex(
  visibleHeight: number,
  heightsAsc: number[],
): number {
  if (heightsAsc.length === 0) return 0
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < heightsAsc.length; i++) {
    const h = heightsAsc[i]
    if (h === undefined) continue
    const d = Math.abs(h - visibleHeight)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  return best
}

/**
 * Pick snap index after drag end using velocity-weighted rules.
 *
 * When `snapToSequentialPoint` is true, fast swipes only advance one snap stop
 * at a time rather than flying past intermediate stops. Slow drag (nearest-stop)
 * is unaffected.
 */
export function resolveSnapAfterDrag(args: {
  visibleHeight: number
  velocityY: number
  heightsAsc: number[]
  dismissible: boolean
  /** Current snap index — required when `snapToSequentialPoint` is true. */
  currentSnapIndex?: number
  /** When true, velocity-based skipping is limited to one adjacent stop. */
  snapToSequentialPoint?: boolean
}): { type: 'snap'; index: number } | { type: 'dismiss' } {
  const {
    visibleHeight,
    velocityY,
    heightsAsc,
    dismissible,
    currentSnapIndex,
    snapToSequentialPoint,
  } = args
  if (heightsAsc.length === 0) {
    return { type: 'dismiss' }
  }

  const first = heightsAsc[0]
  const last = heightsAsc[heightsAsc.length - 1]
  if (first === undefined || last === undefined) {
    return { type: 'dismiss' }
  }
  const minH = first
  const maxH = last

  if (dismissible) {
    if (visibleHeight < minH - DISMISS_THRESHOLD_PX) {
      return { type: 'dismiss' }
    }
    if (velocityY > VELOCITY_THRESHOLD && visibleHeight <= minH + 40) {
      return { type: 'dismiss' }
    }
  }

  if (velocityY > VELOCITY_THRESHOLD) {
    // Fast downward swipe.
    if (snapToSequentialPoint && currentSnapIndex !== undefined) {
      // Sequential mode: only go to the previous adjacent stop.
      const prevIdx = currentSnapIndex - 1
      if (prevIdx < 0) {
        return dismissible ? { type: 'dismiss' } : { type: 'snap', index: 0 }
      }
      return { type: 'snap', index: prevIdx }
    }
    const below = heightsAsc.filter((h) => h < visibleHeight - 16)
    if (below.length > 0) {
      const li = below.length - 1
      const targetBelow = below[li]
      if (targetBelow !== undefined) {
        return { type: 'snap', index: heightsAsc.indexOf(targetBelow) }
      }
    }
    if (dismissible && visibleHeight < minH + DISMISS_THRESHOLD_PX / 2) {
      return { type: 'dismiss' }
    }
  }

  if (velocityY < -VELOCITY_THRESHOLD) {
    // Fast upward swipe.
    if (snapToSequentialPoint && currentSnapIndex !== undefined) {
      // Sequential mode: only go to the next adjacent stop.
      const nextIdx = Math.min(currentSnapIndex + 1, heightsAsc.length - 1)
      return { type: 'snap', index: nextIdx }
    }
    const above = heightsAsc.filter((h) => h > visibleHeight + 16)
    const targetAbove = above[0]
    if (targetAbove !== undefined) {
      return { type: 'snap', index: heightsAsc.indexOf(targetAbove) }
    }
  }

  const idx = nearestHeightIndex(visibleHeight, heightsAsc)
  const targetH = heightsAsc[idx]
  /* istanbul ignore next 3 -- defensive: `idx` is always in range for a non-empty array */
  if (targetH === undefined) {
    return { type: 'snap', index: idx }
  }

  if (
    dismissible &&
    targetH === minH &&
    visibleHeight < minH - DISMISS_THRESHOLD_PX / 2
  ) {
    return { type: 'dismiss' }
  }

  if (!dismissible && visibleHeight > maxH) {
    return { type: 'snap', index: heightsAsc.length - 1 }
  }

  return { type: 'snap', index: idx }
}

export type UseDrawerSnapArgs = {
  snapPoints: readonly SnapPoint[]
  /** Raw visual viewport height (before top inset) */
  viewportHeight: number
  /** Subtracted from viewport height for snap math; default map inset. */
  topInsetPx?: number
  /**
   * Also subtracted, from the bottom: space reserved for persistent chrome
   * the sheet must sit above. Without this every fractional stop is too tall
   * by the inset and `'full'` runs underneath that chrome.
   */
  bottomInsetPx?: number
  defaultSnapPoint?: SnapPoint
  contentMeasureRef: RefObject<HTMLElement | null>
  /**
   * Panel chrome (safe-area bottom padding) that sits outside the measured
   * content; added to `'auto'` heights so content still fits inside the panel.
   */
  autoExtraPx?: number
  /**
   * Bumped by the Drawer whenever the measure element attaches/detaches.
   * Required because a mutation to `contentMeasureRef.current` is invisible
   * to React effect deps; without it the ResizeObserver is never re-bound
   * after the drawer first opens (`open` flips false → true), so AUTO sizing
   * would stay stuck on the fallback height.
   */
  measureAttachGeneration?: number
}

export function useDrawerSnap({
  snapPoints,
  viewportHeight,
  topInsetPx = DRAWER_TOP_INSET_PX,
  bottomInsetPx = 0,
  defaultSnapPoint,
  contentMeasureRef,
  autoExtraPx = 0,
  measureAttachGeneration = 0,
}: UseDrawerSnapArgs) {
  const availableHeight = Math.max(
    0,
    Math.round(viewportHeight - topInsetPx - bottomInsetPx),
  )

  const [measuredAutoHeight, setMeasuredAutoHeight] = useState<number | null>(
    null,
  )

  // Measurement is needed any time `'auto'` appears in the snap array. Other
  // tokens (`'full'`) and numeric stops are derivable from `availableHeight`
  // alone.
  const needsAutoMeasurement = snapPoints.includes('auto')

  useEffect(() => {
    if (!needsAutoMeasurement) return
    const el = contentMeasureRef.current
    if (!el) {
      setMeasuredAutoHeight(null)
      return
    }

    return bindAutoMeasureObservers(el, (h) => {
      // Hysteresis: ignore sub-pixel jitter (≤1px) so transient layout noise
      // during the open animation doesn't churn `snapHeights` and re-target
      // the resnap spring every frame.
      setMeasuredAutoHeight((prev) => {
        if (prev !== null && Math.abs(prev - h) <= 1) return prev
        // Transient zero: content swapped out for a frame (clearing a search
        // query unmounts the results list before the empty state renders).
        // Collapsing AUTO to 0 would slam the open drawer shut; hold the last
        // real measurement until content reports a positive height again.
        if (h === 0 && prev !== null && prev > 0) return prev
        return h
      })
    })
  }, [contentMeasureRef, needsAutoMeasurement, measureAttachGeneration])

  const { heights, rawValues } = useMemo(
    () =>
      resolveSnapPointsToHeights(
        snapPoints,
        availableHeight,
        measuredAutoHeight,
        autoExtraPx,
        viewportHeight,
      ),
    [
      snapPoints,
      availableHeight,
      measuredAutoHeight,
      autoExtraPx,
      viewportHeight,
    ],
  )

  const defaultIndex = useMemo(() => {
    if (heights.length === 0) return 0
    if (defaultSnapPoint === undefined) return heights.length - 1
    const target = resolveSnapValueToPx(
      defaultSnapPoint,
      availableHeight,
      measuredAutoHeight,
      autoExtraPx,
      viewportHeight,
    )
    return nearestHeightIndex(target, heights)
  }, [
    heights,
    defaultSnapPoint,
    availableHeight,
    measuredAutoHeight,
    autoExtraPx,
    viewportHeight,
  ])

  return {
    availableHeight,
    snapHeights: heights,
    rawSnapValues: rawValues,
    defaultIndex,
    resolveSnapToIndex: useCallback(
      (point: SnapPoint) => {
        const target = resolveSnapValueToPx(
          point,
          availableHeight,
          measuredAutoHeight,
          autoExtraPx,
          viewportHeight,
        )
        return nearestHeightIndex(target, heights)
      },
      [
        availableHeight,
        heights,
        measuredAutoHeight,
        autoExtraPx,
        viewportHeight,
      ],
    ),
    indexToRawValue: useCallback(
      (index: number): SnapPoint | null => {
        const h = heights[index]
        if (h === undefined) return null
        return heightToSnapRawValue(h, rawValues, heights, availableHeight)
      },
      [availableHeight, heights, rawValues],
    ),
  }
}
