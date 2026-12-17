import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'

type Point = { x: number; y: number }

export async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(
    violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target.join(' ')),
    })),
  ).toEqual([])
}

export async function centerOf(locator: Locator): Promise<Point> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element has no box')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** A finger on the screen, through Chromium's real input pipeline. */
export async function finger(page: Page) {
  const client = await page.context().newCDPSession(page)
  const send = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    touchPoints: Point[],
  ) => client.send('Input.dispatchTouchEvent', { type, touchPoints })
  let at: Point = { x: 0, y: 0 }
  return {
    async down(point: Point) {
      at = point
      await send('touchStart', [point])
    },
    async move(to: Point, steps = 10) {
      const from = at
      for (let i = 1; i <= steps; i++) {
        at = {
          x: from.x + ((to.x - from.x) * i) / steps,
          y: from.y + ((to.y - from.y) * i) / steps,
        }
        await send('touchMove', [at])
        await page.waitForTimeout(16)
      }
    },
    async up() {
      await send('touchEnd', [])
    },
  }
}

export async function swipe(page: Page, from: Point, to: Point, steps = 10) {
  const touch = await finger(page)
  await touch.down(from)
  await touch.move(to, steps)
  await touch.up()
}

/** Resolves once the element has not moved or scrolled for 10 frames. */
export async function settled(locator: Locator) {
  await locator.evaluate(
    (el) =>
      new Promise<void>((resolve) => {
        let last = ''
        let same = 0
        const tick = () => {
          const { x, y } = el.getBoundingClientRect()
          const now = [el.scrollLeft, el.scrollTop, x, y].join()
          same = now === last ? same + 1 : 0
          last = now
          if (same >= 10) resolve()
          else requestAnimationFrame(tick)
        }
        tick()
      }),
  )
}

/** Fails if any of the element's box lies outside the viewport. */
export async function expectOnScreen(locator: Locator) {
  const box = await locator.evaluate((el) => {
    const { left, top, right, bottom } = el.getBoundingClientRect()
    return { left, top, right, bottom, w: innerWidth, h: innerHeight }
  })
  expect(box.left).toBeGreaterThanOrEqual(-1)
  expect(box.top).toBeGreaterThanOrEqual(-1)
  expect(box.right).toBeLessThanOrEqual(box.w + 1)
  expect(box.bottom).toBeLessThanOrEqual(box.h + 1)
}
