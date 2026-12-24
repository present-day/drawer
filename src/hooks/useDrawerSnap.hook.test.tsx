import { act, renderHook, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { useDrawerSnap } from './useDrawerSnap'

describe('useDrawerSnap (hook)', () => {
  it('exposes defaultIndex 0 when there are no snap heights', () => {
    const { result } = renderHook(() =>
      useDrawerSnap({
        snapPoints: [],
        viewportHeight: 800,
        topInsetPx: 0,
        defaultSnapPoint: 0.5,
        contentMeasureRef: { current: null },
      }),
    )
    expect(result.current.snapHeights).toEqual([])
    expect(result.current.defaultIndex).toBe(0)
  })

  it('returns null from indexToRawValue for an out-of-range index', () => {
    const { result } = renderHook(() =>
      useDrawerSnap({
        snapPoints: [0.2, 0.4, 0.6],
        viewportHeight: 800,
        topInsetPx: 0,
        contentMeasureRef: { current: null },
      }),
    )
    expect(result.current.indexToRawValue(999)).toBeNull()
  })

  it('finds a snap index for a raw snap point', () => {
    const { result } = renderHook(() =>
      useDrawerSnap({
        snapPoints: [0.25, 0.75],
        viewportHeight: 800,
        topInsetPx: 0,
        contentMeasureRef: { current: null },
      }),
    )
    const idx0 = result.current.resolveSnapToIndex(0.25)
    const idx1 = result.current.resolveSnapToIndex(0.75)
    expect(idx0).toBe(0)
    expect(idx1).toBe(1)
  })

  it("wires ['auto'] to ResizeObserver on the content element", async () => {
    const prevRo = globalThis.ResizeObserver
    const Obs = class {
      _cb: ResizeObserverCallback
      constructor(cb: ResizeObserverCallback) {
        this._cb = cb
      }
      observe() {
        this._cb(
          [{ contentRect: { height: 200 } } as unknown as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        )
      }
      unobserve(): void {}
      disconnect(): void {}
    }
    globalThis.ResizeObserver = Obs

    const el = document.createElement('div')
    const child = document.createElement('div')
    child.style.height = '200px'
    // JSDOM: layout height is 0 without explicit getters
    Object.defineProperty(child, 'offsetHeight', {
      configurable: true,
      get: () => 200,
    })
    el.appendChild(child)
    document.body.appendChild(el)
    try {
      const ref = createRef<HTMLDivElement | null>()
      ref.current = el

      const { result } = renderHook(() =>
        useDrawerSnap({
          snapPoints: ['auto'],
          viewportHeight: 800,
          topInsetPx: 0,
          contentMeasureRef: ref,
        }),
      )

      await waitFor(() => {
        expect(result.current.snapHeights[0]).toBeGreaterThan(0)
      })
    } finally {
      el.remove()
      globalThis.ResizeObserver = prevRo
    }
  })

  it('measures again once an animation that kept overflow out has ended', async () => {
    class FakeEffect {
      getTiming = () => ({ iterations: 1 })
      getKeyframes = () => [{ transform: 'scale(2)' }]
    }
    vi.stubGlobal('KeyframeEffect', FakeEffect)
    let finish: () => void = () => {}
    const finished = new Promise<void>((resolve) => {
      finish = resolve
    })
    let running = [{ playState: 'running', effect: new FakeEffect(), finished }]
    const el = document.createElement('div')
    const child = document.createElement('div')
    Object.defineProperty(child, 'offsetHeight', { value: 100 })
    Object.defineProperty(child, 'clientHeight', { value: 100 })
    Object.defineProperty(child, 'scrollHeight', { value: 180 })
    child.getAnimations = () => running as unknown as Animation[]
    el.append(child)
    document.body.append(el)
    try {
      const { result } = renderHook(() =>
        useDrawerSnap({
          snapPoints: ['auto'],
          viewportHeight: 800,
          topInsetPx: 0,
          contentMeasureRef: { current: el },
        }),
      )
      await waitFor(() => expect(result.current.snapHeights[0]).toBe(100))
      // Past the frame a mutation or resize would have measured in.
      await act(() => new Promise((r) => setTimeout(r, 50)))
      running = []
      finish()
      await waitFor(() => expect(result.current.snapHeights[0]).toBe(180))
    } finally {
      el.remove()
      vi.unstubAllGlobals()
    }
  })

  it('defaultIndex is the last snap when defaultSnapPoint is omitted', () => {
    const { result } = renderHook(() =>
      useDrawerSnap({
        snapPoints: [0.1, 0.3, 0.5],
        viewportHeight: 800,
        topInsetPx: 0,
        contentMeasureRef: { current: null },
      }),
    )
    const n = result.current.snapHeights.length
    expect(n).toBeGreaterThan(1)
    expect(result.current.defaultIndex).toBe(n - 1)
  })

  it("does not start ResizeObserver when the measure ref is null (['auto'])", () => {
    const { result } = renderHook(() =>
      useDrawerSnap({
        snapPoints: ['auto'],
        viewportHeight: 800,
        topInsetPx: 0,
        contentMeasureRef: { current: null },
      }),
    )
    expect(result.current.snapHeights.length).toBe(1)
  })

  // Regression: when the drawer mounts closed (open=false → true), the
  // measure element does not exist on the first effect pass. The hook must
  // re-bind observers once the element attaches; otherwise AUTO stays stuck
  // on the fallback height forever and async content cannot grow the sheet.
  it('rebinds AUTO measurement when measureAttachGeneration changes after a null ref', async () => {
    const prevRo = globalThis.ResizeObserver
    const Obs = class {
      _cb: ResizeObserverCallback
      constructor(cb: ResizeObserverCallback) {
        this._cb = cb
      }
      observe() {
        this._cb(
          [{ contentRect: { height: 320 } } as unknown as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        )
      }
      unobserve(): void {}
      disconnect(): void {}
    }
    globalThis.ResizeObserver = Obs

    try {
      const ref = createRef<HTMLDivElement | null>()

      const el = document.createElement('div')
      Object.defineProperty(el, 'scrollHeight', {
        configurable: true,
        value: 320,
      })
      Object.defineProperty(el, 'offsetHeight', {
        configurable: true,
        value: 320,
      })

      const { result, rerender } = renderHook(
        ({ gen }: { gen: number }) =>
          useDrawerSnap({
            snapPoints: ['auto'],
            viewportHeight: 800,
            topInsetPx: 0,
            contentMeasureRef: ref,
            measureAttachGeneration: gen,
          }),
        { initialProps: { gen: 0 } },
      )

      expect(result.current.snapHeights[0]).toBeLessThan(320)

      ref.current = el
      rerender({ gen: 1 })

      await waitFor(() => {
        expect(result.current.snapHeights[0]).toBe(320)
      })
    } finally {
      globalThis.ResizeObserver = prevRo
    }
  })

  // Regression: clearing a search query can unmount results for a frame. The
  // transient 0 measurement must not collapse the AUTO stop to 0 — a 0-height
  // open drawer reads as "the drawer closed itself".
  it('keeps the last positive AUTO measurement when content transiently measures 0', async () => {
    const prevRo = globalThis.ResizeObserver
    const Obs = class {
      _cb: ResizeObserverCallback
      constructor(cb: ResizeObserverCallback) {
        this._cb = cb
      }
      observe() {
        this._cb([], this as unknown as ResizeObserver)
      }
      unobserve(): void {}
      disconnect(): void {}
    }
    globalThis.ResizeObserver = Obs

    let contentHeight = 320
    const el = document.createElement('div')
    const child = document.createElement('div')
    Object.defineProperty(child, 'offsetHeight', {
      configurable: true,
      get: () => contentHeight,
    })
    el.appendChild(child)
    document.body.appendChild(el)

    try {
      const ref = createRef<HTMLDivElement | null>()
      ref.current = el

      const { result, rerender } = renderHook(
        ({ gen }: { gen: number }) =>
          useDrawerSnap({
            snapPoints: ['auto'],
            viewportHeight: 800,
            topInsetPx: 0,
            contentMeasureRef: ref,
            measureAttachGeneration: gen,
          }),
        { initialProps: { gen: 0 } },
      )

      await waitFor(() => {
        expect(result.current.snapHeights[0]).toBe(320)
      })

      contentHeight = 0
      rerender({ gen: 1 })

      // Give the re-bound observers a couple frames to (re)measure.
      await new Promise((r) => setTimeout(r, 100))
      expect(result.current.snapHeights[0]).toBe(320)
    } finally {
      el.remove()
      globalThis.ResizeObserver = prevRo
    }
  })
})
