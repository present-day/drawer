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

  it('serves /back from a folder that ships and points at the back build', () => {
    const stub = read('../back/package.json')
    expect(pkg.files).toContain('back')
    expect(stub).toMatchObject({
      main: '../dist/back.js',
      module: '../dist/back.mjs',
      types: '../dist/back.d.ts',
    })
  })

  it('asks for back-stack only as an optional peer', () => {
    expect(pkg.dependencies).not.toHaveProperty('@present-day/back-stack')
    expect(pkg.peerDependencies).toHaveProperty('@present-day/back-stack')
    expect(pkg.peerDependenciesMeta['@present-day/back-stack'].optional).toBe(
      true,
    )
  })

  // The CJS entries `require` the stylesheet, so they are listed. The ESM
  // entries must not be: Turbopack keeps everything a listed entry reaches,
  // which put about 35 KB of unused drawer code in an app's first load (#196).
  // Their styles load from the chunks that render instead (tsup.config.ts).
  it('lists the CJS entries as having side effects, and not the ESM ones', () => {
    expect(pkg.sideEffects).toEqual([
      '*.css',
      './dist/index.js',
      './dist/legacy.js',
      './dist/back.js',
    ])
  })
})
