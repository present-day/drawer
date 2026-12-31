import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { build } from 'esbuild'
import {
  centerOf,
  expectNoAxeViolations,
  expectOnScreen,
  finger,
  settled,
  swipe,
} from './helpers'

const dialog = (page: Page, name = 'Songs') =>
  page.getByRole('dialog', { name })
const sheet = (page: Page) => page.locator('[data-scroll-drawer-sheet]').first()
const scroller = (page: Page) => page.locator('[data-scroll-drawer]').first()
const list = (page: Page) => page.locator('[data-drawer-scroll]').first()
const handle = (page: Page) => page.locator('[data-drawer-handle]').first()
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const click = (locator: Locator) =>
  locator.evaluate((el: HTMLElement) => el.click())

/** The sheet's height as a fraction of its tallest, which stops 96px short. */
const covered = (page: Page) =>
  sheet(page).evaluate(
    (el) => (innerHeight - el.getBoundingClientRect().top) / (innerHeight - 96),
  )

async function open(page: Page, query = '') {
  await page.goto(`/?${query}`)
  await button(page, 'Open').click()
  // Not by role: a role lookup before an axe run crashes Playwright's Firefox.
  await expect(sheet(page)).toBeVisible()
  await settled(sheet(page))
}

async function drag(page: Page, from: Locator, dy: number, steps = 10) {
  const { x, y } = await centerOf(from)
  if (test.info().project.name === 'touch')
    return swipe(page, { x, y }, { x, y: y + dy }, steps)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + dy, { steps })
  await page.mouse.up()
}

const content = (page: Page) => page.locator('[data-drawer-content]').first()

/** The content's box, once the sheet rests at its automatic height. */
const contentBox = (page: Page) =>
  content(page).evaluate((el) => {
    const { top, bottom } = el.getBoundingClientRect()
    return {
      height: Math.round(bottom - top),
      below: Math.round(bottom - innerHeight),
    }
  })

test.describe('what automatic height counts', () => {
  test('counts gaps, margins, padding and borders in a flex column', async ({
    page,
  }) => {
    await open(page, 'sized=flex')
    // 3 x 60, two 16px gaps, margins 8 + 12 + 30, padding 20 + 24, border 2.
    expect(await contentBox(page)).toEqual({ height: 308, below: 0 })
  })

  test('counts collapsed margins and padding in block layout', async ({
    page,
  }) => {
    await open(page, 'sized=block')
    // 3 x 60, margins 8 then max(12, 30), padding 20 + 24.
    expect(await contentBox(page)).toEqual({ height: 262, below: 0 })
  })

  for (const kind of ['push-style', 'push-class']) {
    test(`counts a logical auto margin as none, ${kind}`, async ({ page }) => {
      // As in browsers without it, where the margin is read from the styles.
      await page.addInitScript(() => {
        Reflect.deleteProperty(Element.prototype, 'computedStyleMap')
      })
      await open(page, `sized=${kind}`)
      const shown = await sheet(page).evaluate((el) =>
        Math.round(innerHeight - el.getBoundingClientRect().top),
      )
      expect(shown).toBe(120)
    })
  }

  test('ignores an element that starts enlarged or slides in', async ({
    page,
  }) => {
    await page.goto('/?sized=moving')
    await button(page, 'Open').click()
    await expect(sheet(page)).toBeVisible()
    const tallest = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const sheet = document.querySelector('[data-scroll-drawer-sheet]')
          let most = 0
          const started = performance.now()
          const sample = () => {
            if (sheet)
              most = Math.max(most, sheet.getBoundingClientRect().height)
            if (performance.now() - started < 900) requestAnimationFrame(sample)
            else resolve(most)
          }
          sample()
        }),
    )
    expect(tallest).toBeLessThanOrEqual(121)
    await settled(sheet(page))
    expect(await contentBox(page)).toEqual({ height: 120, below: 0 })
  })
})

