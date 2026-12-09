/**
 * Records the iOS Simulator running the "Footer + long list (loop)" story and
 * fails if any frame shows the sheet's list, row photos or footer unpainted.
 * WebKit's paint bugs during sheet animations don't reproduce in Playwright,
 * so this drives a real Simulator. macOS only; needs Xcode.
 *
 *   bun run storybook              # in another terminal
 *   bun run test:paint:ios         # all variants
 *   bun run test:paint:ios -- "dismissible:!false;photos:!true"
 *
 * Env: STORYBOOK_URL (default http://localhost:6006), PAINT_SECONDS (12),
 * PAINT_OUT (where recordings and frames go; default a temp folder, which
 * keeps only the variants that failed).
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { analyzeFrames } from './analyze'

const VARIANTS = [
  'footer:sibling;snaps:auto',
  'footer:sticky;snaps:half-full',
  'dismissible:!false',
  'photos:!true',
  'dismissible:!false;photos:!true',
  'footer:sticky;dismissible:!false;photos:!true;surface:blur',
  'snaps:half-full;dismissible:!false;photos:!true',
]

const base = process.env.STORYBOOK_URL ?? 'http://localhost:6006'
const seconds = Number(process.env.PAINT_SECONDS ?? 12)
const keepAll = !!process.env.PAINT_OUT
const out = process.env.PAINT_OUT ?? mkdtempSync(join(tmpdir(), 'paint-check-'))
const variants = process.argv.slice(2).length ? process.argv.slice(2) : VARIANTS

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function run(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stderr || r.stdout}`)
  }
  return r.stdout
}

function bootedDevice(): string {
  const list = JSON.parse(
    run('xcrun', ['simctl', 'list', 'devices', 'available', '-j']),
  ) as {
    devices: Record<string, { udid: string; name: string; state: string }[]>
  }
  const phones = Object.values(list.devices)
    .flat()
    .filter((d) => d.name.startsWith('iPhone'))
  const booted = phones.find((d) => d.state === 'Booted')
  if (booted) return booted.udid
  const phone = phones.at(-1)
  if (!phone) throw new Error('No iPhone simulator is installed.')
  console.log(`Booting ${phone.name}…`)
  run('xcrun', ['simctl', 'boot', phone.udid])
  run('xcrun', ['simctl', 'bootstatus', phone.udid, '-b'])
  return phone.udid
}

async function record(udid: string, file: string) {
  const rec = spawn(
    'xcrun',
    ['simctl', 'io', udid, 'recordVideo', '--codec', 'h264', '--force', file],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )
  let stderr = ''
  rec.stderr.on('data', (d) => {
    stderr += d
  })
  // Listening from the start, so a recorder that dies early is seen.
  const exited = new Promise<number | null>((r) => rec.once('exit', r))
  const early = await Promise.race([
    exited.then(() => true),
    sleep(seconds * 1000).then(() => false),
  ])
  if (early) throw new Error(`simctl recordVideo stopped early:\n${stderr}`)
  rec.kill('SIGINT')
  if ((await exited) !== 0)
    throw new Error(`simctl recordVideo failed:\n${stderr}`)
}

async function main() {
  if (process.platform !== 'darwin')
    throw new Error('test:paint:ios runs on macOS only.')
  const res = await fetch(`${base}/iframe.html`).catch(() => null)
  if (!res?.ok)
    throw new Error(
      `Storybook isn't reachable at ${base}; start it with \`bun run storybook\`.`,
    )
  const udid = bootedDevice()
  const extractor = join(import.meta.dir, 'frames.swift')
  let failed = 0
  for (const [i, args] of variants.entries()) {
    const url = `${base}/iframe.html?id=drawer--footer-loop&viewMode=story&args=${args}`
    run('xcrun', ['simctl', 'openurl', udid, url])
    // Load, then let the loop run a cycle before recording.
    await sleep(i === 0 ? 15000 : 6000)
    const name = `variant-${i + 1}`
    const video = join(out, `${name}.mov`)
    const frames = join(out, name)
    mkdirSync(frames, { recursive: true })
    await record(udid, video)
    run('swift', [extractor, video, frames, '402'])
    const results = analyzeFrames(frames)
    const bad = results.filter((f) => f.issues.length > 0)
    const sheetFrames = results.filter((f) => f.top !== null).length
    console.log(
      `${bad.length ? 'FAIL' : 'ok  '} ${args}: ${results.length} frames, ${sheetFrames} with the sheet, ${bad.length} unpainted`,
    )
    for (const f of bad.slice(0, 5))
      console.log(`       ${join(frames, f.file)}: ${f.issues.join('; ')}`)
    if (sheetFrames === 0)
      console.log('       no frame showed the sheet: is the story loading?')
    const ok = !bad.length && sheetFrames > 0
    if (!ok) failed++
    else if (!keepAll) {
      rmSync(video, { force: true })
      rmSync(frames, { recursive: true, force: true })
    }
  }
  if (failed || keepAll) console.log(`\nRecordings and frames: ${out}`)
  else rmSync(out, { recursive: true, force: true })
  if (failed) process.exit(1)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
