import { Drawer, type DrawerProps } from '@present-day/drawer'
import { Drawer as BackDrawer } from '@present-day/drawer/back'
import * as React from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './style.css'
import { ssrTree } from './tree.mjs'

const params = new URLSearchParams(location.search)
document.documentElement.dir = params.get('dir') ?? 'ltr'
document.documentElement.style.fontSize = params.get('text') ?? ''

const long = params.has('long')
const count = long ? 40 : 2
const snaps = params.has('snaps') ? [0.3, 0.6, 0.9] : undefined

function Panel({ title, close }: { title: string; close: () => void }) {
  return (
    <Drawer.Content className="panel">
      <Drawer.Handle hidden={params.has('nohandle')} />
      <h2>{title}</h2>
      {params.has('notes') ? <textarea aria-label="Notes" /> : null}
      <Drawer.Scrollable>
        <ul>
          {Array.from({ length: count }, (_, i) => `${title} ${i + 1}`).map(
            (name) => (
              <li key={name}>
                <button type="button">{name}</button>
              </li>
            ),
          )}
        </ul>
      </Drawer.Scrollable>
      <button type="button" onClick={close}>
        Close {title}
      </button>
    </Drawer.Content>
  )
}

/** Automatic height below a taller stop, so an `auto` margin has space to fill. */
const pushed = params.get('sized')?.startsWith('push')

const BLOCK = { flex: 'none', height: 60 }

/** Content whose automatic height takes more than adding up its children. */
function Sized({ kind }: { kind: string }) {
  if (kind === 'grab')
    return (
      <Drawer.Content className="sized">
        <Drawer.Handle indicatorClassName="grab" />
        <div style={BLOCK}>One</div>
      </Drawer.Content>
    )
  if (kind === 'handle')
    return (
      <Drawer.Content className="sized">
        <Drawer.Handle />
        <div style={BLOCK}>One</div>
      </Drawer.Content>
    )
  if (kind === 'moving')
    return (
      <Drawer.Content className="sized">
        <div style={{ flex: 'none', height: 120, overflow: 'hidden' }}>
          <div className="starts-large" style={BLOCK}>
            Starts large
          </div>
          <div className="slides-up" style={BLOCK}>
            Slides up
          </div>
        </div>
      </Drawer.Content>
    )
  if (pushed)
    return (
      <Drawer.Content className="sized">
        <div style={BLOCK}>One</div>
        <div
          className={kind === 'push-class' ? 'push' : undefined}
          style={
            kind === 'push-class'
              ? BLOCK
              : { ...BLOCK, marginBlockStart: 'auto' }
          }
        >
          Two
        </div>
      </Drawer.Content>
    )
  return (
    <Drawer.Content
      className="sized"
      style={
        kind === 'block'
          ? { display: 'block', padding: '20px 0 24px' }
          : { gap: 16, padding: '20px 0 24px', borderTop: '2px solid' }
      }
    >
      <div style={BLOCK}>One</div>
      <div style={{ ...BLOCK, margin: '8px 0 12px' }}>Two</div>
      <div style={{ ...BLOCK, marginTop: 30 }}>Three</div>
    </Drawer.Content>
  )
}

/** A drawer that keeps its own state and is driven by its parts. */
function Parts() {
  const field = React.useRef<HTMLInputElement>(null)
  const [tops, setTops] = React.useState<number[]>([])
  return (
    <div className="page">
      <h1>Drawer</h1>
      <output data-testid="tops">{tops.join(' ')}</output>
      <Drawer
        title="Search"
        focusOnOpen={field}
        dismissible={!params.has('pinned')}
        onSettledRectChange={(rect) =>
          setTops((all) => [...all, Math.round(rect.top)])
        }
      >
        <Drawer.Trigger>Open with trigger</Drawer.Trigger>
        <Drawer.Content className="panel">
          <Drawer.Handle />
          <input ref={field} aria-label="Search" />
          <Drawer.Close>Done</Drawer.Close>
        </Drawer.Content>
      </Drawer>
    </div>
  )
}

/** Drawers from `@present-day/drawer/back`, one inside the other's page. */
function Back() {
  const [second, setSecond] = React.useState(false)
  return (
    <div className="page">
      <h1>Drawer</h1>
      <BackDrawer title="Songs" dismissible={!params.has('pinned')}>
        <BackDrawer.Trigger>Open</BackDrawer.Trigger>
        <BackDrawer.Content className="panel">
          <BackDrawer.Handle />
          <button type="button" onClick={() => setSecond(true)}>
            Open second
          </button>
          <BackDrawer.Close>Done</BackDrawer.Close>
        </BackDrawer.Content>
      </BackDrawer>
      <BackDrawer open={second} onOpenChange={setSecond} title="Details" stack>
        <BackDrawer.Content className="panel">
          <BackDrawer.Handle />
          <p>Details</p>
        </BackDrawer.Content>
      </BackDrawer>
    </div>
  )
}

function Demo() {
  const [open, setOpen] = React.useState(false)
  const [second, setSecond] = React.useState(false)
  const [snap, setSnap] = React.useState('')
  const [tops, setTops] = React.useState<number[]>([])
  const shared: Partial<DrawerProps> = {
    stack: params.has('stack'),
    snapPoints: snaps,
    defaultSnapPoint: snaps?.[1],
    dismissible: !params.has('pinned'),
    modal: !params.has('modeless'),
  }
  return (
    <div className="page">
      <h1>Drawer</h1>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <button type="button" onClick={() => setOpen(false)}>
        Close from page
      </button>
      <button type="button" onClick={() => setSecond(true)}>
        Open second
      </button>
      <output data-testid="snap">{snap}</output>
      <output data-testid="tops">{tops.join(' ')}</output>
      <Drawer
        open={open}
        onOpenChange={setOpen}
        onSnapPointChange={(point) => setSnap(String(point))}
        title="Songs"
        onSettledRectChange={(rect) =>
          setTops((all) => [...all, Math.round(rect.top)])
        }
        {...shared}
        {...(pushed
          ? { snapPoints: ['auto', 0.9], defaultSnapPoint: 'auto' }
          : {})}
      >
        {params.has('sized') ? (
          <Sized kind={params.get('sized') ?? ''} />
        ) : (
          <Panel title="Song" close={() => setOpen(false)} />
        )}
      </Drawer>
      {params.has('stack') ? (
        <Drawer
          open={second}
          onOpenChange={setSecond}
          title="Details"
          {...shared}
          snapPoints={undefined}
          defaultSnapPoint={undefined}
        >
          <Panel title="Detail" close={() => setSecond(false)} />
        </Drawer>
      ) : null}
    </div>
  )
}

const root = document.getElementById('root') as HTMLElement
const ssr = (window as { ssrHtml?: string }).ssrHtml
if (ssr) {
  root.innerHTML = ssr
  hydrateRoot(root, ssrTree(React, { Drawer }), {
    onRecoverableError: (error) => console.error(error),
  })
} else {
  const page = params.has('back') ? (
    <Back />
  ) : params.has('parts') ? (
    <Parts />
  ) : (
    <Demo />
  )
  createRoot(root).render(page)
}