test.describe('parts', () => {
  test('a handle is shown on a drawer that cannot be dismissed', async ({
    page,
  }) => {
    await open(page, 'pinned')
    const handle = page.locator('[data-drawer-handle]')
    await expect(handle).toBeVisible()
    expect((await handle.boundingBox())?.height).toBeGreaterThan(0)
  })

  test('Trigger opens, focusOnOpen focuses once it has risen, Close closes', async ({
    page,
  }) => {
    await page.goto('/?parts')
    const trigger = button(page, 'Open with trigger')
    await expect(trigger).toBeVisible()
    await trigger.click()
    await expect(sheet(page)).toBeVisible()
    expect(
      await sheet(page).evaluate((el) =>
        el.contains(document.querySelector('button')),
      ),
    ).toBe(false)
    await expect(page.getByRole('textbox', { name: 'Search' })).toBeFocused()
    await settled(sheet(page))
    await button(page, 'Done').click()
    await expect(dialog(page, 'Search')).toBeHidden()
  })

  test('the settled rectangle is where the content rests, never mid-slide', async ({
    page,
  }) => {
    await page.goto('/?parts')
    await button(page, 'Open with trigger').click()
    await expect(sheet(page)).toBeVisible()
    await settled(sheet(page))
    const resting = await content(page).evaluate((el) =>
      Math.round(el.getBoundingClientRect().top),
    )
    await expect(page.getByTestId('tops')).toHaveText(String(resting))
  })

  test('reports every rest of a drag between stops and nothing in between', async ({
    page,
  }) => {
    await open(page, 'snaps&long')
    const top = () =>
      content(page).evaluate((el) => Math.round(el.getBoundingClientRect().top))
    const first = await top()
    const { height } = page.viewportSize() ?? { height: 0 }
    await drag(page, handle(page), -height * 0.25)
    await expect(page.getByTestId('snap')).toHaveText('0.9')
    await settled(sheet(page))
    await expect(page.getByTestId('tops')).toHaveText(`${first} ${await top()}`)
  })

  test('reports where a drawer rests behind another, and back in front', async ({
    page,
  }) => {
    await open(page, 'stack')
    const top = () =>
      content(page).evaluate((el) => Math.round(el.getBoundingClientRect().top))
    const alone = await top()
    await expect(page.getByTestId('tops')).toHaveText(String(alone))
    await click(button(page, 'Open second'))
    await expect(page.locator('[data-scroll-drawer-sheet]')).toHaveCount(2)
    await settled(sheet(page))
    const behind = await top()
    expect(behind).not.toBe(alone)
    await expect(page.getByTestId('tops')).toHaveText(`${alone} ${behind}`)
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-scroll-drawer-sheet]')).toHaveCount(1)
    await expect(page.getByTestId('tops')).toHaveText(
      `${alone} ${behind} ${alone}`,
    )
  })

  test('focuses the field again when reopened during the exit', async ({
    page,
  }) => {
    await page.goto('/?parts&pinned')
    await button(page, 'Open with trigger').click()
    const field = page
      .locator('[aria-label="Search"]')
      .and(page.locator('input'))
    await expect(field).toBeFocused()
    await settled(sheet(page))
    await page.evaluate(async () => {
      const named = (name: string) =>
        [...document.querySelectorAll('button')].find(
          (el) => el.textContent === name,
        )
      const frame = () => new Promise(requestAnimationFrame)
      named('Done')?.click()
      await frame()
      await frame()
      named('Open with trigger')?.click()
    })
    await expect(field).toBeFocused()
  })
})

test('a hidden custom handle indicator stays hidden', async ({ page }) => {
  await open(page, 'sized=handle')
  const indicator = page.locator('[data-drawer-handle-indicator]').first()
  await indicator.evaluate((el: HTMLElement) => {
    el.removeAttribute('class')
    el.hidden = true
  })
  await expect(indicator).toBeHidden()
})

