import { expect, type Page, test } from '@playwright/test'
import {
  centerOf,
  expectNoAxeViolations,
  expectOnScreen,
  finger,
  settled,
  swipe,
} from '../../../e2e/helpers'

const row = (page: Page, n: number) => page.locator('.inbox li').nth(n - 1)
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const inbox = (page: Page) => page.locator('.inbox .sa-viewport')
const message = (page: Page) => page.locator('.message .sa-viewport')
const sheet = (page: Page) => page.locator('[data-scroll-drawer-sheet]')
const photos = (page: Page) => page.locator('.photos [data-orientation]')
const carousel = (page: Page) => page.locator('[data-active-slide]')

const where = (page: Page) =>
  page.evaluate(() => {
    const el = (selector: string) => document.querySelector(selector)
    return {
      sheet: Math.round(
        el('[data-scroll-drawer-sheet]')?.getBoundingClientRect().top ?? -1,
      ),
      message: Math.round(el('.message .sa-viewport')?.scrollTop ?? -1),
      photo: Math.round(el('.photos [data-orientation]')?.scrollLeft ?? -1),
      inbox: Math.round(el('.inbox .sa-viewport')?.scrollTop ?? -1),
    }
  })

const felt = (page: Page) =>
  page.evaluate(() => (window as unknown as { felt: number[][] }).felt)

async function rest(page: Page) {
  await settled(sheet(page))
  await settled(message(page))
  await settled(photos(page))
}

async function open(page: Page) {
  await page.locator('.open').first().click()
  await expect(sheet(page)).toBeVisible()
  await rest(page)
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const log: unknown[] = []
    Object.assign(window, { felt: log })
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (pattern: unknown) => log.push(pattern) > 0,
    })
  })
  await page.goto('/')
})

test.describe('by touch', () => {
  test.skip(({ isMobile }) => !isMobile)

  test('a row swipe reveals without scrolling the list', async ({ page }) => {
    const { x, y } = await centerOf(row(page, 4))
    await swipe(page, { x: x + 70, y }, { x: x - 70, y: y + 12 })
    await expect(row(page, 4)).toHaveAttribute('data-reveal-position', 'right')
    expect((await where(page)).inbox).toBe(0)
    expect(await felt(page)).toEqual([[20]])
    await button(page, 'Delete Dev 4').tap()
    await expect(page.locator('output')).toHaveText('Deleted Dev 4')
    expect(await felt(page)).toEqual([[20], [30]])
  })

  test('a vertical swipe on a row scrolls the list only', async ({ page }) => {
    const { x, y } = await centerOf(row(page, 7))
    await swipe(page, { x, y }, { x: x + 12, y: y - 250 })
    await settled(inbox(page))
    expect((await where(page)).inbox).toBeGreaterThan(150)
    await expect(page.locator('li[data-reveal-position="center"]')).toHaveCount(
      30,
    )
  })

  test('a swipe on the photos turns them and nothing else', async ({
    page,
  }) => {
    await open(page)
    const before = await where(page)
    const { x, y } = await centerOf(photos(page))
    await swipe(page, { x: x + 120, y }, { x: x - 120, y: y + 15 })
    await rest(page)
    await expect(carousel(page)).toHaveAttribute('data-active-slide', '1')
    expect({ ...(await where(page)), photo: 0 }).toEqual(before)
  })

  test('a vertical swipe on the photos scrolls the message', async ({
    page,
  }) => {
    await open(page)
    const before = await where(page)
    const { x, y } = await centerOf(photos(page))
    await swipe(page, { x, y: y + 60 }, { x: x - 12, y: y - 90 })
    await rest(page)
    const after = await where(page)
    expect(after.message).toBeGreaterThan(80)
    expect({ ...after, message: 0 }).toEqual(before)
  })

  test('a swipe up in the message scrolls it and holds the drawer', async ({
    page,
  }) => {
    await open(page)
    const before = await where(page)
    const { x } = await centerOf(message(page))
    const y = (page.viewportSize()?.height ?? 0) - 80
    await swipe(page, { x, y }, { x, y: y - 200 })
    await rest(page)
    const after = await where(page)
    expect(after.message).toBeGreaterThan(100)
    expect({ ...after, message: 0 }).toEqual(before)
  })

  test('a swipe down scrolls back to the top, the next one closes', async ({
    page,
  }) => {
    await open(page)
    const { x } = await centerOf(message(page))
    const y = (page.viewportSize()?.height ?? 0) - 80
    // Held still before it lifts: a coast can outrun the swipe back down.
    const touch = await finger(page)
    await touch.down({ x, y })
    await touch.move({ x, y: y - 150 })
    await page.waitForTimeout(200)
    await touch.up()
    await rest(page)
    const { sheet: top, message: scrolled } = await where(page)
    expect(scrolled).toBeGreaterThan(100)
    await swipe(page, { x, y: y - 200 }, { x, y })
    await rest(page)
    expect(await where(page)).toMatchObject({ message: 0, sheet: top })
    await swipe(page, { x, y: y - 250 }, { x, y }, 5)
    await expect(sheet(page)).toBeHidden()
  })

  test('the handle moves the drawer between stops with a tick', async ({
    page,
  }) => {
    await open(page)
    const { sheet: low } = await where(page)
    const { x, y } = await centerOf(page.locator('[data-drawer-handle]'))
    const ticks = (await felt(page)).length
    await swipe(page, { x, y }, { x, y: y - 250 })
    await rest(page)
    expect((await where(page)).sheet).toBeLessThan(low - 150)
    expect((await felt(page)).slice(ticks)).toEqual([[12]])
  })
})

