import type { Meta, StoryObj } from '@storybook/react-vite'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  DRAWER_TOP_INSET_PX,
  Drawer,
  type DrawerProps,
  type DrawerRef,
  SNAP_POINT,
  type SnapPoint,
} from '../src'
import { Drawer as BackDrawer } from '../src/back'
// Kept a file, not inlined: each row adds its own query to load separately.
import rowPhoto from './assets/row-photo.jpg?no-inline'
import {
  BaseContent,
  BodyText,
  DemoPage,
  demoSlots,
  LongScrollableContent,
  SearchWithListContent,
  Skeleton,
  useDemoOpen,
  useEventLog,
  useLoggedCallbacks,
} from './demo'

type DemoContent = 'short' | 'long' | 'search-auto' | 'search-snaps'

type StoryArgs = Pick<
  DrawerProps,
  | 'snapPoints'
  | 'defaultSnapPoint'
  | 'modal'
  | 'dismissible'
  | 'focusTrap'
  | 'handleOnly'
  | 'snapToSequentialPoint'
  | 'fadeFromIndex'
  | 'topInsetPx'
  | 'bottomInsetPx'
  | 'safeAreaBottom'
  | 'overlayClassName'
> & {
  title?: string
  description?: string
  /** What goes inside `Drawer.Content`. */
  content: DemoContent
  /** Heading and body for the `short` content. */
  heading: string
  body: string
  /** Adds a close button inside the sheet (for `dismissible={false}`). */
  closeButton: boolean
  contentClassName: string
  handleIndicatorClassName: string
  /** Renders a fixed bottom nav bar `bottomInsetPx` tall. */
  bottomChrome: boolean
  pageTitle: string
  pageDescription: string
}

const hidden = { table: { disable: true } } as const

const meta = {
  title: 'Drawer',
  args: {
    snapPoints: [SNAP_POINT.AUTO],
    modal: true,
    dismissible: true,
    focusTrap: true,
    handleOnly: false,
    snapToSequentialPoint: false,
    topInsetPx: DRAWER_TOP_INSET_PX,
    bottomInsetPx: 0,
    safeAreaBottom: true,
    overlayClassName: '',
    title: '',
    description: '',
    content: 'short',
    heading: 'Content-sized (AUTO)',
    body: 'Edit the props in the Controls panel; the drawer reopens with them.',
    closeButton: false,
    contentClassName: '',
    handleIndicatorClassName: '',
    bottomChrome: false,
    pageTitle: 'Drawer playground',
    pageDescription:
      'Open the drawer, then drag the sheet, handle, and scroll areas. Events appear in the log below.',
  },
  argTypes: {
    snapPoints: {
      control: 'object',
      description:
        "Fractions (≤ 1), pixels (> 1), or 'auto' / 'full' / 'screen'",
    },
    defaultSnapPoint: { control: false },
    content: {
      control: 'inline-radio',
      options: ['short', 'long', 'search-auto', 'search-snaps'],
    },
    topInsetPx: { control: { type: 'range', min: 0, max: 240, step: 8 } },
    bottomInsetPx: { control: { type: 'range', min: 0, max: 160, step: 4 } },
    fadeFromIndex: { control: { type: 'number', min: 0, step: 1 } },
    safeAreaBottom: { control: 'boolean' },
    contentClassName: {
      control: 'text',
      description: 'Merged into slots.contentClassName after the demo surface',
    },
    handleIndicatorClassName: { control: 'text' },
    pageTitle: hidden,
    pageDescription: hidden,
  },
  render: (args) => <ScenarioDemo {...args} />,
} satisfies Meta<StoryArgs>

export default meta
type Story = StoryObj<typeof meta>

function ScenarioDemo({
  content,
  heading,
  body,
  closeButton,
  contentClassName,
  handleIndicatorClassName,
  bottomChrome,
  pageTitle,
  pageDescription,
  title,
  description,
  page,
  ...drawerProps
}: StoryArgs & { page?: ReactNode }) {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  const callbacks = useLoggedCallbacks(push)
  const bottomInset = drawerProps.bottomInsetPx ?? 0
  // Remount on any prop change so open-time props (defaultSnapPoint, the
  // intro animation) apply the same way they would on a fresh open.
  const key = JSON.stringify({ content, heading, body, title, ...drawerProps })

  return (
    <DemoPage
      title={pageTitle}
      description={pageDescription}
      onOpen={() => setOpen(true)}
      log={lines}
      logBottomPx={bottomChrome ? bottomInset : 0}
    >
      {page}
      <Drawer
        key={key}
        open={open}
        onOpenChange={onOpenChange}
        slots={{
          contentClassName: `${demoSlots.contentClassName} ${contentClassName}`,
          handleIndicatorClassName: handleIndicatorClassName || undefined,
        }}
        ariaLabel="Demo drawer"
        title={title || undefined}
        description={description || undefined}
        {...drawerProps}
        overlayClassName={drawerProps.overlayClassName || undefined}
        {...callbacks}
      >
        {content === 'long' ? (
          <LongScrollableContent />
        ) : content === 'search-auto' ? (
          <SearchWithListContent kind="auto" />
        ) : content === 'search-snaps' ? (
          <SearchWithListContent kind="snaps" />
        ) : (
          <BaseContent heading={heading}>
            <BodyText>{body}</BodyText>
            {closeButton ? (
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="mt-3 w-full rounded-lg bg-accent px-3 py-2 text-sm text-accent-fg"
              >
                Close drawer
              </button>
            ) : null}
          </BaseContent>
        )}
      </Drawer>
      {bottomChrome ? (
        <nav
          aria-label="Demo bottom navigation"
          style={{ height: bottomInset }}
          className="fixed inset-x-0 bottom-0 z-[60] flex items-center justify-around border-t border-line bg-surface text-xs font-medium text-muted"
        >
          <span>Home</span>
          <span>Search</span>
          <span>Profile</span>
        </nav>
      ) : null}
    </DemoPage>
  )
}