test('the handle bar has a size without the package stylesheet', async ({
  page,
}) => {
  await open(page, 'sized=handle')
  const size = await page
    .locator('[data-drawer-handle-indicator]')
    .first()
    .evaluate((el) => {
      el.removeAttribute('class')
      const { width, height } = el.getBoundingClientRect()
      return { width, height }
    })
  expect(size).toEqual({ width: 100, height: 4 })
})

for (const [kind, css] of [
  ['an unlayered', '.grab { width: 36px; height: 5px }'],
  ['a layered', '@layer utilities { .grab { width: 36px; height: 5px } }'],
] as const) {
  test(`${kind} app class sizes the handle bar, though the package's stylesheet comes later`, async ({
    page,
  }) => {
    await open(page, 'sized=grab')
    const size = await page
      .locator('[data-drawer-handle-indicator]')
      .first()
      .evaluate((el, rule) => {
        const style = document.createElement('style')
        style.textContent = rule
        // Ahead of the stylesheet the build imports, which holds the bar's
        // defaults; the styles the package injects name its layer before that.
        const bundled = document.head.querySelectorAll(
          'link[rel="stylesheet"], style:not([id^="present-day"])',
        )
        document.head.insertBefore(style, bundled[0] ?? null)
        const { width, height } = el.getBoundingClientRect()
        return { width, height }
      }, css)
    expect(size).toEqual({ width: 36, height: 5 })
  })
}

test.describe('@present-day/drawer/back', () => {
  const sheets = (page: Page) => page.locator('[data-scroll-drawer-sheet]')

  test('Back closes the drawer and stays on the page', async ({ page }) => {
    await page.goto('/?back')
    await button(page, 'Open').click()
    await expect(sheets(page)).toHaveCount(1)
    await page.goBack()
    await expect(sheets(page)).toHaveCount(0)
    expect(page.url()).toContain('?back')
  })

  test('Back closes the top drawer first, then the one under it', async ({
    page,
  }) => {
    await page.goto('/?back')
    await button(page, 'Open').click()
    await button(page, 'Open second').click()
    await expect(sheets(page)).toHaveCount(2)
    await page.goBack()
    await expect(sheets(page)).toHaveCount(1)
    await expect(button(page, 'Open second')).toBeVisible()
    await page.goBack()
    await expect(sheets(page)).toHaveCount(0)
    expect(page.url()).toContain('?back')
  })

  test('closing with its button leaves no dead Back step', async ({ page }) => {
    await page.goto('/')
    await page.goto('/?back')
    await button(page, 'Open').click()
    await expect(sheets(page)).toHaveCount(1)
    await button(page, 'Done').click()
    await expect(sheets(page)).toHaveCount(0)
    await page.goBack()
    await expect(page).not.toHaveURL(/\?back/)
  })

  test('Back keeps a drawer that cannot be dismissed', async ({ page }) => {
    // A page to go back to, so a drawer with no history entry would leave.
    await page.goto('/')
    await page.goto('/?back&pinned')
    await button(page, 'Open').click()
    await expect(sheets(page)).toHaveCount(1)
    // Not `page.goBack()`: the refused step never settles as a navigation.
    await page.evaluate(() => history.back())
    await page.waitForTimeout(300)
    await expect(sheets(page)).toHaveCount(1)
    expect(page.url()).toContain('?back')
  })
})

