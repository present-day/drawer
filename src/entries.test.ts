import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import * as core from './core'
import * as root from './index'
import * as legacy from './legacy'

describe('build entries', () => {
  it('keeps every v2 export on the root', () => {
    expect(root.LegacyDrawer).toBe(legacy.LegacyDrawer)
    expect(root.LegacyDrawerContent).toBe(legacy.LegacyDrawerContent)
    expect(root.LegacyDrawerScrollable).toBe(legacy.LegacyDrawerScrollable)
    expect(root.useDrawerContext).toBe(legacy.useDrawerContext)
    expect(root.useDrawerDrag).toBe(legacy.useDrawerDrag)
  })

  it('shares the body-lock state between engines', () => {
    expect(root.lockBody).toBe(core.lockBody)
    expect(root.getLockCount).toBe(core.getLockCount)
  })
})

describe('package resolution', () => {
  const read = (path: string) =>
    JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
  const pkg = read('../package.json')

  // With an `exports` map, Node picks the ESM build, whose
  // `import "./index.css"` it can't load, and an app's Vitest fails on every
  // test that imports the drawer. Through `main` it gets the CJS build.
  it('has Node load the root through main, not an exports map', () => {
    expect(pkg.exports).toBeUndefined()
    expect(pkg.main).toBe('dist/index.js')
  })

  it('serves /legacy from a folder that ships and points at the legacy build', () => {
    const stub = read('../legacy/package.json')
    expect(pkg.files).toContain('legacy')
    expect(stub).toMatchObject({
      main: '../dist/legacy.js',
      module: '../dist/legacy.mjs',
      types: '../dist/legacy.d.ts',
    })
  })

  // Each entry starts with `import "./<entry>.css"`. If the entry itself is
  // listed as side-effect free, Vite 8 (Rolldown) drops that import and the
  // app ships without the drawer's CSS. Dropping `sideEffects` altogether
  // would fix the CSS but pull the v2 engine and motion into every root bundle.
  it('keeps the entries that import CSS marked as having side effects', () => {
    expect(pkg.sideEffects).toEqual(
      expect.arrayContaining(['*.css', './dist/index.*', './dist/legacy.*']),
    )
  })
})
