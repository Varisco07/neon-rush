export const HUES = [
  0, 135, 222, 289, 85, 173, 35, 245, 330, 98, 204, 266, 10, 124, 219, 170, 35,
  303, 65, 0,
]
export const COLORS = [
  '#13f5ff',
  '#ff2997',
  '#ff711f',
  '#50ff69',
  '#ac6bff',
  '#ff3854',
  '#388dff',
  '#ffe12f',
  '#00ffbd',
  '#db27ff',
  '#ff994c',
  '#bdff20',
  '#98edff',
  '#ff84dc',
  '#ffc18e',
  '#ff8d8d',
  '#84a4ff',
  '#00c97b',
  '#6c40ff',
  '#ffffff',
]
export const MAX_PLAYERS = COLORS.length
export const COLOR_NAMES = [
  'Ciano',
  'Rosa',
  'Arancio',
  'Verde',
  'Viola',
  'Rosso',
  'Blu',
  'Giallo',
  'Menta',
  'Magenta',
  'Mandarino',
  'Lime',
  'Ghiaccio',
  'Orchidea',
  'Pesca',
  'Corallo',
  'Pervinca',
  'Smeraldo',
  'Indaco',
  'Bianco',
]

export const SIZE = 158
export const STEP = 1 / 60
export const LIFE = 10
export const BOT_NAMES = [
  'Vega',
  'Kairo',
  'Rift',
  'Lyra',
  'Nova',
  'Onyx',
  'Zen',
  'Blitz',
  'Sora',
  'Echo',
  'Nyx',
  'Atlas',
  'Iris',
  'Ion',
  'Rei',
  'Odin',
  'Pulse',
  'Lux',
  'Axel',
]
const TAU = Math.PI * 2
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export function clean(name) {
  return (
    String(name ?? '')
      .replace(/[^\p{L}\p{N}_. -]/gu, '')
      .trim()
      .slice(0, 14) || 'Pilota'
  )
}
export function addPilot(roster, id, name, preferred, bot = false) {
  if (roster.length >= COLORS.length) return
  const free = COLORS.map((_, i) => i).filter(
    (i) => !roster.some((p) => p.color === i),
  )
  const p = {
    id,
    name: clean(name),
    color: free.includes(preferred) ? preferred : free[0],
    bot,
  }
  roster.push(p)
  return p
}
export function newMatch(roster) {
  const riders = roster.map((p, i) => {
    const a = (TAU * i) / roster.length
    const radius = roster.length > 10 ? 121 : 95
    return {
      ...p,
      x: Math.sin(a) * radius,
      z: Math.cos(a) * radius,
      a: -a + (roster.length > 6 ? 0.32 : 0),
      speed: 0,
      distance: 0,
      lives: 3,
      kills: 0,
      turn: 0,
      boost: false,
      energy: 1,
      shield: 0,
      wait: 0,
      trail: [],
      life: 0,
    }
  })
  return {
    riders,
    t: -3,
    finished: false,
    events: [],
    tick: 0,
    cells: new Map(),
  }
}
function spawn(p, s) {
  let best = -1
  for (let i = 0; i < 24; i++) {
    const a = TAU * Math.random(),
      r = 50 + Math.random() * 79
    const option = { x: r * Math.sin(a), z: r * Math.cos(a) }
    let score = SIZE - r
    for (const other of s.riders) {
      if (other !== p && other.lives && !other.wait)
        score = Math.min(score, dist(other, option))
      for (let j = 0; j < other.trail.length; j += 5)
        score = Math.min(score, dist(option, other.trail[j]))
    }
    if (score > best) {
      Object.assign(p, option, { a: -a })
      best = score
    }
  }
  Object.assign(p, {
    speed: 0,
    distance: 0,
    turn: 0,
    energy: 1,
    shield: 1.75,
    wait: 0,
    boost: false,
    life: p.life + 1,
    empty: false,
    ai: null,
    goal: null,
  })
}
// The hit test uses the closest point of the segment, including the newest tip.
function hit(x, z, a, b, r) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const u = Math.max(
    0,
    Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
  )
  return (x - a.x - u * dx) ** 2 + (z - a.z - u * dz) ** 2 < r * r
}
// Spatial bins let a full grid of bikes and bots check nearby trail segments only.
// The padding covers both the hit radius and the bot's look-ahead clearance.
const cell = (v) => Math.floor(v / 12)
function indexTrails(s) {
  for (const bucket of s.cells.values()) bucket.length = 0
  for (const owner of s.riders) {
    const t = owner.trail
    for (let i = 0; i < t.length; i++) {
      const a = t[i]
      const b = t[i + 1] || (owner.lives && !owner.wait ? owner : a)
      if (a.life !== b.life) continue
      const x0 = cell(Math.min(a.x, b.x) - 2.4),
        x1 = cell(Math.max(a.x, b.x) + 2.4)
      const z0 = cell(Math.min(a.z, b.z) - 2.4),
        z1 = cell(Math.max(a.z, b.z) + 2.4)
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const key = x * 64 + z
          if (!s.cells.has(key)) s.cells.set(key, [])
          s.cells.get(key).push(owner, a, b)
        }
    }
  }
}
function danger(s, p, x, z, r = 1.28) {
  if (Math.max(Math.abs(x), Math.abs(z)) > SIZE - r) return 'wall'
  const bucket = s.cells.get(cell(x) * 64 + cell(z))
  if (!bucket) return
  for (let i = 0; i < bucket.length; i += 3) {
    const owner = bucket[i],
      a = bucket[i + 1],
      b = bucket[i + 2]
    // Only the ribbon still attached to the rear wheel is safe. Distance
    // instead of a timeout keeps a stopped bike from killing its own pilot.
    if (owner === p && b.life === p.life && p.distance - b.distance < 2.6)
      continue
    if (hit(x, z, a, b, r)) return owner
  }
}
function autopilot(p, s) {
  if (!p.goal || p.goal.until < s.t) {
    const foes = s.riders.filter((q) => q !== p && q.lives && !q.wait)
    const target = foes[Math.floor(Math.random() * foes.length)]
    const lead = target ? Math.random() * 43 : 0
    p.goal = {
      x: target ? target.x + Math.sin(target.a) * lead : 0,
      z: target ? target.z - Math.cos(target.a) * lead : 0,
      until: s.t + 0.6 + Math.random(),
    }
  }
  let best = -Infinity,
    turn = 0
  const desired = Math.atan2(p.goal.x - p.x, p.z - p.goal.z)
  for (const dir of [0, -0.55, 0.55, -1, 1]) {
    let x = p.x,
      z = p.z,
      a = p.a,
      steps = 0
    for (; steps < 13; steps++) {
      if (steps < 7) a += dir * 0.185
      x += Math.sin(a) * 2.65
      z -= Math.cos(a) * 2.65
      if (danger(s, p, x, z, 2.4)) break
    }
    const score =
      Math.cos(desired - a) * 2 +
      steps * 0.7 -
      Math.abs(dir) * 0.2 +
      Math.random() * 0.38
    if (score > best) {
      best = score
      turn = dir
    }
  }
  return { turn, throttle: true, boost: !turn && best > 10 && p.energy > 0.5 }
}
export function step(s, inputs) {
  if (s.finished) return
  s.t += STEP
  s.tick++
  if (s.t < 0) return
  for (const p of s.riders) {
    while (p.trail.length && p.trail[0].t < s.t - LIFE) p.trail.shift()
    if (!p.lives) continue
    if (p.wait > 0) {
      p.wait -= STEP
      if (p.wait <= 0) spawn(p, s)
      continue
    }
    p.shield = Math.max(0, p.shield - STEP)
    if (p.bot && (!p.ai || s.tick % 9 === p.color % 9)) p.ai = autopilot(p, s)
    const input = (p.bot ? p.ai : inputs[p.id]) || {}
    p.turn = Math.max(-1, Math.min(1, input.turn || 0))
    p.boost = !input.brake && !!input.boost && p.energy > 0.01 && !p.empty
    p.energy = Math.max(
      0,
      Math.min(1, p.energy + STEP * (p.boost ? -0.46 : 0.16)),
    )
    if (p.energy < 0.012) p.empty = true
    if (p.energy > 0.32) p.empty = false
    const target = input.brake ? 0 : p.boost ? 51 : input.throttle ? 31 : 0
    const rate = input.brake ? 0.17 : target ? 0.105 : 0.038
    p.speed += (target - p.speed) * rate
    if (p.speed < 0.18) p.speed = 0
    p.a += p.turn * STEP * (p.boost ? 1.69 : 2.24)
    const last = p.trail.at(-1)
    if (
      p.speed &&
      (!last ||
        last.life !== p.life ||
        (s.tick % 3 === 0 && p.distance - last.distance > 0.13))
    )
      p.trail.push({
        x: p.x,
        z: p.z,
        t: s.t,
        life: p.life,
        distance: p.distance,
      })
    p.distance += p.speed * STEP
    p.x += Math.sin(p.a) * p.speed * STEP
    p.z -= Math.cos(p.a) * p.speed * STEP
  }
  indexTrails(s)
  const crashes = []
  for (const p of s.riders) {
    if (!p.lives || p.wait || p.shield > 0) continue
    const source = danger(s, p, p.x, p.z)
    if (source) crashes.push([p, source])
  }
  for (const [p, source] of crashes) {
    p.lives--
    const wall = source === 'wall'
    if (!wall && source !== p) source.kills++
    p.wait = p.lives ? 2.45 : 0
    p.boost = false
    s.events.push({
      id: s.tick + '-' + p.id,
      who: p.id,
      by: wall ? p.id : source.id,
      wall,
      x: p.x,
      z: p.z,
      t: s.t,
    })
  }
  s.events = s.events.filter((e) => e.t > s.t - 3)
  if (s.riders.filter((p) => p.lives > 0).length <= 1) s.finished = true
}
