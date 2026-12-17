import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Serve a previous copy with a different build ID and a retired JS filename.
// A normal navigation should work even if that file no longer exists.
const html = readFileSync('docs/index.html', 'utf8')
const { build } = JSON.parse(readFileSync('docs/version.json'))
const previous = 'aaaaaaaaaaaaaaaa'
const entry = html.match(/src="\.\/assets\/(index-[\w-]+\.js)"/)[1]
const old = html.replace(build, previous).replace(entry, 'previous.js')
const headers = { 'Cache-Control': 'public, max-age=600' }
const documents = []
let deployed = previous,
  offline = false,
  stale = false,
  checks = 0
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const file = url.pathname.slice('/neon-rush/'.length)
  if (!file) {
    documents.push(req.url)
    res.writeHead(200, {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
    })
    res.end(deployed === previous || stale ? old : html)
  } else if (file === 'version.json') {
    checks++
    assert.ok(url.searchParams.has('t'))
    res.writeHead(200, { ...headers, 'Content-Type': 'application/json' })
    res.end(offline ? 'invalid' : JSON.stringify({ build: deployed }))
  } else if (/^assets\/[\w.-]+$/.test(file)) {
    const types = {
      js: 'text/javascript',
      css: 'text/css',
      webp: 'image/webp',
      woff2: 'font/woff2',
    }
    const path =
      file === 'assets/previous.js' && deployed === previous
        ? 'assets/' + entry
        : file
    const data = readFileSync('docs/' + path)
    res.writeHead(200, {
      ...headers,
      'Content-Type':
        types[file.split('.').at(-1)] || 'application/octet-stream',
    })
    res.end(data)
  } else res.writeHead(404).end()
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const url = 'http://127.0.0.1:' + server.address().port + '/neon-rush/'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
})
const errors = []
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(25000)
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  const open = async (target) => {
    await page.goto(target, { waitUntil: 'commit' })
    await page.waitForSelector('#nick:not(:empty)')
    await page.waitForSelector('#loading', { state: 'detached' })
    assert.equal(page.url(), target)
  }
  await open(url)
  await page.evaluate(() => localStorage.setItem('neon-rush-xp:Test', '100'))
  await page.goto('about:blank')
  deployed = build
  await open(url)
  assert.equal(documents.length, 2)
  assert.match(documents[1], /\?_nr=/)
  assert.equal(
    await page.evaluate(() => localStorage.getItem('neon-rush-xp:Test')),
    '100',
  )
  console.log('Cached home updated, normal URL and XP preserved')

  deployed = previous
  const invite = url + '?lobby=123456#invite'
  await open(invite)
  await page.goto('about:blank')
  deployed = build
  await open(invite)
  assert.equal(await page.inputValue('#code'), '123456')
  assert.match(documents.at(-1), /lobby=123456&_nr=/)
  console.log('Invitation and fragment preserved')

  const before = checks
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  )
  assert.equal(checks, before)
  await page.click('#modal .close')
  await page.click('#practice')
  await page.waitForSelector('#game')
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  )
  assert.equal(checks, before)
  await page.click('#pause')
  await page.click('#exit')
  console.log('No refresh in an open dialog or a running match')

  deployed = previous
  await open(url + '?resume=1')
  deployed = build
  const loaded = page.waitForEvent(
    'request',
    (req) => req.isNavigationRequest() && req.url().includes('_nr='),
  )
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  )
  await loaded
  await page.waitForLoadState('load')
  await page.waitForSelector('#nick:not(:empty)')
  assert.equal(page.url(), url + '?resume=1')
  console.log('Returning to a tab on the home screen checks for updates')
  offline = true
  await open(url + '?offline')
  assert.equal(await page.locator('#practice').isVisible(), true)
  console.log('Usable game if version data is unavailable')
  offline = false
  stale = true
  const count = documents.length
  await open(url + '?propagation')
  assert.equal(documents.length - count, 2)
  console.log('Only one retry on an inconsistent deployment')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.close()
}
