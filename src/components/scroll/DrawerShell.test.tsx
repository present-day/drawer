import { act, fireEvent, render, screen } from '@testing-library/react'
import * as React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DrawerProps, DrawerRef, ViewportInfo } from '../../types'

const engine = vi.hoisted(() => ({
  props: null as DrawerProps | null,
  snapTo: null as unknown as ReturnType<typeof vi.fn>,
}))

vi.mock('./Drawer', async () => {
  const react = await import('react')
  const DrawerContentRefContext = react.createContext<{
    current: HTMLElement | null
  } | null>(null)
  return {
    DrawerContentRefContext,
    DrawerEngine: react.forwardRef<DrawerRef, DrawerProps>(
      function FakeEngine(props, ref) {
        engine.props = props
        react.useImperativeHandle(
          ref,
          () => ({ snapTo: engine.snapTo }) as unknown as DrawerRef,
        )
        return props.open ? <div role="dialog">{props.children}</div> : null
      },
    ),
    DrawerContent: function FakeContent(
      props: React.HTMLAttributes<HTMLDivElement>,
    ) {
      const outer = react.useContext(DrawerContentRefContext)
      return (
        <div
          data-testid="content"
          ref={(el) => {
            if (outer) outer.current = el
          }}
          {...props}
        />
      )
    },
    DrawerScrollable: () => null,
  }
})

import { Drawer } from './DrawerShell'

const viewport = (isKeyboardOpen: boolean) =>
  ({ isKeyboardOpen }) as ViewportInfo

const props = () => {
  if (!engine.props) throw new Error('the engine has not rendered')
  return engine.props
}

beforeEach(() => {
  engine.props = null
  engine.snapTo = vi.fn()
})

