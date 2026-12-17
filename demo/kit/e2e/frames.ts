import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { type Browser, chromium, devices, type Page } from '@playwright/test'
import { centerOf, settled, swipe } from '../../../e2e/helpers'

// Plays each gesture in Chromium with the CPU slowed 4x and prints, per
// gesture, the main-thread work in a frame, the time between frames, and any
// layout shift. The first argument is the app's folder, so the same script
// measures two versions. FRAMES_TRACES names a folder to keep the traces in.
const app = path.resolve(process.argv[2] ?? path.join(__dirname, '..'))
const runs = Number(process.env.FRAMES_RUNS ?? 5)
const traces = process.env.FRAMES_TRACES
const port = 4174
const url = `http://127.0.0.1:${port}/`

type TraceEvent = {
  name: string
  ph: string
  ts: number
  dur?: number
  pid: number
  tid: number
  args?: { name?: string }
}

const sheet = '[data-scroll-drawer-sheet]'
const openMessage = async (page: Page) => {
  await page.locator('.open').first().tap()
  await page.locator(sheet).waitFor()
  await settled(page.locator(sheet))
}
const at = (page: Page, selector: string) =>
  centerOf(page.locator(selector).first())

const gestures: Record<
  string,
  {
    before?: (page: Page) => Promise<void>
    play: (page: Page) => Promise<void>
  }
> = {
  'swipe a row open': {
    play: async (page) => {
      const { x, y } = await at(page, '.inbox li:nth-child(4)')
      await swipe(page, { x: x + 80, y }, { x: x - 80, y }, 20)
      await page.waitForTimeout(500)
    },
  },
  'scroll the inbox': {
    play: async (page) => {
      const { x, y } = await at(page, '.inbox')
      await swipe(page, { x, y: y + 250 }, { x, y: y - 250 }, 20)
      await page.waitForTimeout(500)
    },
  },
  'open a message': {
    play: async (page) => {
      await page.locator('.open').first().tap()
      await page.waitForTimeout(800)
    },
  },
  'drag the drawer up': {
    before: openMessage,
    play: async (page) => {
      const { x, y } = await at(page, '[data-drawer-handle]')
      await swipe(page, { x, y }, { x, y: y - 300 }, 20)
      await page.waitForTimeout(500)
    },
  },
  'scroll a message': {
    before: openMessage,
    play: async (page) => {
      const { x } = await at(page, '.message')
      const y = (page.viewportSize()?.height ?? 0) - 60
      await swipe(page, { x, y }, { x, y: y - 250 }, 20)
      await page.waitForTimeout(500)
    },
  },
  'swipe a photo': {
    before: openMessage,
    play: async (page) => {
      const { x, y } = await at(page, '.photos [data-orientation]')
      await swipe(page, { x: x + 130, y }, { x: x - 130, y }, 20)
      await page.waitForTimeout(500)
    },
  },
}

const p95 = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length * 0.95)] ?? 0

/** Main-thread milliseconds spent in each frame. */
function workPerFrame(events: TraceEvent[]): number[] {
  const start = events.find((e) => e.name === 'gesture')?.ts ?? 0
  const frames = events.filter(
    (e) => e.name === 'AnimationFrame' && e.ph === 'b' && e.ts >= start,
  )
  const main = frames[0]
  if (!main) return []
  const tasks = events.filter(
    (e) =>
      e.ph === 'X' &&
      e.pid === main.pid &&
      e.tid === main.tid &&
      e.name === 'RunTask',
  )
  const starts = frames.map((e) => e.ts).sort((a, b) => a - b)
  return starts.slice(0, -1).map((start, i) => {
    const end = starts[i + 1] as number
    return (
      tasks
        .filter((t) => t.ts >= start && t.ts < end)
        .reduce((sum, t) => sum + (t.dur ?? 0), 0) / 1000
    )
  })
}

type Log = { shifts: number; intervals: number[]; on: boolean }

async function measure(browser: Browser, name: string, run: number) {
  const gesture = gestures[name]
  if (!gesture) throw new Error(`Unknown gesture ${name}`)
  const context = await browser.newContext(devices['Pixel 7'])
  const page = await context.newPage()
  await page.goto(url)
  const client = await context.newCDPSession(page)
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await gesture.before?.(page)
  await page.evaluate(() => {
    const log = { shifts: 0, intervals: [] as number[], on: true }
    Object.assign(window, { log })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        log.shifts += (entry as unknown as { value: number }).value
    }).observe({ type: 'layout-shift' })
    let last = performance.now()
    const tick = (now: number) => {
      log.intervals.push(now - last)
      last = now
      if (log.on) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await browser.startTracing(page, {
    categories: [
      'toplevel',
      'devtools.timeline',
      'disabled-by-default-devtools.timeline',
      'blink.user_timing',
    ],
  })
  // Starting a trace is itself work, so let it pass before the gesture.
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    const { log } = window as unknown as { log: Log }
    log.shifts = 0
    log.intervals = []
    performance.mark('gesture')
  })
  await gesture.play(page)
  const { shifts, intervals } = await page.evaluate(() => {
    const { log } = window as unknown as { log: Log }
    log.on = false
    return { ...log }
  })
  const trace = await browser.stopTracing()
  if (traces)
    writeFileSync(
      path.join(traces, `${name.replace(/ /g, '-')}-${run}.json`),
      trace,
    )
  await context.close()
  const { traceEvents } = JSON.parse(trace.toString())
  return { work: workPerFrame(traceEvents), intervals, shifts }
}

async function main() {
  if (
    await fetch(url).then(
      () => true,
      () => false,
    )
  )
    throw new Error(`Something is already running on port ${port}`)
  if (traces) mkdirSync(traces, { recursive: true })
  const server = spawn(
    'npx',
    [
      'vite',
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      `${port}`,
      '--strictPort',
    ],
    { cwd: app, stdio: 'ignore', detached: true },
  )
  let browser: Browser | undefined
  try {
    for (let i = 0; ; i++) {
      // With --strictPort, it exits if something else has the port.
      if (server.exitCode !== null)
        throw new Error(`The app could not start; is port ${port} free?`)
      if (
        await fetch(url).then(
          (r) => r.ok,
          () => false,
        )
      )
        break
      if (i > 50) throw new Error('The app did not start; build it first')
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    browser = await chromium.launch()
    for (const name of Object.keys(gestures)) {
      const all = []
      for (let run = 0; run < runs; run++)
        all.push(await measure(browser, name, run))
      const work = all.flatMap((m) => m.work)
      console.log(
        JSON.stringify({
          gesture: name,
          frames: work.length,
          workP95: Number(p95(work).toFixed(1)),
          workMax: Number(Math.max(...work).toFixed(1)),
          intervalP95: Number(p95(all.flatMap((m) => m.intervals)).toFixed(1)),
          shift: Math.max(...all.map((m) => m.shifts)),
        }),
      )
    }
  } finally {
    if (server.pid && server.exitCode === null) process.kill(-server.pid)
    await browser?.close()
  }
}

main()
