import { Drawer, type DrawerProps } from '@present-day/drawer'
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

function Demo() {
  const [open, setOpen] = React.useState(false)
  const [second, setSecond] = React.useState(false)
  const [snap, setSnap] = React.useState('')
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
      <Drawer
        open={open}
        onOpenChange={setOpen}
        onSnapPointChange={(point) => setSnap(String(point))}
        title="Songs"
        {...shared}
      >
        <Panel title="Song" close={() => setOpen(false)} />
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
  createRoot(root).render(<Demo />)
}