/** Every main prop is a control; the drawer reopens when they change. */
export const Playground: Story = {}

export const AutoShortContent: Story = {
  name: 'AUTO — short content',
  args: {
    pageTitle: 'AUTO — short content',
    pageDescription: 'Intrinsic height; should match a small block of text.',
    heading: 'Content-sized (AUTO)',
    body: 'A short body — height follows intrinsic content. Resize the window to see the cap change.',
  },
}

export const AutoLongScrollableList: Story = {
  name: 'AUTO — long scrollable list',
  args: {
    pageTitle: 'AUTO — long scrollable list',
    pageDescription:
      'Drawer.Scrollable with many rows; content measurement and inner scroll.',
    content: 'long',
  },
}

export const AutoSearchKeyboard: Story = {
  name: 'AUTO — search + list (iOS keyboard)',
  args: {
    pageTitle: 'AUTO — search + list (iOS keyboard)',
    pageDescription:
      'Search field at the top: test soft keyboard with AUTO height and visual viewport.',
    content: 'search-auto',
    title: 'Search',
    description: 'AUTO height with a search field — keyboard test on iOS',
  },
}

export const SnapsSearchKeyboard: Story = {
  name: 'Snaps + search (compare)',
  args: {
    pageTitle: 'Snaps + search (compare)',
    pageDescription:
      'Same search UI with [0.45, 0.75, 0.96] stops — compare to the AUTO search case on mobile.',
    content: 'search-snaps',
    snapPoints: [0.45, 0.75, 0.96],
    defaultSnapPoint: 0.75,
    title: 'Search',
    description: 'Fractional snaps with a search field',
  },
}

function AutoLoadingDemo() {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  const { onSnapPointChange, onAnimationComplete } = useLoggedCallbacks(push)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!open) return
    setLoading(true)
    const t = window.setTimeout(() => {
      setLoading(false)
      push('simulated fetch done — content replaced with a taller block')
    }, 1500)
    return () => {
      clearTimeout(t)
    }
  }, [open, push])

  return (
    <DemoPage
      title="AUTO — loading then taller"
      description="Two-line skeleton for ~1.5s, then more copy; sheet height should follow."
      onOpen={() => setOpen(true)}
      log={lines}
    >
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        slots={demoSlots}
        snapPoints={[SNAP_POINT.AUTO]}
        title="AUTO and async content"
        onSnapPointChange={onSnapPointChange}
        onAnimationComplete={onAnimationComplete}
      >
        <BaseContent heading="Short skeleton, then more content">
          {loading ? (
            <Skeleton widths={['w-2/3 max-w-sm', 'w-1/2 max-w-xs']} />
          ) : (
            <div className="space-y-3">
              {(['s1', 's2', 's3', 's4', 's5', 's6'] as const).map((id, i) => (
                <p key={id} className="text-sm leading-relaxed opacity-75">
                  Loaded section {i + 1} — the sheet should grow from the
                  compact loading state to this taller layout (ResizeObserver +
                  AUTO).
                </p>
              ))}
            </div>
          )}
        </BaseContent>
      </Drawer>
    </DemoPage>
  )
}

export const AutoLoadingThenTaller: Story = {
  name: 'AUTO — loading then taller',
  render: () => <AutoLoadingDemo />,
}

/**
 * Mixed snap points: `'auto'` as one snap, plus explicit pixel/full stops
 * above it. Demonstrates the loading→taller transition where the auto stop
 * tracks the measured content while the higher stops remain fixed and exceed
 * the content.
 *
 * Verifies:
 *   1. `'auto'` slot follows the live `ResizeObserver` measurement (skeleton
 *      → 4 paragraphs grows the lowest stop, with the panel docked there).
 *   2. Dragging up to the `'full'` stop sits the panel well above content
 *      height without the slow 1px-per-frame upward drift.
 *   3. Swapping content while sitting at a non-auto snap does not jolt the
 *      drawer off that stop.
 */
