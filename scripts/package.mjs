import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

// Checks the tarball npm would publish, so build first. publint reads
// package.json for mistakes; are-the-types-wrong resolves every entry point
// the way Node and bundlers would, and checks its types match its code.
const ARE_THE_TYPES_WRONG = []

const dir = mkdtempSync(path.join(tmpdir(), 'package-'))
const run = (command, ...args) =>
  execFileSync(command, args, { stdio: 'inherit' })
try {
  run('npm', 'pack', '--ignore-scripts', '--pack-destination', dir)
  const tarball = path.join(dir, readdirSync(dir)[0])
  run('publint', tarball)
  run('attw', tarball, ...ARE_THE_TYPES_WRONG)
} catch {
  process.exitCode = 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
