import { supportsScrollTimeline } from './geometry'
import { OPEN_EASING, OPEN_MS } from './motion'

/**
 * Open stacking drawers, back to front. Each one names its scroll timeline
 * uniquely and hoists it to `html` with `timeline-scope`, so a drawer behind
 * can run one recede animation per drawer in front of it, each driven by that
 * drawer's own swipe. `animation-composition: accumulate` adds them up, so two
 * drawers in front make a drawer recede twice as far.
 */
export type StackEntry = {
  name: string
  scroller: HTMLElement
  /**
   * Scroll range over which this drawer covers the ones behind it, in
   * `scrollTop` px: closed to its lowest stop. Empty for a pinned drawer,
   * which has no closed scroll position, so the ones behind recede on a timer.
   */
  range: { start: number; end: number }
  /** Called with this drawer's position, 0 at the back, whenever the stack changes. */
  onDepth?: (depth: number) => void
}

const entries: StackEntry[] = []
let scopeBefore: string | null = null
/** The page's effective `timeline-scope` when the first drawer joined. */
let pageScope = ''

const LEAVE_TIMING: KeyframeAnimationOptions = {
  duration: 300,
  easing: OPEN_EASING,
}

function applyBehind(entry: StackEntry, front: StackEntry[]) {
  const s = entry.scroller.style
  if (front.length === 0) {
    for (const p of [
      'animation-name',
      'animation-duration',
      'animation-timing-function',
      'animation-fill-mode',
      'animation-timeline',
      'animation-range',
      'animation-composition',
    ]) {
      s.removeProperty(p)
    }
    return
  }
  const scrollDriven = supportsScrollTimeline()
  const each = front.map((f) => {
    const driven = scrollDriven && f.range.end > f.range.start
    return {
      timeline: driven ? f.name : 'auto',
      range: driven ? `${f.range.start}px ${f.range.end}px` : 'normal',
      duration: driven ? 'auto' : `${OPEN_MS}ms`,
      easing: driven ? 'linear' : OPEN_EASING,
    }
  })
  const list = (pick: (e: (typeof each)[number]) => string) =>
    each.map(pick).join(', ')
  s.setProperty(
    'animation-name',
    each.map(() => 'scroll-drawer-stack').join(', '),
  )
  s.setProperty(
    'animation-duration',
    list((e) => e.duration),
  )
  s.setProperty(
    'animation-timing-function',
    list((e) => e.easing),
  )
  s.setProperty('animation-fill-mode', each.map(() => 'both').join(', '))
  s.setProperty(
    'animation-timeline',
    list((e) => e.timeline),
  )
  s.setProperty(
    'animation-range',
    list((e) => e.range),
  )
  s.setProperty(
    'animation-composition',
    each.map(() => 'accumulate').join(', '),
  )
}

function sync() {
  const root = document.documentElement.style
  if (entries.length > 0) {
    if (scopeBefore === null) {
      scopeBefore = root.getPropertyValue('timeline-scope')
      const computed = getComputedStyle(document.documentElement)
        .getPropertyValue('timeline-scope')
        .trim()
      pageScope = computed && computed !== 'none' ? computed : scopeBefore
    }
    // `all` already hoists every name, and can't be combined with a list.
    if (pageScope !== 'all') {
      const names = entries.map((e) => e.name)
      root.setProperty(
        'timeline-scope',
        (pageScope ? [pageScope, ...names] : names).join(', '),
      )
    }
  } else if (scopeBefore !== null) {
    if (scopeBefore) root.setProperty('timeline-scope', scopeBefore)
    else root.removeProperty('timeline-scope')
    scopeBefore = null
  }
  entries.forEach((e, i) => {
    e.onDepth?.(i)
    applyBehind(e, entries.slice(i + 1))
  })
}

/**
 * Runs `change`, then eases the drawers behind `entry` from where they were to
 * where `change` puts them, instead of letting them jump there.
 */
function easeBehind(
  entry: StackEntry,
  change: () => void,
  timing: KeyframeAnimationOptions,
) {
  const i = entries.indexOf(entry)
  const behind = i === -1 ? [] : entries.slice(0, i)
  const before = behind.map((e) => getComputedStyle(e.scroller).transform)
  change()
  behind.forEach((e, j) => {
    const from = before[j]
    if (!from || from === 'none' || typeof e.scroller.animate !== 'function')
      return
    e.scroller.animate([{ transform: from, offset: 0 }], timing)
  })
}

/**
 * Adds a drawer to the top of the stack. Returns an update, a leave, and
 * `scroll`, which runs a jump of this drawer's scroll position and eases the
 * drawers behind, whose recede follows that position, over the open timing.
 */
export function joinStack(entry: StackEntry): {
  update: (range: StackEntry['range']) => void
  leave: () => void
  scroll: (jump: () => void) => void
} {
  entries.push(entry)
  sync()
  return {
    update: (range) => {
      if (range.start === entry.range.start && range.end === entry.range.end) {
        return
      }
      entry.range = range
      sync()
    },
    leave: () => {
      if (!entries.includes(entry)) return
      easeBehind(
        entry,
        () => {
          entries.splice(entries.indexOf(entry), 1)
          applyBehind(entry, [])
          sync()
        },
        LEAVE_TIMING,
      )
    },
    scroll: (jump) =>
      easeBehind(entry, jump, { duration: OPEN_MS, easing: OPEN_EASING }),
  }
}