function MixedSnapsLoadingDemo() {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  const { onSnapPointChange, onAnimationComplete } = useLoggedCallbacks(push)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!open) return
    setLoading(true)
    const t = window.setTimeout(() => {
      setLoading(false)
      push('simulated fetch done — content swapped to taller block')
    }, 1500)
    return () => {
      clearTimeout(t)
    }
  }, [open, push])

  return (
    <DemoPage
      title="Mixed: AUTO + pixel + FULL snaps"
      description="snapPoints=[AUTO, 480, FULL] with a skeleton→taller content swap. AUTO slot tracks measured content; 480/FULL stay above it."
      onOpen={() => setOpen(true)}
      log={lines}
    >
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        slots={demoSlots}
        // First stop is content-fit ('auto'), second is a fixed pixel value,
        // and the top stop fills the available drawer area ('full'). Default
        // opens at 480px — taller than the loading skeleton, so you can verify
        // the 'auto' slot moves in/out beneath the active snap as content
        // settles.
        snapPoints={[SNAP_POINT.AUTO, 480, SNAP_POINT.FULL]}
        defaultSnapPoint={480}
        title="Mixed snap points: AUTO + pixel + FULL"
        onSnapPointChange={onSnapPointChange}
        onAnimationComplete={onAnimationComplete}
      >
        <BaseContent heading="snapPoints=[AUTO, 480, FULL] · skeleton, then taller">
          <p className="mb-3 text-xs opacity-75">
            Default opens at 480px. Drag down to land on the AUTO slot
            (content-fit) — its height grows when the fetch completes. Drag up
            to FULL — panel should land cleanly with no slow upward drift.
          </p>
          {loading ? (
            <Skeleton
              widths={['w-2/3 max-w-sm', 'w-1/2 max-w-xs', 'w-3/5 max-w-sm']}
            />
          ) : (
            <div className="space-y-3">
              {(['s1', 's2', 's3', 's4'] as const).map((id, i) => (
                <p key={id} className="text-sm leading-relaxed opacity-75">
                  Loaded section {i + 1} — content is now taller. The AUTO slot
                  tracks this height; the 480 and FULL stops do not.
                </p>
              ))}
            </div>
          )}
        </BaseContent>
      </Drawer>
    </DemoPage>
  )
}

export const MixedAutoPixelFull: Story = {
  name: 'Mixed: AUTO + pixel + FULL snaps',
  render: () => <MixedSnapsLoadingDemo />,
}

export const Full: Story = {
  name: 'FULL',
  args: {
    pageTitle: 'FULL',
    pageDescription:
      'Single snap at available height — viewport MINUS topInsetPx (96px). Note the gap at the top.',
    content: 'long',
    snapPoints: [SNAP_POINT.FULL],
  },
}

export const Screen: Story = {
  name: 'SCREEN',
  args: {
    pageTitle: 'SCREEN',
    pageDescription:
      'Single snap at the ENTIRE viewport — top edge touches the top. Compare against FULL.',
    content: 'long',
    snapPoints: [SNAP_POINT.SCREEN],
  },
}

export const ScreenWithKeyboard: Story = {
  name: 'SCREEN + keyboard',
  args: {
    pageTitle: 'SCREEN + keyboard',
    pageDescription:
      'AUTO at rest, SCREEN on focus. Tap the field on a phone: the sheet takes the whole screen.',
    content: 'search-auto',
    // Rests at content height, expands edge-to-edge on focus. This is the
    // pairing FULL cannot express: FULL is capped at viewport - topInsetPx,
    // and topInsetPx is per-drawer, so it cannot be inset at rest AND reach
    // the top on demand.
    snapPoints: [SNAP_POINT.AUTO, SNAP_POINT.SCREEN],
    defaultSnapPoint: SNAP_POINT.AUTO,
  },
}

export const FractionSnaps: Story = {
  name: 'Fraction snaps',
  args: {
    pageTitle: 'Fraction snaps',
    pageDescription: 'SNAP_POINT.PEEK, HALF, MAX — mix of px peek and ratios.',
    snapPoints: [SNAP_POINT.PEEK, SNAP_POINT.HALF, SNAP_POINT.MAX],
    heading: 'Fractions + px-style constants',
    body: 'Snaps: PEEK (80px), HALF, MAX. Flick up/down to change stops.',
  },
}

export const PixelSnaps: Story = {
  name: 'Pixel snaps',
  args: {
    pageTitle: 'Pixel snaps',
    pageDescription: '[140, 300, 480] — values > 1 are pixel heights.',
    snapPoints: [140, 300, 480],
    heading: 'Fixed pixel stops',
    body: 'Values > 1 are read as pixel heights. Try slow drags to land between stops.',
  },
}

