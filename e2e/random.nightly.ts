import { expect, type Page, test } from '@playwright/test'
import { atRest, finding, finger, random, randomSeeds } from './helpers'

const QUERIES = [
  '',
  'snaps',
  'snaps&long',
  'snaps&pinned',
  'snaps&modeless',
  'snaps&modeless&long',
  'stack',
  'stack&snaps',
  'pinned&long',
]
const STOPS = [0.3, 0.6, 0.9]

const press = (page: Page, name: string) =>
  page.evaluate((name) => {
    for (const button of document.querySelectorAll('button'))
      if (button.textContent === name) return button.click()
  }, name)

/** Opens and closes from the page, each `gaps` ms after the last. */
const toggle = (page: Page, open: boolean, gaps: number[]) =>
  page.evaluate(
    async ([open, gaps]) => {
      let next = open
      for (const gap of gaps) {
        const name = next ? 'Open' : 'Close from page'
        for (const button of document.querySelectorAll('button'))
          if (button.textContent === name) button.click()
        next = !next
        await new Promise((resolve) => setTimeout(resolve, gap))
      }
    },
    [open, gaps] as const,
  )

const read = (page: Page) =>
  page.evaluate(() => {
    const dialogs = [...document.querySelectorAll('[role=dialog]')].map(
      (el) => {
        const title = el.getAttribute('aria-labelledby')
        return {
          name: title && document.getElementById(title)?.textContent,
          top: el.getBoundingClientRect().top,
        }
      },
    )
    // A modeless drag can scroll the page, so probe the part of it on screen.
    const { left, top } = document
      .querySelector('.page')
      ?.getBoundingClientRect() ?? { left: 0, top: 0 }
    const probe = document.elementFromPoint(left + 5, Math.max(top, 0) + 5)
    return {
      dialogs,
      height: innerHeight,
      width: innerWidth,
      snap: document.querySelector('[data-testid=snap]')?.textContent,
      backdrops: document.querySelectorAll('[data-scroll-drawer-backdrop]')
        .length,
      roots: document.querySelectorAll('[data-scroll-drawer-root]').length,
      locked: getComputedStyle(document.body).overflow === 'hidden',
      reachable: !!probe?.closest('.page'),
    }
  })

type State = Awaited<ReturnType<typeof read>>

/** What is wrong with a drawer at rest, if anything. */
function wrong(state: State, query: string, expected: boolean | null) {
  const songs = state.dialogs.find(({ name }) => name === 'Songs')
  if (expected === true && !songs) return 'closed, though Open came last'
  if (expected === false && songs) return 'open, though Close came last'
  if (state.dialogs.length === 0) {
    if (state.backdrops) return 'closed, but a backdrop is left'
    if (state.roots) return 'closed, but its root is left'
    if (state.locked) return 'closed, but the page is still locked'
    if (!state.reachable) return 'closed, but the page is still covered'
    return null
  }
  if (state.dialogs.some(({ top }) => top > state.height - 20))
    return 'open, but off screen'
  if (!songs || state.dialogs.length > 1 || !query.includes('snaps'))
    return null
  const covered = (state.height - songs.top) / (state.height - 96)
  if (!STOPS.some((stop) => Math.abs(stop - covered) < 0.02))
    return `resting between stops, at ${covered.toFixed(2)}`
  if (Math.abs(Number(state.snap) - covered) > 0.02)
    return `resting at ${covered.toFixed(2)}, but reported ${state.snap}`
  return null
}

for (const seed of randomSeeds()) {
  test(`random use, seed ${seed}`, async ({ page }, { project }) => {
    const { below, pick } = random(seed)
    const query = pick(QUERIES)
    const touch = project.name === 'touch'
    const log: string[] = []
    let expected: boolean | null = null
    const found = await finding(async () => {
      await page.goto(`/?${query}`)

      const steps = 4 + below(6)
      for (let step = 0; step < steps; step++) {
        const { dialogs, height, width } = await read(page)
        const top = dialogs[dialogs.length - 1]?.top
        const kind = top === undefined ? 0 : below(10)
        if (top === undefined || kind === 0) {
          log.push('Open')
          await press(page, 'Open')
          // While a swipe is still dismissing it the app has it as open, so
          // Open changes nothing and the swipe may yet close it.
          if (top === undefined || expected !== null) expected = true
        } else if (kind === 1) {
          log.push('Close')
          await press(page, 'Close from page')
          expected = false
        } else if (kind === 2) {
          const open = !dialogs.some(({ name }) => name === 'Songs')
          const gaps = Array.from({ length: 2 + below(6) }, () =>
            pick([0, 8, 20, 40, 80, 150, 250, 400]),
          )
          log.push(
            `${open ? 'Open' : 'Close'} and back every ${gaps.join('/')}`,
          )
          await toggle(page, open, gaps)
          expected = open === (gaps.length % 2 === 1)
        } else if (kind === 3 && query.includes('stack')) {
          log.push('Open second')
          await press(page, 'Open second')
        } else if (kind === 4 && !touch) {
          log.push('Escape')
          await page.keyboard.press('Escape')
          expected = null
        } else if (kind === 5 && !touch) {
          const by = pick([-600, -200, 200, 600])
          log.push(`wheel ${by}`)
          await page.mouse.move(width / 2, Math.min(height - 20, top + 40))
          await page.mouse.wheel(0, by)
          expected = null
        } else if (kind === 6 && !touch) {
          log.push('click outside')
          await page.mouse.click(width - 80, 60)
          expected = null
        } else {
          const by = pick([-400, -150, -60, 60, 150, 400])
          const moves = 1 + below(8)
          const closes = below(4) === 0
          const from = {
            x: width / 2,
            y: Math.min(height - 15, Math.max(5, top + 20)),
          }
          const to = {
            x: from.x,
            y: Math.min(height - 2, Math.max(2, from.y + by)),
          }
          log.push(`drag ${by} in ${moves}${closes ? ', Close held' : ''}`)
          expected = closes ? false : null
          if (touch) {
            const touching = await finger(page)
            await touching.down(from)
            await touching.move(to, moves)
            if (closes) await press(page, 'Close from page')
            await touching.up()
          } else {
            await page.mouse.move(from.x, from.y)
            await page.mouse.down()
            await page.mouse.move(to.x, to.y, { steps: moves })
            if (closes) await press(page, 'Close from page')
            await page.mouse.up()
          }
        }
        const gap = pick([0, 20, 60, 120, 250, 600])
        log.push(`${gap}ms`)
        await page.waitForTimeout(gap)
      }

      return atRest(page, async () => wrong(await read(page), query, expected))
    })
    expect(
      found,
      `random use failed: seed ${seed} in ${project.name} (?${query}) ended ${found}: ${log.join(', ')}`,
    ).toBeNull()
  })
}
