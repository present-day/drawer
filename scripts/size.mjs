import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'

// Gzipped bytes an app ships for each import, peer dependencies left out. Each
// budget is the size when it was last set plus 10%. If a change is worth more,
// raise the number in the same pull request.
const BUDGETS = [
  {
    code: "import { Drawer } from './dist/index.mjs'; console.log(Drawer)",
    js: 27892,
    css: 322,
  },
  {
    code: "import { LegacyDrawer } from './dist/legacy.mjs'; console.log(LegacyDrawer)",
    js: 17541,
    css: 322,
  },
  {
    code: "import { Drawer } from './dist/back.mjs'; console.log(Drawer)",
    js: 28384,
    css: 322,
  },
]

let over = false
for (const { code, js, css = 0 } of BUDGETS) {
  const { outputFiles } = await build({
    stdin: { contents: code, resolveDir: path.join(import.meta.dirname, '..') },
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    outdir: '/',
    external: [
      'react',
      'react-dom',
      'motion',
      'motion/*',
      'tailwind-merge',
      '@present-day/back-stack',
    ],
  })
  // Only `/back` may need the optional peer; anything else that reaches it
  // breaks apps that haven't installed it.
  if (
    !code.includes('back.mjs') &&
    outputFiles.some((file) => file.text.includes('@present-day/back-stack'))
  ) {
    over = true
    console.log(`OVER  imports @present-day/back-stack: ${code}`)
  }
  const size = (extension) =>
    outputFiles
      .filter((file) => file.path.endsWith(extension))
      .reduce((sum, file) => sum + gzipSync(file.contents).length, 0)
  for (const [extension, budget] of [
    ['.js', js],
    ['.css', css],
  ]) {
    const actual = size(extension)
    if (!actual && !budget) continue
    if (actual > budget) over = true
    console.log(
      `${actual > budget ? 'OVER' : 'ok'}  ${actual} of ${budget} bytes of ${extension}: ${code}`,
    )
  }
}
if (over) process.exitCode = 1