export const DefaultSnapPoint: Story = {
  name: 'defaultSnapPoint',
  args: {
    pageTitle: 'defaultSnapPoint',
    pageDescription: 'Opens to the middle stop (0.45) of [0.2, 0.45, 0.7].',
    snapPoints: [0.2, 0.45, 0.7],
    defaultSnapPoint: 0.45,
    heading: 'Opens at middle (defaultSnapPoint=0.45)',
    body: 'Close and re-open: intro animation should target the default stop.',
  },
}

export const NotDismissible: Story = {
  name: 'Not dismissible',
  args: {
    pageTitle: 'Not dismissible',
    pageDescription:
      'dismissible=false; cannot fling/drag to close. Use Close in the sheet.',
    snapPoints: [0.35, 0.65],
    dismissible: false,
    heading: 'Cannot drag-dismiss',
    body: 'Dragging below the lowest snap should not close the panel. Use the button below.',
    closeButton: true,
  },
}

function NonModalPage() {
  const [clicks, setClicks] = useState(0)
  return (
    <div className="mt-6 space-y-3">
      <button
        type="button"
        onClick={() => setClicks((n) => n + 1)}
        className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm"
      >
        Page button — clicked {clicks} {clicks === 1 ? 'time' : 'times'}
      </button>
      {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
        <p key={n} className="text-sm text-muted">
          Page paragraph {n}. Scroll the page while the drawer is open to
          confirm the body is not locked.
        </p>
      ))}
    </div>
  )
}

export const NonModal: Story = {
  name: 'Non-modal',
  args: {
    pageTitle: 'Non-modal',
    pageDescription:
      'modal=false; no dimmer — interact with this page while open.',
    modal: false,
    heading: 'Non-modal (no dimmer, no body lock by default pattern)',
    body: 'The page behind stays interactive. Click the page button or scroll the page to verify. Drag the handle area to resize.',
  },
  render: (args) => <ScenarioDemo {...args} page={<NonModalPage />} />,
}

export const TopInsetZero: Story = {
  name: 'topInsetPx = 0',
  args: {
    pageTitle: 'topInsetPx = 0',
    pageDescription:
      'No top offset for snap math — taller usable stops vs default 96px.',
    topInsetPx: 0,
    snapPoints: [0.35, 0.65, 0.92],
    heading: 'topInsetPx = 0',
    body: 'Full viewport height is available for snap math (no map chrome offset). Compare to other cases (default 96px inset).',
  },
}

export const BottomInset: Story = {
  name: 'bottomInsetPx (bottom chrome)',
  args: {
    pageTitle: 'bottomInsetPx',
    pageDescription:
      'The sheet sits above a 64px fixed nav bar instead of covering it, and snap heights shrink by the same amount. With the keyboard up, the larger of the two insets wins.',
    snapPoints: [SNAP_POINT.AUTO, SNAP_POINT.FULL],
    bottomInsetPx: 64,
    bottomChrome: true,
    heading: 'bottomInsetPx = 64',
    body: 'Drag to FULL: the top stays topInsetPx from the top and the bottom stays on top of the nav bar.',
  },
}

export const AccessibleTitle: Story = {
  name: 'title + description a11y',
  args: {
    pageTitle: 'title + description a11y',
    pageDescription:
      'Screen-reader label props on the root dialog (inspect in the a11y tree, or the Accessibility addon panel).',
    title: 'Accessible title for screen readers',
    description: 'Optional description string linked to the dialog.',
    snapPoints: [0.4, 0.7],
    heading: 'Visually plain content',
    body: 'Title/description are in the DOM (screen-reader only by default; check with VoiceOver or DevTools a11y tree).',
  },
}

export const Theming: Story = {
  name: 'Theming: slots + overlay',
  args: {
    pageTitle: 'Theming: slots + overlay',
    pageDescription:
      'overlayClassName blurs a lighter dimmer; slots restyle the surface and handle bar.',
    overlayClassName: 'bg-black/30 backdrop-blur-sm',
    contentClassName: 'bg-zinc-900 text-white',
    handleIndicatorClassName: 'bg-white/30',
    heading: 'Custom surface',
    body: 'Merge order: package defaults → slots → each part’s own className.',
  },
}

export const OverlayFadeFromIndex: Story = {
  name: 'fadeFromIndex (overlay by snap)',
  args: {
    pageTitle: 'fadeFromIndex',
    pageDescription:
      'No dimmer at the lowest stop; the overlay fades in as the sheet rises and is fully opaque from index 2.',
    snapPoints: [0.25, 0.5, 0.9],
    defaultSnapPoint: 0.25,
    fadeFromIndex: 2,
    heading: 'fadeFromIndex = 2',
    body: 'Drag between stops and watch the overlay opacity follow the sheet.',
  },
}