test.describe('gesture', () => {
  test('a drag moves between stops', async ({ page }) => {
    await open(page, 'snaps&long')
    expect(await covered(page)).toBeCloseTo(0.6, 1)
    const { height } = page.viewportSize() ?? { height: 0 }
    await drag(page, handle(page), -height * 0.25)
    await expect(page.getByTestId('snap')).toHaveText('0.9')
    await settled(sheet(page))
    expect(await covered(page)).toBeGreaterThan(0.8)
    await drag(page, handle(page), height * 0.3)
    await settled(sheet(page))
    expect(await covered(page)).toBeLessThan(0.65)
  })

  test('a drag down dismisses', async ({ page }) => {
    await open(page)
    const { y } = await centerOf(handle(page))
    const { height } = page.viewportSize() ?? { height: 0 }
    await drag(page, handle(page), height - y - 5, 5)
    await expect(dialog(page)).toBeHidden()
    await expect(button(page, 'Open')).toBeFocused()
  })

  test('a list at the top stop scrolls, then drags the sheet', async ({
    page,
  }, { project }) => {
    test.skip(project.name !== 'touch')
    await open(page, 'snaps&long')
    await drag(page, handle(page), -250)
    await settled(sheet(page))
    await drag(page, list(page), -200)
    await settled(list(page))
    expect(await list(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(100)
    expect(await covered(page)).toBeGreaterThan(0.8)
    await drag(page, list(page), 250)
    await settled(list(page))
    expect(await list(page).evaluate((el) => el.scrollTop)).toBe(0)
    expect(await covered(page)).toBeGreaterThan(0.8)
    await drag(page, list(page), 200)
    await settled(sheet(page))
    expect(await covered(page)).toBeLessThan(0.7)
  })

  test('a drag on content that clips its corners moves the sheet', async ({
    page,
  }, { project }) => {
    test.skip(project.name !== 'touch')
    await page.goto('/?snaps')
    await page.addStyleTag({ content: '.panel { overflow: hidden }' })
    await button(page, 'Open').click()
    await settled(sheet(page))
    await drag(page, page.getByRole('heading', { name: 'Song' }), -250)
    await settled(sheet(page))
    expect(await covered(page)).toBeGreaterThan(0.8)
  })

  test('a click on a field taller than the sheet leaves it in place', async ({
    page,
  }, { project }) => {
    await open(page, 'snaps&notes')
    const before = await covered(page)
    const box = await page.getByLabel('Notes').boundingBox()
    if (!box) throw new Error('No notes field')
    const { x, y } = { x: box.x + 40, y: box.y + 40 }
    if (project.name === 'touch') await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
    await expect(page.getByLabel('Notes')).toBeFocused()
    await page.waitForTimeout(500)
    expect(await covered(page)).toBeCloseTo(before, 2)
  })

  test('a click on the backdrop closes', async ({ page }) => {
    await open(page)
    await page.mouse.click(20, 20)
    await expect(dialog(page)).toBeHidden()
  })

  test('the page behind a modal does not scroll', async ({ page }, {
    project,
  }) => {
    test.skip(project.name === 'touch')
    await open(page)
    await page.mouse.move(40, 40)
    await page.mouse.wheel(0, 400)
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })

  test('the page behind a modeless sheet stays usable', async ({ page }) => {
    await open(page, 'modeless')
    await button(page, 'Close from page').click()
    await expect(dialog(page)).toBeHidden()
  })
})

test.describe('keyboard', () => {
  test('opens, keeps focus inside, closes and gives focus back', async ({
    page,
  }) => {
    await page.goto('/')
    await button(page, 'Open').focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeVisible()
    await settled(sheet(page))
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      const inside = await dialog(page).evaluate((el) =>
        el.contains(document.activeElement),
      )
      expect(inside).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    await expect(button(page, 'Open')).toBeFocused()
  })

  test('every control is on screen when focused, at the opening stop', async ({
    page,
  }) => {
    await open(page, 'snaps&long')
    // Past the last one, focus wraps around to the first.
    const stops = ['Song 1', 'Song 12', 'Song 40', 'Close Song', 'Song 1']
    let reached = 0
    for (let i = 0; i < 48 && reached < stops.length; i++) {
      await page.keyboard.press('Tab')
      const name = stops[reached] as string
      const focused = await button(page, name).evaluate(
        (el) => el === document.activeElement,
      )
      if (!focused) continue
      reached++
      await settled(sheet(page))
      await settled(list(page))
      await expectOnScreen(button(page, name))
      const hidden = await button(page, name).evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        const at = document.elementFromPoint(x + width / 2, y + height / 2)
        return !at || !el.contains(at)
      })
      expect(hidden, `${name} is covered`).toBe(false)
    }
    expect(reached).toBe(stops.length)
  })

  test('Escape closes only the top drawer of a stack', async ({ page }) => {
    await open(page, 'stack')
    await click(button(page, 'Open second'))
    await expect(dialog(page, 'Details')).toBeVisible()
    await page.waitForTimeout(600)
    await page.keyboard.press('Escape')
    await expect(dialog(page, 'Details')).toBeHidden()
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
  })
})

