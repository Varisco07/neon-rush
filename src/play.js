import { COLORS, SIZE, STEP, LIFE, step, newMatch } from './sim.js'
import {
  buildings,
  walls,
  tunnels,
  bridges,
  launchers,
  PADS,
  POWER,
  HALF_WIDTH,
  END,
} from './map.js'
import { createWorld } from './world.js'
import { tone, engine } from './audio.js'
const $ = (id) => document.getElementById(id)
const radar = $('radar').getContext('2d')
const scale = 168 / SIZE
function map(ctx, s, id, large = false) {
  ctx.clearRect(0, 0, 360, 360)
  ctx.fillStyle = '#020c1bc9'
  ctx.fillRect(0, 0, 360, 360)
  ctx.save()
  ctx.translate(180, 180)
  ctx.strokeStyle = '#77dbff27'
  ctx.lineWidth = 1
  for (let i = -160; i <= 160; i += 40) {
    ctx.beginPath()
    ctx.moveTo(i, -168)
    ctx.lineTo(i, 168)
    ctx.moveTo(-168, i)
    ctx.lineTo(168, i)
    ctx.stroke()
  }
  ctx.fillStyle = '#203957'
  for (const b of [...buildings, ...walls])
    ctx.fillRect(
      (b.x - b.w / 2) * scale,
      (b.z - b.d / 2) * scale,
      b.w * scale,
      b.d * scale,
    )
  for (const { x, z } of tunnels) {
    ctx.strokeStyle = '#ab8dff'
    ctx.strokeRect((x - 15) * scale, (z - 32) * scale, 30 * scale, 64 * scale)
  }
  ctx.fillStyle = '#53dcc4a1'
  for (const b of bridges) {
    const w = (b.cross ? END : HALF_WIDTH) * scale,
      d = (b.cross ? HALF_WIDTH : END) * scale
    ctx.fillRect(b.x * scale - w, b.z * scale - d, 2 * w, 2 * d)
  }
  ctx.fillStyle = '#d779ff'
  for (const b of launchers)
    ctx.fillRect(b.x * scale - 3, b.z * scale - 3, 6, 6)
  ctx.strokeStyle = '#f23799'
  ctx.lineWidth = 2
  ctx.strokeRect(-168, -168, 336, 336)
  for (const p of s.riders) {
    const color = COLORS[p.color]
    ctx.strokeStyle = color
    ctx.lineWidth = large ? 1.3 : 1.9
    ctx.beginPath()
    let prev
    for (const q of p.trail) {
      if (prev === q.life) ctx.lineTo(q.x * scale, q.z * scale)
      else ctx.moveTo(q.x * scale, q.z * scale)
      prev = q.life
    }
    ctx.stroke()
    if (!p.lives || p.wait) continue
    ctx.save()
    ctx.translate(p.x * scale, p.z * scale)
    ctx.rotate(p.a)
    ctx.fillStyle = color
    ctx.beginPath()
    if (p.id === id || large) {
      const d = large ? 5 : 10
      ctx.moveTo(0, -d)
      ctx.lineTo(d * 0.65, d * 0.75)
      ctx.lineTo(0, d * 0.5)
      ctx.lineTo(-d * 0.65, d * 0.75)
      ctx.closePath()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = p.id === id ? 1.8 : 0.3
      ctx.stroke()
    } else ctx.arc(0, 0, 4.25, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  for (const item of s.pickups) {
    if (item.until) continue
    const pad = PADS[item.pad]
    ctx.save()
    ctx.translate(pad.x * scale, pad.z * scale)
    ctx.fillStyle = POWER[item.type].color
    ctx.strokeStyle = '#070921'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.arc(0, 0, large ? 6 : 11, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fill()
    ctx.fillStyle = '#060e22'
    ctx.font = '900 ' + (large ? 10 : 17) + 'px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText({ turbo: 'ϟ', shield: 'S', jump: '↑' }[item.type], 0, 1)
    ctx.restore()
  }
  ctx.restore()
}
function flatWorld() {
  const c = document.createElement('canvas')
  c.width = c.height = 360
  c.className = 'fallback'
  const context = c.getContext('2d')
  $('scene').replaceChildren(c)
  return {
    draw: (s, id) => map(context, s, id, true),
    dispose: () => c.remove(),
    explode: () => {},
  }
}
// Only live transforms are sent. Remote clients reconstruct each continuous trail.
export function match({ roster, id, room, quality, onEnd, notice }) {
  const host = !room || room.host,
    s = newMatch(roster)
  let world,
    paused = false,
    dead = false,
    raf,
    timer,
    finish,
    follow = id
  try {
    world = createWorld($('scene'), quality)
  } catch {
    notice('WebGL non disponibile. Visuale dall’alto attiva.')
    world = flatWorld()
  }
  let shownLives = -1
  const local = s.riders.find((p) => p.id === id)
  const inputs = room?.inputs || {},
    keys = new Set(),
    seen = new Set()
  let lastTime = performance.now(),
    lastDraw = lastTime,
    accum = 0,
    prevSecond = 5,
    packet = 0,
    lastSent = 0
  $('game').hidden = false
  $('home').hidden = true
  $('feed').textContent = ''
  $('tip').textContent = ''
  $('banner').textContent = ''
  $('hud').style.setProperty('--tone', COLORS[local.color])
  $('radar').hidden = !!document.querySelector('.fallback')
  $('score').innerHTML = s.riders
    .map(
      (p) =>
        '<div style="--c:' +
        COLORS[p.color] +
        '"><span>' +
        p.name +
        '</span><b>3</b></div>',
    )
    .join('')
  $('score').classList.toggle('many', s.riders.length > 10)
  let action = 0,
    previousPower = null
  const activate = () => {
    action++
    control()
  }
  const control = () => {
    const has = (...ks) => ks.some((k) => keys.has(k))
    const input = {
      turn:
        Number(has('ArrowRight', 'KeyD')) - Number(has('ArrowLeft', 'KeyA')),
      throttle: has('ArrowUp', 'KeyW'),
      action,
      brake: has('ArrowDown', 'KeyS'),
    }
    if (!host) room.send({ type: 'input', ...input })
    inputs[id] = input
  }
  const press = (e) => {
    if (document.querySelector('dialog[open]')) return
    if (e.code === 'Escape') {
      e.preventDefault()
      $('pause').click()
      return
    }
    if (
      ![
        'ArrowLeft',
        'ArrowRight',
        'ArrowDown',
        'ArrowUp',
        'KeyE',
        'KeyA',
        'KeyW',
        'KeyS',
        'KeyD',
      ].includes(e.code)
    )
      return
    e.preventDefault()
    if (!keys.has(e.code)) {
      keys.add(e.code)
      if (e.code === 'KeyE') activate()
      else control()
    }
  }
  const release = (e) => {
    if (keys.delete(e.code)) control()
  }
  const clear = () => {
    keys.clear()
    control()
  }
  const abort = new AbortController(),
    opts = { signal: abort.signal }
  window.addEventListener('keydown', press, opts)
  window.addEventListener('keyup', release, opts)
  window.addEventListener('blur', clear, opts)
  $('scene').addEventListener(
    'pointerdown',
    (e) => {
      if (
        e.pointerType !== 'mouse' ||
        e.button !== 0 ||
        document.querySelector('dialog[open]')
      )
        return
      activate()
    },
    opts,
  )
  for (const button of document.querySelectorAll('[data-key]')) {
    button.addEventListener(
      'pointerdown',
      (e) => {
        button.setPointerCapture(e.pointerId)
        keys.add(button.dataset.key)
        if (button.dataset.key === 'KeyE') activate()
        else control()
      },
      opts,
    )
    button.addEventListener(
      'lostpointercapture',
      () => release({ code: button.dataset.key }),
      opts,
    )
  }
  clear()
  const round = (v) => Math.round(v * 1000) / 1000
  function snapshot() {
    return {
      t: round(s.t),
      pads: s.pickups.map((p) => [p.pad, round(p.until)]),
      events: s.events.filter((e) => s.t - e.t < 0.65),
      r: s.riders.map((p) => [
        round(p.x),
        round(p.z),
        round(p.a),
        round(p.speed),
        p.turn,
        p.boost,
        round(p.energy),
        round(p.shield),
        round(p.wait),
        p.life,
        p.lives,
        p.kills,
        round(p.y),
        round(p.pitch),
        p.air,
        p.power,
        round(p.grace),
      ]),
    }
  }
  function frame(data) {
    if (
      dead ||
      !data ||
      !Number.isFinite(data.t) ||
      !Array.isArray(data.r) ||
      data.r.length !== s.riders.length ||
      !data.r.every(
        (row) =>
          Array.isArray(row) &&
          row.length === 17 &&
          Number.isFinite(row[12]) &&
          Number.isFinite(row[13]) &&
          (row[15] === null || Object.hasOwn(POWER, row[15])) &&
          Number.isInteger(row[10]) &&
          row[10] >= 0 &&
          row[10] <= 3,
      ) ||
      !Array.isArray(data.pads) ||
      data.pads.length !== 3 ||
      !data.pads.every(
        (t) =>
          Array.isArray(t) &&
          Number.isInteger(t[0]) &&
          PADS[t[0]] &&
          Number.isFinite(t[1]),
      ) ||
      !Array.isArray(data.events)
    )
      return
    s.t = data.t
    data.pads.forEach(([pad, until], i) =>
      Object.assign(s.pickups[i], { pad, until }),
    )
    s.events = data.events
    packet = performance.now()
    s.riders.forEach((p, i) => {
      const [
        x,
        z,
        a,
        speed,
        turn,
        boost,
        energy,
        shield,
        wait,
        life,
        lives,
        kills,
        y,
        pitch,
        air,
        power,
        grace,
      ] = data.r[i]
      Object.assign(p, {
        x,
        z,
        a,
        speed,
        turn,
        boost,
        energy,
        shield,
        wait,
        life,
        lives,
        kills,
        y,
        pitch,
        air,
        power,
        grace,
      })
      if (lives && !wait && s.t >= 0 && speed > 0)
        p.trail.push({ x, z, y, life, t: s.t })
      while (
        p.trail.length > 215 ||
        (p.trail.length && p.trail[0].t < s.t - LIFE)
      )
        p.trail.shift()
    })
  }
  function draw(now) {
    if (dead) return
    raf = requestAnimationFrame(draw)
    if (paused) return
    const dt = Math.min(0.1, (now - lastDraw) / 1000)
    lastDraw = now
    if (!host && packet && now - packet > 3500) {
      $('banner').textContent = 'Attesa host…'
      engine(0)
      return
    }
    const who = s.riders.find((p) => p.id === follow)
    if (!who?.lives) follow = s.riders.find((p) => p.lives)?.id || id
    for (const e of s.events) {
      if (seen.has(e.id)) continue
      seen.add(e.id)
      const p = s.riders.find((q) => q.id === e.who),
        q = s.riders.find((q) => q.id === e.by)
      if (!p || !q) continue
      world.explode(e, COLORS[p.color], e.who === id)
      tone(160, 0.64, e.who === id ? 0.31 : 0.07, 'sawtooth', 22)
      $('feed').textContent =
        q === p
          ? p.name +
            (e.wall
              ? e.obstacle === 'wall'
                ? ' ha urtato il bordo'
                : ' si è schiantato'
              : ' ha incrociato la propria scia')
          : q.name + ' ha colpito ' + p.name
    }
    if (!s.events.length) $('feed').textContent = ''
    const second = Math.ceil(-s.t)
    if (second !== prevSecond && second >= 0) {
      tone(second ? 420 : 890, 0.24, 0.21)
      prevSecond = second
    }
    $('tip').textContent =
      local.speed === 0 && local.lives && !local.wait && s.t >= 0
        ? 'W / ↑   ·   ACCELERA'
        : ''
    $('banner').textContent =
      s.t < 0
        ? second
        : s.t < 0.65
          ? 'VIA!'
          : !local.lives
            ? 'Eliminato · ' +
              (s.riders.find((p) => p.id === follow)?.name || '')
            : local.wait
              ? 'Rientro in ' + Math.ceil(local.wait)
              : local.grace
                ? 'Protezione rientro'
                : ''
    $('banner').className = s.t < 0.65 ? 'count' : ''
    if (shownLives !== local.lives) {
      shownLives = local.lives
      $('lives').innerHTML =
        '<small>' +
        local.name +
        '</small>' +
        '<i>&#xe2a8;</i>'.repeat(local.lives)
    }
    $('speed').querySelector('strong').textContent =
      local.wait || !local.lives || s.t < 0
        ? '0'
        : Math.round(local.speed * 3.6)
    const effect =
      local.power ||
      (local.shield > 0
        ? 'shield'
        : local.boost
          ? 'turbo'
          : local.air
            ? 'jump'
            : null)
    const power = POWER[effect]
    const fraction = local.power
      ? 1
      : local.shield
        ? local.shield / POWER.shield.duration
        : local.boost
          ? local.energy / 100
          : 0
    const color = power?.color || '#9ab0c9'
    $('hud').style.setProperty('--energy', color)
    $('charge').style.width = fraction * 100 + '%'
    $('energyName').textContent =
      local.wait || !local.lives
        ? ''
        : power
          ? power.name +
            (effect === 'turbo'
              ? ' ' + Math.ceil(local.energy) + '%'
              : local.shield
                ? ' ' + Math.ceil(local.shield) + 's'
                : '')
          : 'Nessuna energia'
    $('useKey').hidden = !local.power || !!local.wait || !local.lives
    $('activate').disabled = !local.power || !!local.wait || !local.lives
    $('activate').ariaLabel = local.power
      ? 'Usa ' + power.name
      : 'Energia non disponibile'
    if (local.power !== previousPower) {
      if (!local.wait && local.lives)
        tone(
          local.power ? 825 : 540,
          0.29,
          0.26,
          'triangle',
          local.power ? 1480 : 1150,
        )
      previousPower = local.power
    }
    s.riders.forEach((p, i) => {
      $('score').children[i].lastChild.textContent = p.lives
    })
    engine(local.wait || !local.lives || s.t < 0 ? 0 : local.speed)
    map(radar, s, follow)
    if (host || s.t < 0 || !packet) world.draw(s, follow, dt)
    else {
      const lag = Math.min(0.08, Math.max(0, (now - packet) / 1000))
      const riders = s.riders.map((p) => {
        if (!p.lives || p.wait) return p
        const a = p.a + lag * p.turn * (p.boost ? 1.69 : 2.24)
        return {
          ...p,
          a,
          x: p.x + lag * p.speed * Math.sin(a),
          z: p.z - lag * p.speed * Math.cos(a),
        }
      })
      world.draw({ ...s, riders }, follow, dt)
    }
  }
  function update() {
    const time = performance.now()
    const elapsed = Math.min(0.25, (time - lastTime) / 1000)
    lastTime = time
    if (paused || dead || s.finished) return
    accum += elapsed
    while (accum >= STEP && !s.finished) {
      step(s, inputs)
      accum -= STEP
    }
    if (room && room.peers.size && (s.finished || time - lastSent >= 46)) {
      room.broadcast({ type: 'frame', data: snapshot() })
      lastSent = time
    }
    if (s.finished) {
      finish = setTimeout(() => {
        const results = s.riders
          .map(({ name, lives, kills, color, id }) => ({
            name,
            lives,
            kills,
            color,
            id,
          }))
          .sort((a, b) => b.lives - a.lives || b.kills - a.kills)
        if (room) {
          room.phase = 'end'
          room.broadcast({ type: 'end', data: results })
        }
        onEnd(results)
      }, 950)
    }
  }
  if (host) timer = setInterval(update, 1000 / 90)
  raf = requestAnimationFrame(draw)
  return {
    frame,
    pause(on) {
      clear()
      paused = on && !room
      if (paused) engine(0)
    },
    left(id) {
      const p = s.riders.find((p) => p.id === id)
      if (p) p.lives = 0
    },
    stop() {
      dead = true
      abort.abort()
      clearTimeout(finish)
      clearInterval(timer)
      cancelAnimationFrame(raf)
      world.dispose()
      engine(0)
      $('game').hidden = true
      $('home').hidden = false
    },
  }
}