describe('Drawer.Trigger and Drawer.Close', () => {
  it('open and close a drawer that keeps its own state', () => {
    const onOpenChange = vi.fn()
    render(
      <Drawer onOpenChange={onOpenChange}>
        <Drawer.Trigger>Open</Drawer.Trigger>
        <Drawer.Content>
          <Drawer.Close>Done</Drawer.Close>
        </Drawer.Content>
      </Drawer>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })

  it('ask a controlled drawer to change and leave the state to it', () => {
    const onOpenChange = vi.fn()
    render(
      <Drawer open={false} onOpenChange={onOpenChange}>
        <Drawer.Trigger>Open</Drawer.Trigger>
        <Drawer.Content />
      </Drawer>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(onOpenChange).toHaveBeenCalledWith(true)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('render the trigger outside the sheet', () => {
    render(
      <Drawer defaultOpen>
        <Drawer.Trigger>Open</Drawer.Trigger>
        <Drawer.Content />
      </Drawer>,
    )
    expect(screen.getByRole('dialog').contains(screen.getByText('Open'))).toBe(
      false,
    )
  })

  it('use the child as the control with asChild, and run its own handler first', () => {
    const own = vi.fn()
    render(
      <Drawer>
        <Drawer.Trigger asChild aria-label="Open filters">
          <button type="button" className="pill" onClick={own}>
            Filters
          </button>
        </Drawer.Trigger>
        <Drawer.Content />
      </Drawer>,
    )
    const pill = screen.getByRole('button', { name: 'Open filters' })
    expect(pill.className).toBe('pill')
    fireEvent.click(pill)
    expect(own).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('do nothing when the click was prevented', () => {
    render(
      <Drawer>
        <Drawer.Trigger onClick={(event) => event.preventDefault()}>
          Open
        </Drawer.Trigger>
        <Drawer.Content />
      </Drawer>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('throw outside a Drawer', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<Drawer.Close>Done</Drawer.Close>)).toThrow(
      'Drawer.Close must be used within Drawer',
    )
    quiet.mockRestore()
  })
})

function Search({ open }: { open: boolean }) {
  const field = React.useRef<HTMLInputElement>(null)
  return (
    <Drawer open={open} focusOnOpen={field}>
      <Drawer.Content>
        <input ref={field} aria-label="Search" />
      </Drawer.Content>
    </Drawer>
  )
}

describe('focusOnOpen', () => {
  it('focuses the field when the opening slide settles, once per open', () => {
    const { rerender } = render(<Search open />)
    const field = () => screen.getByLabelText('Search')
    expect(document.activeElement).not.toBe(field())
    act(() => props().onAnimationComplete?.('auto'))
    expect(document.activeElement).toBe(field())

    field().blur()
    act(() => props().onAnimationComplete?.('auto'))
    expect(document.activeElement).not.toBe(field())

    rerender(<Search open={false} />)
    rerender(<Search open />)
    act(() => props().onAnimationComplete?.('auto'))
    expect(document.activeElement).toBe(field())
  })
})

describe('keyboardExpand', () => {
  const sheet = (extra: Partial<DrawerProps> = {}) => (
    <Drawer open keyboardExpand {...extra}>
      <Drawer.Content>
        <input aria-label="Search" />
        <button type="button">Go</button>
      </Drawer.Content>
    </Drawer>
  )

  it('adds a top stop and keeps the opening height and the scroll stop', () => {
    render(sheet({ snapPoints: [0.3, 0.6] }))
    expect(props().snapPoints).toEqual([0.3, 0.6, 1])
    expect(props().defaultSnapPoint).toBe(0.6)
    expect(props().contentScrollFrom).toBe(0.6)
  })

  it('leaves stops alone when there is a top stop already, or when off', () => {
    const { rerender } = render(sheet({ snapPoints: [0.3, 'full'] }))
    expect(props().snapPoints).toEqual([0.3, 'full'])
    expect(props().defaultSnapPoint).toBeUndefined()
    rerender(sheet({ snapPoints: [0.3, 0.6], keyboardExpand: false }))
    expect(props().snapPoints).toEqual([0.3, 0.6])
    expect(props().defaultSnapPoint).toBeUndefined()
  })

  it('rises once when the keyboard opens for a field in the sheet, and stays', () => {
    const onViewportChange = vi.fn()
    render(
      sheet({ keyboardTopInset: '20px', topInsetPx: 96, onViewportChange }),
    )
    screen.getByLabelText('Search').focus()
    act(() => props().onViewportChange?.(viewport(true)))
    expect(engine.snapTo).toHaveBeenCalledTimes(1)
    expect(engine.snapTo).toHaveBeenCalledWith(1)
    expect(props().topInsetPx).toBe(20)
    expect(onViewportChange).toHaveBeenCalledTimes(1)

    act(() => props().onViewportChange?.(viewport(true)))
    expect(engine.snapTo).toHaveBeenCalledTimes(1)

    act(() => props().onViewportChange?.(viewport(false)))
    expect(engine.snapTo).toHaveBeenCalledTimes(1)
    expect(props().topInsetPx).toBe(96)
  })

  it("rises to 'full' when that is the top stop", () => {
    render(sheet({ snapPoints: [0.3, 'full'] }))
    screen.getByLabelText('Search').focus()
    act(() => props().onViewportChange?.(viewport(true)))
    expect(engine.snapTo).toHaveBeenCalledWith('full')
  })

  it('ignores a keyboard that is up for something else', () => {
    render(
      <>
        <input aria-label="On the page" />
        {sheet()}
      </>,
    )
    screen.getByLabelText('On the page').focus()
    act(() => props().onViewportChange?.(viewport(true)))
    screen.getByRole('button', { name: 'Go' }).focus()
    act(() => props().onViewportChange?.(viewport(true)))
    expect(engine.snapTo).not.toHaveBeenCalled()
    expect(props().topInsetPx).toBeUndefined()
  })
})

describe('onSettledRectChange', () => {
  it('reports the content rectangle when its top edge has moved', () => {
    const onSettledRectChange = vi.fn()
    const onHeightChange = vi.fn()
    render(
      <Drawer
        open
        onSettledRectChange={onSettledRectChange}
        onHeightChange={onHeightChange}
      >
        <Drawer.Content />
      </Drawer>,
    )
    let top = 400
    screen.getByTestId('content').getBoundingClientRect = () =>
      ({ top, y: top, height: 300 }) as DOMRect
    act(() => props().onHeightChange?.(300))
    act(() => props().onHeightChange?.(300))
    expect(onHeightChange).toHaveBeenCalledTimes(2)
    expect(onSettledRectChange).toHaveBeenCalledTimes(1)
    expect(onSettledRectChange.mock.calls[0]?.[0].top).toBe(400)
    top = 250
    act(() => props().onHeightChange?.(450))
    expect(onSettledRectChange).toHaveBeenCalledTimes(2)
  })

  it('waits for a slide to end before measuring', async () => {
    const onSettledRectChange = vi.fn()
    render(
      <Drawer open onSettledRectChange={onSettledRectChange}>
        <Drawer.Content />
      </Drawer>,
    )
    const content = screen.getByTestId('content')
    content.getBoundingClientRect = () => ({ top: 500 }) as DOMRect
    let finish: () => void = () => {}
    const finished = new Promise<void>((resolve) => {
      finish = resolve
    })
    class FakeEffect {
      target = document.body
      getTiming = () => ({ iterations: 1 })
      getKeyframes = () => [{ translate: '0 100%' }]
    }
    vi.stubGlobal('KeyframeEffect', FakeEffect)
    let running = [{ playState: 'running', effect: new FakeEffect(), finished }]
    document.getAnimations = () => running as unknown as Animation[]

    act(() => props().onHeightChange?.(300))
    expect(onSettledRectChange).not.toHaveBeenCalled()
    running = []
    await act(async () => {
      finish()
      await finished
      await Promise.resolve()
    })
    expect(onSettledRectChange).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'getAnimations')
  })
})