test.describe('interrupting', () => {
  test('closing while it opens closes it', async ({ page }) => {
    await page.goto('/?snaps&long')
    await click(button(page, 'Open'))
    await page.waitForTimeout(120)
    await click(button(page, 'Close from page'))
    await expect(dialog(page)).toBeHidden()
    await expect(page.locator('[data-scroll-drawer-backdrop]')).toHaveCount(0)
  })

  test('reopening while it closes opens it', async ({ page }) => {
    await open(page, 'snaps&long')
    await click(button(page, 'Close from page'))
    await page.waitForTimeout(80)
    await click(button(page, 'Open'))
    await page.waitForTimeout(900)
    await settled(sheet(page))
    await expect(dialog(page)).toBeVisible()
    expect(await covered(page)).toBeCloseTo(0.6, 1)
  })

  test('reopening before the page has seen the close scroll lands on its stop', async ({
    page,
  }) => {
    await open(page, 'snaps&long')
    await page.evaluate(async () => {
      const named = (name: string) =>
        [...document.querySelectorAll('button')].find(
          (el) => el.textContent === name,
        )
      const frame = () => new Promise(requestAnimationFrame)
      named('Close from page')?.click()
      await frame()
      await new Promise((resolve) => setTimeout(resolve))
      // The scroll is with the browser now, which runs it on while the page
      // is too busy to hear of it.
      const until = performance.now() + 120
      while (performance.now() < until);
      named('Open')?.click()
    })
    await page.waitForTimeout(500)
    await settled(sheet(page))
    expect(await covered(page)).toBeCloseTo(0.6, 1)
  })

  for (const wait of [20, 250]) {
    test(`reopening ${wait}ms into a close, right after opening, opens it`, async ({
      page,
    }) => {
      await page.goto('/')
      await page.evaluate(async (wait) => {
        const click = (name: string) =>
          [...document.querySelectorAll('button')]
            .find((el) => el.textContent === name)
            ?.click()
        const pause = (ms: number) =>
          new Promise((resolve) => setTimeout(resolve, ms))
        click('Open')
        await pause(400)
        click('Close from page')
        await pause(wait)
        click('Open')
      }, wait)
      await page.waitForTimeout(900)
      await expect(dialog(page)).toBeVisible()
      await settled(sheet(page))
      expect(await covered(page)).toBeGreaterThan(0.1)
    })
  }

  test('grabbing it on the way up takes it over', async ({ page }) => {
    await page.goto('/?snaps&long')
    await click(button(page, 'Open'))
    await page.waitForTimeout(250)
    await expect(dialog(page)).toBeVisible()
    const { x, y } = await centerOf(handle(page))
    const { height } = page.viewportSize() ?? { height: 0 }
    const from = { x, y: Math.min(y + 60, height - 10) }
    if (test.info().project.name === 'touch') {
      const touch = await finger(page)
      await touch.down(from)
      await touch.move({ x, y: height - 5 }, 8)
      await touch.up()
    } else {
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(x, height - 5, { steps: 8 })
      await page.mouse.up()
    }
    // Left alone, it would have come to rest at its middle stop, 0.6. Pulled
    // down, it closes or rests at its lowest, depending on how far up it was.
    await page.waitForTimeout(900)
    const visible = await sheet(page).isVisible()
    if (visible) await settled(sheet(page))
    const at = visible ? await covered(page) : 0
    expect(Math.min(at, Math.abs(at - 0.3))).toBeLessThan(0.07)
  })
})

