import { readdir, readFile, writeFile } from 'node:fs/promises'
import { defineConfig } from 'tsup'

// `index`, `legacy` and `back` are public. The others draw chunk boundaries: each
// engine and the code they share get a chunk of their own, and `index` only
// re-exports them, so a bundler drops the v2 engine when an app doesn't use
// `LegacyDrawer`.
const ENTRIES = ['index', 'scroll', 'legacy', 'core', 'back']

export default defineConfig({
  entry: Object.fromEntries(ENTRIES.map((name) => [name, `src/${name}.ts`])),
  format: ['cjs', 'esm'],
  // Shared modules (the body-lock count, the handle) land in one chunk both
  // engines import, so an app using both keeps one copy of that state.
  splitting: true,
  dts: true,
  sourcemap: true,
  clean: true,
  external: ['react', 'react-dom', 'motion', '@present-day/back-stack'],
  loader: {
    // `.css` is handled by tsup's PostCSS plugin as global `css`, which strips CSS module exports.
    '.pcss': 'local-css',
  },
  esbuildOptions(options) {
    options.jsx = 'automatic'
  },
  // esbuild emits index.css next to the JS but does not import it; link it so
  // app bundlers load the styles. index.css holds both engines' styles.
  //
  // In the ESM build the import goes in each chunk that renders, not in the
  // entries. An entry that imports CSS has to be listed in `sideEffects`, or
  // Vite 8 drops the import; once it is listed, Turbopack keeps everything the
  // entry reaches for any import from it (#196). A chunk that renders is only
  // in an app's bundle when the app uses it, and it brings the styles along.
  //
  // Node can't load CSS, so the CJS build, which it reads through `main`, lets
  // that fail; a bundler still finds the `require`.
  async onSuccess() {
    const line = 'import "./index.css";\n'
    let linked = 0
    for (const name of await readdir('dist')) {
      if (!name.endsWith('.mjs')) continue
      const file = `dist/${name}`
      const code = await readFile(file, 'utf8')
      if (!code.includes('react/jsx-runtime')) continue
      if (!name.startsWith('chunk-'))
        throw new Error(`${name} renders: its styles need a chunk to load from`)
      if (!code.startsWith(line)) {
        await writeFile(file, line + code)
        // Each `;` in `mappings` is one generated line.
        const map = JSON.parse(await readFile(`${file}.map`, 'utf8'))
        map.mappings = `;${map.mappings}`
        await writeFile(`${file}.map`, JSON.stringify(map))
      }
      linked++
    }
    if (linked === 0) throw new Error('No chunk loads the stylesheet')

    for (const name of ['index', 'legacy', 'back']) {
      const cjsLine = `try{require("./${name}.css")}catch(e){}`
      const cjsFile = `dist/${name}.js`
      const cjs = await readFile(cjsFile, 'utf8')
      if (!cjs.includes(cjsLine))
        await writeFile(
          cjsFile,
          cjs.replace('"use strict";', `"use strict";${cjsLine}`),
        )
    }
  },
})