test.describe('by mouse', () => {
  test.skip(({ isMobile }) => isMobile)

  test('the whole flow', async ({ page }) => {
    const more = button(page, 'Actions for Ben 2')
    for (const position of ['right', 'center', 'right']) {
      await more.click()
      await expect(row(page, 2)).toHaveAttribute(
        'data-reveal-position',
        position,
      )
    }
    await button(page, 'Delete Ben 2').click()
    await expect(page.locator('output')).toHaveText('Deleted Ben 2')
    await page.mouse.move(400, 400)
    await page.mouse.wheel(0, 200)
    await expect
      .poll(async () => (await where(page)).inbox)
      .toBeGreaterThan(100)
    await page.mouse.wheel(0, -400)
    await expect.poll(async () => (await where(page)).inbox).toBe(0)

    await open(page)
    const before = await where(page)
    await button(page, 'Next slide').click()
    await expect(carousel(page)).toHaveAttribute('data-active-slide', '1')
    await rest(page)
    expect({ ...(await where(page)), photo: 0 }).toEqual(before)

    const { x, y } = await centerOf(photos(page))
    await page.mouse.move(x, y)
    await page.mouse.wheel(0, 60)
    await rest(page)
    const after = await where(page)
    expect(after.message).toBeGreaterThan(30)
    expect(after.sheet).toBe(before.sheet)

    const grip = await centerOf(page.locator('[data-drawer-handle]'))
    await page.mouse.move(grip.x, grip.y)
    await page.mouse.down()
    await page.mouse.move(grip.x, grip.y - 250, { steps: 8 })
    await page.mouse.up()
    await rest(page)
    expect((await where(page)).sheet).toBeLessThan(before.sheet - 150)
    await button(page, 'Close').click()
    await expect(sheet(page)).toBeHidden()
  })

  test('a sideways wheel turns the photos and holds the drawer', async ({
    page,
  }) => {
    await open(page)
    const before = await where(page)
    const { x, y } = await centerOf(photos(page))
    await page.mouse.move(x, y)
    await page.mouse.wheel(500, 0)
    await rest(page)
    await expect(carousel(page)).toHaveAttribute('data-active-slide', '1')
    expect({ ...(await where(page)), photo: 0 }).toEqual(before)
  })
})

test.describe('by keyboard', () => {
  const tabTo = async (page: Page, name: string, key = 'Tab') => {
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press(key)
      const focused = await page.evaluate(() => {
        const el = document.activeElement
        return el?.getAttribute('aria-label') ?? el?.textContent?.trim()
      })
      if (focused === name) return
    }
    throw new Error(`Tab never reached ${name}`)
  }

  test('the whole flow', async ({ page }) => {
    await tabTo(page, 'Delete Ada 1')
    await settled(row(page, 1))
    await expectOnScreen(button(page, 'Delete Ada 1'))
    await page.keyboard.press('Enter')
    await expect(page.locator('output')).toHaveText('Deleted Ada 1')
    await expect(row(page, 1).locator('.open')).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(sheet(page)).toBeVisible()
    await rest(page)
    await tabTo(page, 'Photos')
    await page.keyboard.press('ArrowRight')
    await expect(carousel(page)).toHaveAttribute('data-active-slide', '1')
    await tabTo(page, 'Next slide')
    for (const slide of ['2', '3']) {
      await page.keyboard.press('Enter')
      await expect(carousel(page)).toHaveAttribute('data-active-slide', slide)
    }
    await expect(photos(page)).toBeFocused()
    await tabTo(page, 'Reply to Ben 2')
    await rest(page)
    await expectOnScreen(button(page, 'Reply to Ben 2'))
    await page.keyboard.press('Enter')
    await expect(sheet(page)).toBeHidden()
    await expect(row(page, 1).locator('.open')).toBeFocused()
    expect(await felt(page)).toContainEqual([30, 80, 50])
  })

  test('Escape closes and focus goes back to the row', async ({ page }) => {
    await page.locator('.open').first().focus()
    await page.keyboard.press('Enter')
    await expect(sheet(page)).toBeVisible()
    await rest(page)
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toBeHidden()
    await expect(page.locator('.open').first()).toBeFocused()
  })
})

test('works on a 568x320 screen', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await expectOnScreen(row(page, 1))
  await open(page)
  await expectOnScreen(page.locator('[data-drawer-handle]'))
  const reply = page.locator('.reply')
  await page.locator('.sheet header button').focus()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    if (await reply.evaluate((el) => el === document.activeElement)) break
  }
  await rest(page)
  await expect(reply).toBeFocused()
  await expectOnScreen(reply)
  await reply.click()
  await expect(sheet(page)).toBeHidden()
})

test('works with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await button(page, 'Next slide').click()
  await expect(carousel(page)).toHaveAttribute('data-active-slide', '1')
  await page.keyboard.press('Escape')
  await expect(sheet(page)).toBeHidden()
})

test('no axe violations in the inbox', async ({ page }) => {
  await expectNoAxeViolations(page)
})

test('no axe violations in a message', async ({ page }) => {
  await open(page)
  await expectNoAxeViolations(page)
})