test.describe('reduced motion', () => {
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }))

  for (const query of ['snaps&long', 'pinned'])
    test(`opens and closes without sliding (${query})`, async ({ page }) => {
      await page.goto(`/?${query}`)
      const watch = (name: string) =>
        button(page, name).evaluate(async (el: HTMLElement) => {
          const tops = new Set<number>()
          el.click()
          const end = performance.now() + 600
          while (performance.now() < end) {
            await new Promise(requestAnimationFrame)
            const sheet = document.querySelector('[data-scroll-drawer-sheet]')
            const top = sheet?.getBoundingClientRect().top ?? innerHeight
            tops.add(Math.round(Math.min(top, innerHeight)))
          }
          return tops.size
        })
      // At most the closed and the open position.
      expect(await watch('Open')).toBeLessThanOrEqual(2)
      await expect(dialog(page)).toBeVisible()
      expect(await covered(page)).toBeGreaterThan(0.2)
      expect(await watch('Close from page')).toBeLessThanOrEqual(2)
      await expect(dialog(page)).toBeHidden()
    })
})

test('drags and closes the same way right to left', async ({ page }) => {
  await open(page, 'snaps&long&dir=rtl')
  const box = await sheet(page).boundingBox()
  expect(box?.x).toBe(0)
  expect(await covered(page)).toBeCloseTo(0.6, 1)
  await drag(page, handle(page), -200)
  await settled(sheet(page))
  expect(await covered(page)).toBeGreaterThan(0.8)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
})

test.describe('automatic height', () => {
  for (const [name, content] of Object.entries({
    'a list with margins': '.panel ul { margin-block: 25px }',
    'margins on its items only': '.panel li { margin-block: 18px }',
    'items with a fraction of a pixel': '.panel li { height: 50.4px }',
  }))
    test(`settles once, with ${name}`, async ({ page }) => {
      await page.goto('/')
      await page.addStyleTag({ content })
      await button(page, 'Open').click()
      await settled(sheet(page))
      const heights = await sheet(page).evaluate(async (el: HTMLElement) => {
        const seen = new Set<number>()
        for (let i = 0; i < 30; i++) {
          seen.add(el.offsetHeight)
          await new Promise(requestAnimationFrame)
        }
        return [...seen]
      })
      expect(heights).toHaveLength(1)
    })

  test("an app's own layers win over the default layout", async ({ page }) => {
    await page.goto('/')
    await page.addStyleTag({
      content: '@layer app { [data-drawer-handle] { padding: 0 } }',
    })
    await button(page, 'Open').click()
    await expect(handle(page)).toHaveCSS('padding', '0px')
  })

  test('shrinks with its content under a footer with auto margins', async ({
    page,
  }) => {
    await page.goto('/')
    await page.addStyleTag({
      content: `.panel > button { margin-top: auto }
        .panel [data-drawer-scroll] { flex: none }`,
    })
    await button(page, 'Open').click()
    await settled(sheet(page))
    const height = () => sheet(page).evaluate((el) => el.clientHeight)
    const before = await height()
    await page.addStyleTag({ content: '.panel h2 { display: none }' })
    await expect.poll(height).toBeLessThan(before - 20)
  })

  test('the title is hidden without Tailwind', async ({ page }) => {
    await open(page)
    const box = await page.getByText('Songs', { exact: true }).boundingBox()
    expect(box?.height).toBeLessThanOrEqual(1)
  })
})