function ImperativeDemo() {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  const callbacks = useLoggedCallbacks(push)
  const ref = useRef<DrawerRef>(null)

  return (
    <DemoPage
      title="Imperative ref"
      description="snapTo, expand, collapse, dismiss, getHeight, getActiveSnapPoint."
      onOpen={() => setOpen(true)}
      log={lines}
    >
      <Drawer
        ref={ref}
        open={open}
        onOpenChange={onOpenChange}
        slots={demoSlots}
        snapPoints={[0.35, 0.6, 0.9]}
        title="Imperative API"
        {...callbacks}
      >
        <BaseContent heading="Imperative">
          <BodyText>
            Use the floating controls (above the dimmer) to call ref methods.
            Drag still works.
          </BodyText>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="mt-3 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm"
          >
            Close from content
          </button>
        </BaseContent>
      </Drawer>
      {open ? (
        <div className="pointer-events-auto fixed left-1/2 top-2 z-[200] flex max-w-full -translate-x-1/2 flex-wrap justify-center gap-1.5 rounded-2xl border border-line bg-surface p-1.5 shadow-lg">
          {(
            [
              ['snap 0.35', () => ref.current?.snapTo(0.35)],
              ['snap 0.6', () => ref.current?.snapTo(0.6)],
              ['expand', () => ref.current?.expand()],
              ['collapse', () => ref.current?.collapse()],
              ['dismiss', () => ref.current?.dismiss()],
              ['log height', () => push(`height=${ref.current?.getHeight()}`)],
              [
                'active',
                () =>
                  push(`active=${String(ref.current?.getActiveSnapPoint())}`),
              ],
            ] as const
          ).map(([label, fn]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                fn()
                push(`>${label}`)
              }}
              className="rounded-md bg-subtle px-2 py-1 text-xs font-medium text-fg"
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </DemoPage>
  )
}

export const ImperativeRef: Story = {
  name: 'Imperative ref',
  render: () => <ImperativeDemo />,
}

const CONTROLLED_SNAPS = [0.25, 0.5, 0.75] as const

function ControlledSnapDemo() {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  const [active, setActive] = useState<SnapPoint>(0.5)

  return (
    <DemoPage
      title="Controlled active snap"
      description="Parent-owned activeSnapPoint with buttons to jump between stops."
      onOpen={() => setOpen(true)}
      log={lines}
    >
      {open ? (
        <div className="pointer-events-auto fixed right-2 top-2 z-[200] flex max-w-[min(100%,20rem)] flex-col gap-1.5 rounded-2xl border border-line bg-surface p-2 shadow-lg">
          <span className="px-1 text-xs font-medium text-muted">
            Controlled <code className="text-fg">activeSnapPoint</code>
          </span>
          <div className="flex flex-wrap gap-1">
            {CONTROLLED_SNAPS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setActive(p)
                  push(`set activeSnapPoint -> ${p}`)
                }}
                className="rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-950"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        slots={demoSlots}
        ariaLabel="Controlled snap drawer"
        snapPoints={[...CONTROLLED_SNAPS]}
        defaultSnapPoint={0.5}
        activeSnapPoint={active}
        onSnapPointChange={(p, i) => {
          setActive(p)
          push(`onSnapPointChange: raw=${p} i=${i}`)
        }}
      >
        <BaseContent heading="Active snap is driven by the buttons in the top-right">
          <BodyText>
            Parent state: <code>{String(active)}</code>
          </BodyText>
        </BaseContent>
      </Drawer>
    </DemoPage>
  )
}

export const ControlledActiveSnap: Story = {
  name: 'Controlled active snap',
  render: () => <ControlledSnapDemo />,
}

function StackDemo() {
  const { lines, push } = useEventLog()
  const [depth, setDepth] = useState(1)
  const set = (n: number) => (open: boolean) => {
    setDepth(open ? n : n - 1)
    push(`drawer ${n} ${open ? 'open' : 'closed'}`)
  }
  const next = (n: number, label: string) => (
    <button
      type="button"
      onClick={() => setDepth(n)}
      className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg"
    >
      {label}
    </button>
  )
  return (
    <DemoPage
      title="Stack"
      description="Each drawer sets stack. The ones behind recede as the top one rises; the top one is pinned with dismissible=false."
      onOpen={() => setDepth(1)}
      log={lines}
    >
      <Drawer
        stack
        open={depth >= 1}
        onOpenChange={set(1)}
        snapPoints={[0.6]}
        slots={demoSlots}
        ariaLabel="Drawer 1"
      >
        <BaseContent heading="Drawer 1">
          <BodyText>Open the next drawer on top of this one.</BodyText>
          {next(2, 'Open drawer 2')}
        </BaseContent>
      </Drawer>
      <Drawer
        stack
        open={depth >= 2}
        onOpenChange={set(2)}
        snapPoints={[0.45]}
        slots={demoSlots}
        ariaLabel="Drawer 2"
      >
        <BaseContent heading="Drawer 2">
          <BodyText>Its backdrop is lighter than the first one's.</BodyText>
          {next(3, 'Open drawer 3')}
        </BaseContent>
      </Drawer>
      <Drawer
        stack
        dismissible={false}
        open={depth >= 3}
        onOpenChange={set(3)}
        snapPoints={[0.3]}
        slots={demoSlots}
        ariaLabel="Drawer 3"
      >
        <BaseContent heading="Drawer 3 (pinned)">
          <BodyText>Not draggable closed; use the button.</BodyText>
          <button
            type="button"
            onClick={() => setDepth(2)}
            className="rounded-lg border border-line px-3 py-1.5 text-sm"
          >
            Close drawer 3
          </button>
        </BaseContent>
      </Drawer>
    </DemoPage>
  )
}

export const Stack: Story = {
  name: 'Stack',
  render: () => <StackDemo />,
}

function BackDemo() {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  const [details, setDetails] = useState(false)
  return (
    <DemoPage
      title="Back closes it"
      description="From @present-day/drawer/back. Open the drawer, then its details, and press the browser's Back twice: each press closes the top drawer and the page stays."
      onOpen={() => setOpen(true)}
      log={lines}
    >
      <BackDrawer
        open={open}
        onOpenChange={onOpenChange}
        slots={demoSlots}
        ariaLabel="Drawer closed by Back"
      >
        <BaseContent heading="Songs">
          <BodyText>Press Back, or open another drawer over this one.</BodyText>
          <button type="button" onClick={() => setDetails(true)}>
            Open details
          </button>
        </BaseContent>
      </BackDrawer>
      <BackDrawer
        open={details}
        onOpenChange={setDetails}
        slots={demoSlots}
        ariaLabel="Details"
        stack
      >
        <BaseContent heading="Details">
          <BodyText>Back closes this one first.</BodyText>
        </BaseContent>
      </BackDrawer>
    </DemoPage>
  )
}

export const BackCloses: Story = {
  name: 'Back closes it',
  render: () => <BackDemo />,
}

function ContentScrollDemo({
  contentScroll,
  contentScrollFrom,
}: {
  contentScroll: 'top' | 'always'
  contentScrollFrom?: SnapPoint
}) {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  return (
    <DemoPage
      title={`contentScroll="${contentScroll}"${contentScrollFrom === undefined ? '' : `, contentScrollFrom=${contentScrollFrom}`}`}
      description={
        contentScroll === 'always'
          ? 'The list scrolls at every stop; drag the sheet by the handle.'
          : 'The list scrolls only from the unlock stop up; below it a swipe on the list moves the sheet.'
      }
      onOpen={() => setOpen(true)}
      log={lines}
    >
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        slots={demoSlots}
        ariaLabel="Long list drawer"
        snapPoints={[0.35, 0.65, 'full']}
        defaultSnapPoint={0.35}
        contentScroll={contentScroll}
        contentScrollFrom={contentScrollFrom}
        onSnapPointChange={(p, i) => push(`onSnapPointChange: ${p} (${i})`)}
      >
        <LongScrollableContent />
      </Drawer>
    </DemoPage>
  )
}

export const ContentScrollFull: Story = {
  name: 'contentScroll top',
  render: () => <ContentScrollDemo contentScroll="top" />,
}

export const ContentScrollFrom: Story = {
  name: 'contentScroll top, contentScrollFrom 0.65',
  render: () => (
    <ContentScrollDemo contentScroll="top" contentScrollFrom={0.65} />
  ),
}

export const ContentScrollAlways: Story = {
  name: 'contentScroll always',
  render: () => <ContentScrollDemo contentScroll="always" />,
}

function HeightDemo() {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  const [height, setHeight] = useState(0)
  return (
    <DemoPage
      title="onHeightChange"
      description="Visible sheet height, reported while it moves."
      onOpen={() => setOpen(true)}
      log={lines}
    >
      <div
        style={{ bottom: height + 8 }}
        className="fixed right-3 z-[60] rounded-lg bg-accent px-3 py-1.5 font-mono text-sm text-accent-fg"
      >
        {Math.round(height)}px
      </div>
      <Drawer
        modal={false}
        open={open}
        onOpenChange={onOpenChange}
        slots={demoSlots}
        ariaLabel="Height drawer"
        snapPoints={[0.3, 0.6, 'full']}
        defaultSnapPoint={0.3}
        onHeightChange={setHeight}
      >
        <BaseContent heading="Drag me">
          <BodyText>The badge above the sheet follows its height.</BodyText>
        </BaseContent>
      </Drawer>
    </DemoPage>
  )
}

export const HeightChange: Story = {
  name: 'onHeightChange',
  render: () => <HeightDemo />,
}

function PartsDemo() {
  const field = useRef<HTMLInputElement>(null)
  const [top, setTop] = useState<number | null>(null)
  return (
    <main className="mx-auto max-w-3xl pb-48 text-fg">
      <h1 className="text-2xl font-bold tracking-tight">
        Trigger, Close and focusOnOpen
      </h1>
      <p className="mt-2 text-sm text-muted">
        The drawer keeps its own state. The field is focused once the sheet has
        risen. Content rests{' '}
        {top === null ? 'nowhere yet' : `${top}px from the top`}.
      </p>
      <Drawer
        title="Search"
        slots={demoSlots}
        focusOnOpen={field}
        onSettledRectChange={(rect) => setTop(Math.round(rect.top))}
      >
        <Drawer.Trigger className="mt-4 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm">
          Open search
        </Drawer.Trigger>
        <Drawer.Content>
          <Drawer.Handle />
          <div className="flex flex-col gap-3 px-4 pb-6">
            <input
              ref={field}
              type="search"
              aria-label="Search"
              placeholder="Search"
              className="rounded-lg border border-line bg-surface px-3 py-2 text-base"
            />
            <Drawer.Close className="self-end rounded-lg border border-line px-3 py-1.5 text-sm">
              Done
            </Drawer.Close>
          </div>
        </Drawer.Content>
      </Drawer>
    </main>
  )
}

export const TriggerCloseAndFocus: Story = {
  name: 'Trigger, Close and focusOnOpen',
  render: () => <PartsDemo />,
}

function KeyboardExpandDemo() {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  return (
    <DemoPage
      title="keyboardExpand"
      description="On a phone, tap the search field: the sheet rises to the top and stays there after the keyboard closes."
      onOpen={() => setOpen(true)}
      log={lines}
    >
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        title="Search"
        slots={demoSlots}
        snapPoints={[0.45, 0.7]}
        keyboardExpand
      >
        <SearchWithListContent kind="snaps" />
      </Drawer>
    </DemoPage>
  )
}

export const KeyboardExpand: Story = {
  name: 'keyboardExpand (phone)',
  render: () => <KeyboardExpandDemo />,
}

function SpacingDemo() {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  return (
    <DemoPage
      title="AUTO counts margins, gaps and padding"
      description="The sheet ends at the content's bottom padding, with no gap below and no clipped row."
      onOpen={() => setOpen(true)}
      log={lines}
    >
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        title="Spacing"
        slots={demoSlots}
      >
        <Drawer.Content className="gap-4 px-4 pt-2 pb-8">
          <Drawer.Handle />
          <div className="rounded-lg border border-line p-3">Row one</div>
          <div className="my-6 rounded-lg border border-line p-3">
            Row two, with a margin above and below
          </div>
          <div className="rounded-lg border border-line p-3">Row three</div>
        </Drawer.Content>
      </Drawer>
    </DemoPage>
  )
}

export const AutoWithSpacing: Story = {
  name: 'AUTO — margins, gaps and padding',
  render: () => <SpacingDemo />,
}

type FooterPlacement = 'sibling' | 'sticky'
type LoopSnaps = 'auto' | 'full' | 'half-full'

const LOOP_SNAPS: Record<LoopSnaps, SnapPoint[]> = {
  auto: [SNAP_POINT.AUTO],
  full: [SNAP_POINT.FULL],
  'half-full': [0.5, SNAP_POINT.FULL],
}

const LOOP_ROWS = Array.from({ length: 60 }, (_, i) => i + 1)

function LoopFooter({ sticky }: { sticky: boolean }) {
  return (
    <div
      data-loop-footer=""
      className={`${sticky ? 'sticky bottom-0 z-10' : 'shrink-0'} flex gap-2 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]`}
    >
      <button
        type="button"
        className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm font-medium"
      >
        Cancel
      </button>
      <button
        type="button"
        className="flex-1 rounded-lg bg-accent px-3 py-2.5 text-sm font-medium text-accent-fg"
      >
        Save
      </button>
    </div>
  )
}

function LoopRows({
  photos,
  photoLoading,
}: {
  photos: boolean
  photoLoading: 'lazy' | 'eager'
}) {
  return (
    <ul className="space-y-1.5 px-4 pb-3">
      {LOOP_ROWS.map((n) =>
        photos ? (
          <li
            key={n}
            data-loop-row={n}
            className="overflow-hidden rounded-md bg-subtle text-sm"
          >
            {/* A distinct URL per row, so each one is its own lazy load. */}
            <img
              src={`${rowPhoto}?row=${n}`}
              alt=""
              loading={photoLoading}
              decoding="async"
              className="block h-10 w-full object-cover"
            />
            <span className="block px-3 py-1">Row {n}</span>
          </li>
        ) : (
          <li
            key={n}
            data-loop-row={n}
            style={{ background: `hsl(${(n * 37) % 360} 70% 55%)` }}
            className="rounded-md px-3 py-2.5 text-sm font-medium text-white"
          >
            Row {n}
          </li>
        ),
      )}
    </ul>
  )
}

type FooterLoopArgs = {
  footer: FooterPlacement
  snaps: LoopSnaps
  dismissible: boolean
  /** `blur` is a see-through surface with `backdrop-filter`. */
  surface: 'opaque' | 'blur'
  /** A photo in every row. */
  photos: boolean
  photoLoading: 'lazy' | 'eager'
  loop: boolean
  /** ms the sheet rests open, and then closed, each cycle. */
  holdMs: number
}

/**
 * Opens and closes a sheet holding a long list and a footer, forever, so
 * a frame where the list or footer goes unpainted mid-animation is easy to
 * catch by eye or on a screen recording.
 */
function FooterLoopDemo({
  footer,
  snaps,
  dismissible,
  surface,
  photos,
  photoLoading,
  loop,
  holdMs,
}: FooterLoopArgs) {
  const { lines, push } = useEventLog()
  const { open, setOpen, onOpenChange } = useDemoOpen(push)
  const [cycle, setCycle] = useState(0)
  const [phase, setPhase] = useState<'opening' | 'open' | 'closing' | 'closed'>(
    'opening',
  )

  useEffect(() => {
    // A sheet that slides out, or closes at once, may never report height 0.
    if (phase === 'closing') {
      const t = setTimeout(() => setPhase('closed'), 1500)
      return () => clearTimeout(t)
    }
    if (!loop) return
    if (phase === 'open') {
      const t = setTimeout(() => {
        setPhase('closing')
        setOpen(false)
      }, holdMs)
      return () => clearTimeout(t)
    }
    if (phase === 'closed') {
      const t = setTimeout(() => {
        setPhase('opening')
        setCycle((c) => c + 1)
        setOpen(true)
      }, holdMs)
      return () => clearTimeout(t)
    }
  }, [loop, phase, holdMs, setOpen])

  const sticky = footer === 'sticky'
  return (
    <DemoPage
      title="Footer and long list, open/close loop"
      description="Every row and the footer should stay painted through each open and close."
      onOpen={() => {
        setPhase('opening')
        setOpen(true)
      }}
      log={lines}
    >
      <div
        data-loop-status=""
        className="fixed top-2 right-2 z-[70] rounded-md bg-fg px-2 py-1 font-mono text-xs text-surface"
      >
        cycle {cycle} · {phase}
      </div>
      <Drawer
        key={JSON.stringify({
          footer,
          snaps,
          dismissible,
          surface,
          photos,
          photoLoading,
        })}
        open={open}
        onOpenChange={(next) => {
          onOpenChange(next)
          if (!next) setPhase('closing')
        }}
        snapPoints={LOOP_SNAPS[snaps]}
        defaultSnapPoint={LOOP_SNAPS[snaps][0]}
        dismissible={dismissible}
        safeAreaBottom={false}
        ariaLabel="Footer loop drawer"
        slots={
          surface === 'blur'
            ? { contentClassName: 'bg-surface/45 backdrop-blur-lg text-fg' }
            : demoSlots
        }
        onAnimationComplete={() =>
          setPhase((p) => (p === 'opening' ? 'open' : p))
        }
        onHeightChange={(h) => {
          if (h < 1) setPhase((p) => (p === 'closing' ? 'closed' : p))
        }}
      >
        <Drawer.Content>
          {/* A solid edge for frame analysis to find the sheet by, whatever the surface. */}
          <div
            aria-hidden
            data-loop-rail=""
            className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-[#ff00ff]"
          />
          <Drawer.Handle />
          <h3 className="shrink-0 px-4 pb-2 text-sm font-medium">
            {sticky ? 'Sticky footer in the list' : 'Footer below the list'}
          </h3>
          {sticky ? (
            <Drawer.Scrollable>
              <LoopRows photos={photos} photoLoading={photoLoading} />
              <LoopFooter sticky />
            </Drawer.Scrollable>
          ) : (
            <>
              <Drawer.Scrollable>
                <LoopRows photos={photos} photoLoading={photoLoading} />
              </Drawer.Scrollable>
              <LoopFooter sticky={false} />
            </>
          )}
        </Drawer.Content>
      </Drawer>
    </DemoPage>
  )
}

export const FooterLoop: Story = {
  name: 'Footer + long list (loop)',
  args: {
    footer: 'sibling',
    snaps: 'auto',
    dismissible: true,
    surface: 'opaque',
    photos: false,
    photoLoading: 'lazy',
    loop: true,
    holdMs: 700,
  } as never,
  argTypes: {
    footer: { control: 'inline-radio', options: ['sibling', 'sticky'] },
    snaps: { control: 'inline-radio', options: ['auto', 'full', 'half-full'] },
    surface: { control: 'inline-radio', options: ['opaque', 'blur'] },
    photoLoading: { control: 'inline-radio', options: ['lazy', 'eager'] },
  } as never,
  render: (args) => <FooterLoopDemo {...(args as unknown as FooterLoopArgs)} />,
}
