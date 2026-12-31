import { act, fireEvent, render, screen } from '@testing-library/react'
import * as React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Drawer } from './back'
import type { DrawerProps, DrawerRef } from './types'

const HANDLE = vi.hoisted(() => ({ snapTo: () => {} }))

vi.mock('./scroll', async () => {
  const react = await import('react')
  const part = () => null
  const FakeDrawer = react.forwardRef<unknown, DrawerProps>(function FakeDrawer(
    { open, onOpenChange, children },
    ref,
  ) {
    react.useImperativeHandle(ref, () => HANDLE)
    return (
      <div>
        <button type="button" onClick={() => onOpenChange?.(true)}>
          Open
        </button>
        {open ? (
          <div role="dialog">
            <button type="button" onClick={() => onOpenChange?.(false)}>
              Done
            </button>
            {children}
          </div>
        ) : null}
      </div>
    )
  })
  return {
    Drawer: Object.assign(FakeDrawer, {
      Content: part,
      Scrollable: part,
      Handle: part,
      Trigger: part,
      Close: part,
      Overlay: part,
    }),
  }
})

const pressBack = async () => {
  await act(async () => {
    history.back()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
const dialog = () => screen.queryByRole('dialog')

describe('@present-day/drawer/back', () => {
  beforeEach(() => {
    history.replaceState(null, '')
  })

  it('carries the parts of Drawer', () => {
    for (const name of [
      'Content',
      'Scrollable',
      'Handle',
      'Trigger',
      'Close',
      'Overlay',
    ] as const)
      expect(Drawer[name]).toBeTypeOf('function')
  })

  it('keeps its own state, and Back closes it', async () => {
    const onOpenChange = vi.fn()
    render(<Drawer onOpenChange={onOpenChange}>Songs</Drawer>)
    const before = history.length
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await settle()
    expect(dialog()).not.toBeNull()
    expect(history.length).toBe(before + 1)

    await pressBack()
    expect(dialog()).toBeNull()
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })

  it('stays controlled: Back only asks to close', async () => {
    const onOpenChange = vi.fn()
    render(
      <Drawer open onOpenChange={onOpenChange}>
        Songs
      </Drawer>,
    )
    await settle()
    await pressBack()
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(dialog()).not.toBeNull()
  })

  it('opens from defaultOpen', async () => {
    render(<Drawer defaultOpen>Songs</Drawer>)
    await settle()
    expect(dialog()).not.toBeNull()
  })

  it('keeps a drawer that cannot be dismissed open on Back', async () => {
    const onOpenChange = vi.fn()
    render(
      <Drawer defaultOpen dismissible={false} onOpenChange={onOpenChange}>
        Songs
      </Drawer>,
    )
    await settle()
    await pressBack()
    expect(dialog()).not.toBeNull()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('leaves history alone with backClose={false}', async () => {
    const before = history.length
    render(
      <Drawer defaultOpen backClose={false}>
        Songs
      </Drawer>,
    )
    await settle()
    expect(history.length).toBe(before)
  })

  it('passes the ref through', () => {
    const ref = React.createRef<DrawerRef>()
    render(<Drawer ref={ref}>Songs</Drawer>)
    expect(ref.current).toBe(HANDLE)
  })

  it('follows dismissible as it changes', async () => {
    const onOpenChange = vi.fn()
    const { rerender } = render(
      <Drawer defaultOpen dismissible={false} onOpenChange={onOpenChange}>
        Songs
      </Drawer>,
    )
    await settle()
    rerender(
      <Drawer defaultOpen dismissible onOpenChange={onOpenChange}>
        Songs
      </Drawer>,
    )
    await pressBack()
    expect(dialog()).toBeNull()
  })
})
