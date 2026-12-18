import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const server = process.env.URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium
const browser = await engine.launch(
  engine === webkit
    ? { executablePath: webkit.executablePath() }
    : {
        executablePath: process.env.CHROMIUM_PATH,
        args: ['--enable-unsafe-swiftshader'],
      },
)
const page = await browser.newPage({
  viewport: { width: 820, height: 1180 },
  isMobile: true,
  hasTouch: true,
})
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.setDefaultTimeout(15000)
await page.addInitScript(() => {
  window.taps = []
  document.addEventListener('touchend', (e) => {
    window.taps.push({
      prevented: e.defaultPrevented,
      target: e.target.tagName,
    })
  })
})
async function doubleTap(selector) {
  const box = await page.locator(selector).boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.waitForTimeout(420)
  await page.evaluate(() => (window.taps.length = 0))
  await page.touchscreen.tap(x, y)
  await page.waitForTimeout(60)
  await page.touchscreen.tap(x, y)
  await page.waitForTimeout(350)
  const { scale, taps } = await page.evaluate(() => ({
    scale: visualViewport.scale,
    taps: window.taps,
  }))
  assert.equal(scale, 1, selector)
  assert.equal(taps.length, 2, selector)
  assert.ok(taps[1].prevented, selector + JSON.stringify(taps))
  console.log(engine.name(), selector, 'OK')
}
try {
  await page.goto(process.env.URL || server.resolvedUrls.local[0])
  await page.waitForSelector('#nick:not(:empty)')
  await page.evaluate(() => document.fonts.ready)
  await doubleTap('h1')
  const sound = page.locator('#sound')
  const original = await sound.getAttribute('aria-label')
  await doubleTap('#sound')
  assert.equal(await sound.getAttribute('aria-label'), original)
  await page.tap('#help')
  assert.match(await page.locator('#modal').innerText(), /5 secondi/i)
  await doubleTap('#modal h2')
  await page.tap('#modal .close')
  await page.tap('#settings')
  await page.selectOption('#quality', 'low')
  await page.tap('#go')
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.tap('#practice')
  await page.waitForSelector('#touch')
  for (const selector of [
    '#scene canvas',
    '[data-key="KeyW"]',
    '[data-key="ArrowLeft"]',
  ]) {
    assert.equal(
      await page
        .locator(selector)
        .evaluate((el) => getComputedStyle(el).touchAction),
      'none',
    )
    await doubleTap(selector)
    assert.equal(await page.locator('#touch .held').count(), 0)
  }
  await page.tap('#pause')
  await page.tap('#exit')
  await page.waitForSelector('#home')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server?.close()
}
