import { cleanup, configure } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll } from 'vitest'

import { forceUnlock, initTailwindMerge } from '../utils'
import { resetVisualViewportForTests, testVisualViewport } from './vv-mock'

// `bun run test:strict` runs every test as React's StrictMode would in development.
if (process.env.REACT_STRICT) configure({ reactStrictMode: true })

beforeAll(async () => {
  await initTailwindMerge()
})

Object.defineProperty(window, 'visualViewport', {
  configurable: true,
  value: testVisualViewport,
})
Object.defineProperty(window, 'innerHeight', {
  configurable: true,
  value: 900,
})

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
}

if (typeof Element.prototype.setPointerCapture !== 'function') {
  Element.prototype.setPointerCapture = function setPointerCapture() {}
}
if (typeof Element.prototype.releasePointerCapture !== 'function') {
  Element.prototype.releasePointerCapture = function releasePointerCapture() {}
}

if (typeof globalThis.Touch === 'undefined') {
  globalThis.Touch = class PolyTouch {
    clientX: number
    clientY: number
    identifier: number
    target: EventTarget
    constructor(init: {
      clientX: number
      clientY: number
      identifier: number
      target: EventTarget
    }) {
      this.clientX = init.clientX
      this.clientY = init.clientY
      this.identifier = init.identifier
      this.target = init.target
    }
  } as unknown as typeof Touch
}

// Web Animations marks a canceled animation's `finished` rejection as handled,
// so browsers never report it. happy-dom (>= 20.13) rejects without doing so,
// and Motion cancels animations it never awaits: every drawer close turned
// into an unhandled AbortError and failed the run with all tests green. Mark
// it handled before canceling — the same promise still rejects for anyone
// awaiting it, exactly as in a browser.
if (typeof globalThis.Animation === 'function') {
  const cancel = Animation.prototype.cancel
  Animation.prototype.cancel = function cancelLikeABrowser(this: Animation) {
    this.finished?.catch(() => {})
    return cancel.call(this)
  }

  // Browsers call an `onfinish` handler with the animation as `this`. happy-dom
  // calls it bare, and Motion 15's handler reads `this.track`. The accessor is
  // on the parent because happy-dom's global `Animation` is a subclass.
  const base = Object.getPrototypeOf(Animation.prototype)
  const onfinish = Object.getOwnPropertyDescriptor(base, 'onfinish')
  if (onfinish?.set) {
    const { set } = onfinish
    Object.defineProperty(Animation.prototype, 'onfinish', {
      ...onfinish,
      set(this: Animation, handler: Animation['onfinish']) {
        set.call(this, handler?.bind(this) ?? null)
      },
    })
  }
}

afterEach(() => {
  cleanup()
  forceUnlock()
  resetVisualViewportForTests()
  document.body.removeAttribute('style')
  document.documentElement.removeAttribute('style')
})