test.describe('on a 568x320 screen', () => {
  test.use({ viewport: { width: 568, height: 320 } })

  test('every control can be reached', async ({ page }) => {
    await open(page, 'long')
    await expectOnScreen(handle(page))
    for (const name of ['Song 1', 'Close Song', 'Song 40']) {
      for (let i = 0; i < 45; i++) {
        await page.keyboard.press(name === 'Song 40' ? 'Shift+Tab' : 'Tab')
        const found = await button(page, name).evaluate(
          (el) => el === document.activeElement,
        )
        if (found) break
      }
      await expect(button(page, name)).toBeFocused()
      await settled(sheet(page))
      await settled(list(page))
      await expectOnScreen(button(page, name))
      const listBox = await list(page).boundingBox()
      expect(listBox?.height, 'room for the list').toBeGreaterThan(20)
    }
    await button(page, 'Close Song').click()
    await expect(sheet(page)).toBeHidden()
  })

  test('no axe violations', async ({ page }) => {
    await open(page, 'snaps&long')
    await expectNoAxeViolations(page)
  })
})

test('every control can be reached with text at 200%', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, 'long&text=200%25')
  for (const name of ['Song 40', 'Close Song']) {
    await button(page, name).focus()
    await settled(sheet(page))
    await expectOnScreen(button(page, name))
  }
  expect(
    await scroller(page).evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
})

test.describe('semantics', () => {
  for (const query of ['', 'snaps&long', 'pinned', 'modeless', 'dir=rtl'])
    test(`no axe violations open (${query || 'default'})`, async ({ page }) => {
      await open(page, query)
      await expectNoAxeViolations(page)
    })

  test('no axe violations closed or stacked', async ({ page }) => {
    await page.goto('/?stack')
    await expectNoAxeViolations(page)
    await button(page, 'Open').click()
    await click(button(page, 'Open second'))
    await expect(page.locator('[data-scroll-drawer-sheet]')).toHaveCount(2)
    await page.waitForTimeout(600)
    await expectNoAxeViolations(page)
  })

  test('is a named modal dialog', async ({ page }) => {
    await open(page)
    await expect(dialog(page)).toHaveAttribute('aria-modal', 'true')
  })
})

test.describe('server rendering', () => {
  // The portal isn't part of the markup.
  const serverHtml = '<p>Page</p>'

  const render = (load: string) =>
    execFileSync(
      'node',
      [
        '--input-type=module',
        '-e',
        `import * as React from 'react'
         import { renderToString } from 'react-dom/server'
         import { createRequire } from 'node:module'
         import { ssrTree } from './e2e/app/tree.mjs'
         const require = createRequire(import.meta.url)
         const lib = ${load}
         process.stdout.write(renderToString(ssrTree(React, lib)))`,
      ],
      { cwd: path.join(__dirname, '..'), encoding: 'utf8' },
    )

  test('loads and renders in Node, as ESM and CommonJS', () => {
    // Through package.json's `main`, as Node finds an installed package.
    const html = render(`await import(require.resolve('.'))`)
    expect(html).toBe(serverHtml)
    expect(render(`require('.')`)).toBe(html)
  })

  test('hydrates an open drawer without a mismatch', async ({ page }) => {
    const problems: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text())
    })
    page.on('pageerror', (error) => problems.push(error.message))
    await page.addInitScript((html) => {
      ;(window as { ssrHtml?: string }).ssrHtml = html
    }, serverHtml)
    await page.goto('/')
    await expect(dialog(page, 'Details')).toBeVisible()
    expect(problems).toEqual([])
  })
})

test.describe('styles', () => {
  for (const entry of ['index', 'legacy'])
    for (const load of ['require', 'import'])
      test(`a bundler that meets ${load} of ${entry} emits the stylesheet`, async () => {
        const { outputFiles } = await build({
          stdin: {
            contents:
              load === 'require'
                ? `console.log(require('./dist/${entry}.js'))`
                : `import * as lib from './dist/${entry}.mjs'; console.log(lib)`,
            resolveDir: path.join(__dirname, '..'),
          },
          bundle: true,
          write: false,
          outdir: '/',
          external: ['react', 'react-dom', 'motion', 'tailwind-merge'],
        })
        const css = outputFiles.find((file) => file.path.endsWith('.css'))
        expect(css?.text).toContain('{')
      })

  test('a hidden handle takes no space', async ({ page }) => {
    await open(page, 'nohandle')
    await expect(handle(page)).toBeHidden()
  })
})
