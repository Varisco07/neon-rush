import { createHash } from 'node:crypto'

// This runs inline, even if a cached index references bundles removed by Pages.
// Do not depend on modules or closures from the build environment.
async function launch(version) {
  const page = new URL(location.href)
  const marker = /[?&]_nr=\d+$/
  const retry = marker.test(page.search)
  if (retry) {
    page.search = page.search.replace(marker, '')
    history.replaceState(history.state, '', page)
  }

  function refresh() {
    const next = new URL(location.href)
    next.search += (next.search ? '&' : '?') + '_nr=' + Date.now()
    location.replace(next)
  }

  let pending = false
  let checked = 0
  let newer = false
  function menu() {
    return (
      !document.hidden &&
      document.getElementById('home').hidden === false &&
      !document.querySelector('dialog[open]')
    )
  }
  async function check(initial = false) {
    if (pending || (!initial && !menu())) return false
    pending = true
    checked = Date.now()
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4000)
    try {
      const response = await fetch('./version.json?t=' + checked, {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!response.ok) return false
      const { build } = await response.json()
      newer = /^[a-f0-9]{16}$/.test(build) && build !== version
      // One automatic navigation at most while a deployment propagates.
      if (newer && (initial ? !retry : menu())) {
        refresh()
        return true
      }
    } catch {
      // A slow or unreachable version endpoint must not block a working copy.
    } finally {
      clearTimeout(timeout)
      pending = false
    }
    return false
  }

  if (await check(true)) return

  const splash = document.getElementById('loading')
  const template = document.getElementById('bundles')
  const entry = template.content.querySelector('script')
  entry.remove()
  const css = template.content.querySelector('link[rel=stylesheet]')
  const styled = new Promise((resolve, reject) => {
    css.onload = resolve
    css.onerror = reject
  })
  document.head.append(template.content)
  template.remove()
  try {
    await Promise.all([styled, import(entry.src)])
    splash.remove()
    document.getElementById('startup').remove()
  } catch {
    if (!retry && (await check(true))) return
    const button = document.createElement('button')
    button.textContent = 'Caricamento non riuscito · Riprova'
    button.onclick = refresh
    splash.replaceChildren(button)
    return
  }

  // Check again when a suspended tab returns. Never interrupt a lobby, a
  // match, editing a profile, or someone reading the results.
  const resume = () => check()
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) resume()
  })
  document.addEventListener('visibilitychange', resume)
  document.addEventListener(
    'close',
    () => {
      if (newer || Date.now() - checked > 60000) resume()
    },
    true,
  )
  setInterval(resume, 90000)
}

export function updates() {
  return {
    name: 'neon-rush-pages-updates',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const index = bundle['index.html']
        const html = String(index.source)
        // Vite uses content hashes for the complete asset graph including
        // fonts and textures. The HTML captures those hashes and the UI.

        const head = html.slice(
          html.indexOf('<link rel="preload"'),
          html.indexOf('</head>'),
        )
        if (
          !head.includes('type="module"') ||
          !head.includes('rel="stylesheet"')
        )
          this.error('Missing Vite startup assets')
        const result = html
          .replace(
            head,
            `<template id="bundles">${head}</template>
          <style id="startup">body{margin:0;background:#030713}body>div{visibility:hidden}
          #loading{position:fixed;inset:0;display:grid;place-items:center;color:#23f4ff;font:italic 900 22px system-ui;letter-spacing:3px}
          #loading button{background:#102139;color:white;border:1px solid #23f4ff;padding:16px;cursor:pointer}</style>
        `,
          )
          .replace(
            '</body>',
            `<section id="loading" role="status">NEON RUSH</section>
          <script type="module">(${launch.toString()})('__NEON_BUILD__')</script></body>`,
          )
        const build = createHash('sha256')
          .update(result)
          .digest('hex')
          .slice(0, 16)
        index.source = result.replace('__NEON_BUILD__', build)
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify({ build }) + '\n',
        })
      },
    },
  }
}
