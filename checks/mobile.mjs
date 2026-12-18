import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const server = process.env.URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
})
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push([r.status(), r.url()])
})
const session = await page.context().newCDPSession(page)
const touch = (type, ...touchPoints) =>
  session.send('Input.dispatchTouchEvent', { type, touchPoints })
const key = (name) => page.locator('[data-key="' + name + '"]')
async function center(name, id) {
  const { x, y, width, height } = await key(name).boundingBox()
  assert.ok(width >= 44 && height >= 44)
  return { x: x + width / 2, y: y + height / 2, id }
}
async function doubleTap(x, y) {
  for (let i = 0; i < 2; ++i) {
    await touch('touchStart', { x, y, id: 1 })
    await touch('touchEnd')
    await page.waitForTimeout(50)
  }
  await page.waitForTimeout(350)
  assert.equal(await page.evaluate(() => visualViewport.scale), 1)
}
try {
  await page.goto(process.env.URL || server.resolvedUrls.local[0])
  await page.waitForSelector('#nick:not(:empty)')
  await page.evaluate(() => document.fonts.ready)
  assert.ok(
    await page.evaluate(() =>
      ['html', 'body', '#home', '#art', 'dialog', 'button'].every(
        (s) =>
          getComputedStyle(document.querySelector(s)).touchAction ===
          'manipulation',
      ),
    ),
  )
  await doubleTap(165, 240)
  await page.tap('#settings')
  await page.selectOption('#quality', 'low')
  await page.tap('#go')
  await page.tap('#create')
  await page.tap('#bot')
  const sizes = [
    [320, 568],
    [390, 844],
    [844, 390],
    [568, 320],
    [667, 375],
  ]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(120)
    const { right, bottom } = await page
      .locator('#go')
      .evaluate((e) => e.getBoundingClientRect().toJSON())
    assert.ok(right <= width && bottom <= height, 'Lobby action at ' + width)
    assert.ok(
      await page
        .locator('#modal')
        .evaluate((d) => d.scrollWidth <= d.clientWidth),
      'Lobby overflow at ' + width,
    )
  }
  await page.tap('#exit')
  await page.tap('#go')
  await page.tap('#practice')
  await page.waitForSelector('#touch')
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(
      ([w, h]) => {
        const c = document.querySelector('#scene canvas')
        return (
          c.clientWidth === w &&
          c.clientHeight === h &&
          visualViewport.scale === 1 &&
          [...document.querySelectorAll('#touch button')].every((b) => {
            const r = b.getBoundingClientRect()
            return (
              r.top > 0 &&
              r.left >= 0 &&
              r.right <= w &&
              r.bottom <= h &&
              r.height >= 44 &&
              r.width >= 44
            )
          })
        )
      },
      [width, height],
      { timeout: 4000 },
    )
  }
  console.log('Lobby, rotation and touch targets OK')
  await doubleTap(317, 103)
  const gas = await center('KeyW', 1)
  await doubleTap(gas.x, gas.y)
  await touch('touchStart', gas)
  await page.waitForFunction(
    () => Number(document.querySelector('#speed strong').textContent) > 120,
  )
  const left = await center('ArrowLeft', 2),
    right = await center('ArrowRight', 2)
  await touch('touchStart', gas, left)
  assert.equal(await page.locator('#touch .held').count(), 2)
  await touch('touchMove', gas, right)
  await page.waitForSelector('[data-key="ArrowRight"].held', { timeout: 3000 })
  assert.equal(await page.locator('#touch .held').count(), 2)
  await touch('touchCancel')
  await page.waitForSelector('#touch .held', { state: 'detached' })
  await touch('touchStart', await center('KeyS', 1))
  assert.ok(await key('KeyS').evaluate((e) => e.classList.contains('held')))
  await touch('touchEnd')
  await page.tap('#pause')
  await page.tap('#exit')
  await page.waitForSelector('#home')
  console.log('Double taps, gas, steering slide, cancellation and brake OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server?.close()
}
