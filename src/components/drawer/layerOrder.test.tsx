import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DrawerHandle } from './DrawerHandle'

describe('the package cascade layer', () => {
  it('is named first in the document once a handle renders, and only once', () => {
    const app = document.createElement('style')
    app.textContent = '@layer utilities { .w-9 { width: 2.25rem } }'
    document.head.prepend(app)

    render(<DrawerHandle />)
    render(<DrawerHandle />)

    const first = document.head.firstElementChild
    expect(first?.textContent).toBe('@layer present-day-drawer;')
    expect(
      document.head.querySelectorAll('#present-day-drawer-layer').length,
    ).toBe(1)
    app.remove()
  })
})
