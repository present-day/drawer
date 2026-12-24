import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const layoutEffects = vi.hoisted(() => vi.fn())
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useLayoutEffect: layoutEffects,
}))

afterEach(() => vi.unstubAllGlobals())

describe('server rendering', () => {
  it.each(['Drawer', 'LegacyDrawer'])(
    'runs no layout effect in %s, which React 18 warns about',
    async (name) => {
      vi.stubGlobal('window', undefined)
      const { Drawer } =
        name === 'Drawer'
          ? await import('./scroll/DrawerShell')
          : await import('./Drawer')
      renderToString(
        <Drawer open ariaLabel="Sheet">
          Sheet
        </Drawer>,
      )
      expect(layoutEffects).not.toHaveBeenCalled()
    },
  )
})
