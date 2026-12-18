import { newRace, raceStep, raceOrder } from './race.js'
import { route, raceHud } from './raceHud.js'
import { COLORS, SPEED, STEP, LIFE, turnRate, step, newMatch } from './sim.js'
import { POWER, RAMP } from './map.js'
import { symbols, cells } from './effects.js'
import { createWorld } from './world.js'
import { standings } from './results.js'
import { tone, engine } from './audio.js'
const $ = (id) => document.getElementById(id)
const radar = $('radar').getContext('2d')
function map(ctx, s, id, large = false) {
  const scale = 168 / s.arena.size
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
  ctx.fillStyle = '#b469ff77'
  for (const ramp of s.arena.launchers) {
    const w = scale * (ramp.cross ? RAMP.halfLength : RAMP.halfWidth)
    const h = scale * (ramp.cross ? RAMP.halfWidth : RAMP.halfLength)
    ctx.fillRect(ramp.x * scale - w, ramp.z * scale - h, 2 * w, 2 * h)
  }
  if (s.arena.race) route(ctx, scale, s.arena)
  else {
    ctx.strokeStyle = '#48deff55'
    ctx.beginPath()
    ctx.arc(0, 0, s.arena.dialRadius * scale, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = '#f23799'
    ctx.lineWidth = 2
    ctx.strokeRect(-168, -168, 336, 336)
  }
  const cell = symbols.naturalHeight
  for (const item of s.pickups) {
    if (item.until || !cell) continue
    if (s.arena.race && !large) continue
    const pad = s.arena.pads[item.pad]
    const r = large ? 10 : 17
    ctx.drawImage(
      symbols,
      cells[item.type] * cell,
      0,
      cell,
      cell,
      pad.x * scale - r,
      pad.z * scale - r,
      r * 2,
      r * 2,
    )
  }
  for (const event of s.events) {
    const t = (s.t - event.t) / 0.9
    if (t < 0 || t >= 1) continue
    const rider = s.riders.find((p) => p.id === event.who)
    if (!rider) continue
    ctx.strokeStyle = COLORS[rider.color]
    ctx.lineWidth = 2.2
    ctx.globalAlpha = 1 - t
    ctx.beginPath()
    ctx.arc(
      event.x * scale,
      event.z * scale,
      3 + 14 * Math.sqrt(t),
      0,
      Math.PI * 2,
    )
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  for (const p of s.riders) {
    if (s.qualifying && p.id !== id) continue
    const color = COLORS[p.color]
    ctx.strokeStyle = color
    ctx.lineWidth = large ? 1.3 : 1.9
    ctx.beginPath()
    let prev,
      opacity = 1
    for (const q of p.trail) {
      const next = Math.max(
        0.32,
        Math.min(
          1,
          0.32 + Math.floor((q.t + (s.arena.life ?? LIFE) - s.t) * 2) * 0.085,
        ),
      )
      if (next !== opacity) {
        ctx.stroke()
        ctx.beginPath()
        opacity = ctx.globalAlpha = next
      }
      if (prev?.life === q.life) {
        ctx.moveTo(prev.x * scale, prev.z * scale)
        ctx.lineTo(q.x * scale, q.z * scale)
      }
      prev = q
    }
    ctx.stroke()
    ctx.globalAlpha = 1
    if (!p.lives || p.wait || (p.finish && p.id !== id)) continue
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
export function match({
  roster,
  grid,
  id,
  room,
  race = false,
  index = 0,
  quality,
  onEnd,
  notice,
}) {
  const host = !room || room.host,
    s = race
      ? newRace(roster, grid, room?.laps, index)
      : newMatch(roster, grid, room?.lives)
  let world,
    paused = false,
    dead = false,
    raf,
    timer,
    finish,
    holdUntil = 0,
    follow = id
  try {
    world = createWorld($('scene'), quality, s.arena)
  } catch {
    notice('WebGL non disponibile. Visuale dall’alto attiva.')
    world = flatWorld()
  }
  let shownLives = -1,
    shownRemaining = -1
  const mobile = matchMedia('(pointer: coarse)').matches
  let radarTime = -Infinity
  const local = s.riders.find((p) => p.id === id)
  const inputs = room?.inputs || {},
    keys = new Set(),
    touches = new Map(),
    seen = new Set()
  let lastTime = performance.now(),
    lastDraw = lastTime,
    accum = 0,
    prevSecond = 5,
    packet = 0,
    lastSent = 0
  $('game').classList.toggle('gp', race)
  $('timing').hidden = !race
  $('gridBoard').hidden = true
  $('gridBoard').replaceChildren()
  delete $('score').dataset.rows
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
        '</span><b>' +
        p.lives +
        '</b></div>',
    )
    .join('')
  $('score').classList.toggle('many', !race && s.riders.length > 10)
  let action = 0,
    previousPower = null
  const activate = () => {
    action++
    control()
  }
  const control = () => {
    const held = new Set(keys)
    for (const button of touches.values()) held.add(button.dataset.key)
    const has = (...ks) => ks.some((k) => held.has(k))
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
    for (const button of touches.values()) button.classList.remove('held')
    touches.clear()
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
  // A second finger can hold the same pedal. Only release it when both lift.
  const unhold = (pointerId) => {
    const button = touches.get(pointerId)
    if (!button) return false
    touches.delete(pointerId)
    if (![...touches.values()].includes(button)) button.classList.remove('held')
    return true
  }
  const hold = (id, button) => {
    touches.set(id, button)
    button.classList.add('held')
    if (button.dataset.key === 'KeyE') activate()
    else control()
  }
  const lift = (e) => {
    if (unhold(e.pointerId)) control()
  }
  const touch = $('touch')
  touch.addEventListener(
    'pointerdown',
    (e) => {
      const button = e.target.closest('button[data-key]')
      if (!button || button.disabled || e.button !== 0) return
      button.setPointerCapture(e.pointerId)
      hold(e.pointerId, button)
    },
    opts,
  )
  touch.addEventListener(
    'pointermove',
    (e) => {
      const current = touches.get(e.pointerId)
      if (
        !current ||
        e.pointerType !== 'touch' ||
        !current.dataset.key.startsWith('Arrow')
      )
        return
      const next = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest('button[data-key^="Arrow"]')
      if (next && current !== next) {
        unhold(e.pointerId)
        hold(e.pointerId, next)
      }
    },
    opts,
  )
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    touch.addEventListener(name, lift, opts)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) clear()
    },
    opts,
  )
  clear()
  const round = (v) => Math.round(v * 1000) / 1000
  function snapshot() {
    return {
      t: round(s.t),
      ...(race
        ? {
            qualifying: s.qualifying,
            deadline: s.deadline,
            gp: s.riders.map((p) => [
              round(p.progress),
              round(p.lane),
              p.grid,
              p.qual,
              p.finish,
              p.best,
              round(p.lapStart),
              round(p.kick),
              p.retired,
            ]),
          }
        : {}),
      pads: s.pickups.map((p) => [p.pad, round(p.until)]),
      events: s.events.filter((e) => s.t - e.t < 0.65),
      r: s.riders.map((p) => [
        round(p.x),
        round(p.z),
        round(p.a),
        round(p.speed),
        round(p.turn),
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
          row[10] <= (race ? 3 : (room?.lives ?? 3)),
      ) ||
      !Array.isArray(data.pads) ||
      data.pads.length !==
        (race ? (data.qualifying ? 0 : s.arena.pads.length) : 3) ||
      (race &&
        (typeof data.qualifying !== 'boolean' ||
          !Array.isArray(data.gp) ||
          data.gp.length !== s.riders.length ||
          !data.gp.every(
            (row) =>
              Array.isArray(row) &&
              row.length === 9 &&
              row
                .slice(0, 8)
                .every(
                  (n, i) =>
                    Number.isFinite(n) || (i >= 3 && i <= 5 && n === null),
                ) &&
              typeof row[8] === 'boolean',
          ))) ||
      !data.pads.every(
        (t) =>
          Array.isArray(t) &&
          Number.isInteger(t[0]) &&
          s.arena.pads[t[0]] &&
          Number.isFinite(t[1]),
      ) ||
      !Array.isArray(data.events)
    )
      return
    if (race) {
      if (s.qualifying && !data.qualifying)
        s.pickups = s.arena.pads.map(({ type }, pad) => ({
          type,
          pad,
          until: 0,
        }))
      s.qualifying = data.qualifying
      s.deadline = data.deadline
      data.gp.forEach(
        (
          [progress, lane, grid, qual, finish, best, lapStart, kick, retired],
          i,
        ) =>
          Object.assign(s.riders[i], {
            progress,
            lane,
            grid,
            qual,
            finish,
            best,
            lapStart,
            kick,
            retired,
          }),
      )
    }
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
      if (!s.qualifying && !p.finish && lives && !wait && s.t >= 0 && speed > 0)
        p.trail.push({ x, z, y, life, t: s.t })
      while (
        p.trail.length > 215 ||
        (p.trail.length && p.trail[0].t <= s.t - (s.arena.life ?? LIFE))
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
    if (race && local.finish && !s.qualifying) {
      follow =
        raceOrder(s.riders).find((p) => !p.finish && !p.retired)?.id || id
    }
    const who = s.riders.find((p) => p.id === follow)
    for (const e of s.events) {
      if (seen.has(e.id)) continue
      seen.add(e.id)
      const p = s.riders.find((q) => q.id === e.who),
        q = s.riders.find((q) => q.id === e.by)
      if (!p || !q) continue
      if (e.who === follow) holdUntil = now + 1000
      world.explode(e, COLORS[p.color], e.who === id, p)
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
    if (!who?.lives && now >= holdUntil)
      follow = s.riders.find((p) => p.lives)?.id || id
    if (!s.events.length) $('feed').textContent = ''
    const second = Math.ceil(-s.t)
    if (second !== prevSecond && second >= 0 && second <= 3) {
      tone(second ? 420 : 890, 0.24, 0.21)
      prevSecond = second
    }
    $('tip').textContent =
      local.lives &&
      !local.wait &&
      s.t >= -2.8 &&
      s.t < 1.8 &&
      local.speed <= SPEED.min
        ? 'W / ↑   ·   ACCELERA'
        : ''
    $('banner').textContent =
      s.t < 0
        ? second
        : s.t < 0.65
          ? 'VIA!'
          : !local.lives
            ? follow === id
              ? 'Eliminato'
              : 'Eliminato · ' +
                (s.riders.find((p) => p.id === follow)?.name || '')
            : local.wait
              ? 'Rientro in ' + Math.ceil(local.wait)
              : local.grace
                ? 'Protezione rientro'
                : ''
    $('banner').className = s.t < 0.65 ? 'count' : ''
    if (!race && shownLives !== local.lives) {
      shownLives = local.lives
      $('lives').innerHTML =
        '<small>' +
        local.name +
        '</small>' +
        (local.lives > 4
          ? '<i>&#xe2a8;</i> × ' + local.lives
          : '<i>&#xe2a8;</i>'.repeat(local.lives))
    }
    const remaining = s.riders.reduce(
      (n, rider) => n + Number(rider.lives > 0),
      0,
    )
    if (remaining !== shownRemaining) {
      shownRemaining = remaining
      $('remaining').querySelector('span').textContent =
        remaining + ' / ' + s.riders.length
      $('remaining').ariaLabel = remaining + ' piloti ancora in gara'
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
    $('speed').classList.toggle(
      'energized',
      !!power && !!local.lives && !local.wait,
    )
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
    if (local.power)
      $('activate').style.setProperty('--pos', cells[local.power] * 50 + '%')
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
    if (race) raceHud(s, local)
    else
      s.riders.forEach((p, i) => {
        $('score').children[i].lastChild.textContent = p.lives
      })
    engine(local.wait || !local.lives || s.t < 0 ? 0 : local.speed)
    if (!mobile || now - radarTime >= 50) {
      map(radar, s, follow)
      radarTime = now
    }
    if (host || s.t < 0 || !packet) world.draw(s, follow, dt)
    else {
      const lag = Math.min(0.08, Math.max(0, (now - packet) / 1000))
      const riders = s.riders.map((p) => {
        if (!p.lives || p.wait || p.finish) return p
        const a = p.a + lag * p.turn * (race ? 1.4 : turnRate(p.boost))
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
    // When every human has crossed, settle the bots without making the
    // players watch another lap. Leave the starting countdown in real time.
    const botsOnly =
      race &&
      s.qualifying &&
      s.t >= 0 &&
      s.riders.every((p) => p.bot || p.finish || p.retired)
    accum += elapsed * (botsOnly ? 8 : 1)
    while (accum >= STEP && !s.finished) {
      if (race) raceStep(s, inputs)
      else step(s, inputs)
      accum -= STEP
      if (botsOnly && s.t < 0) accum = 0
    }
    if (room && room.peers.size && (s.finished || time - lastSent >= 46)) {
      room.broadcast({ type: 'frame', data: snapshot() })
      lastSent = time
    }
    if (s.finished) {
      finish = setTimeout(() => {
        const results = standings(s.riders)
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
      if (p?.lives && !s.finished) {
        if (race && !s.qualifying && p.finish) return
        p.retired = true
        p.lives = 0
      }
    },
    stop() {
      dead = true
      abort.abort()
      for (const button of touches.values()) button.classList.remove('held')
      touches.clear()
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
