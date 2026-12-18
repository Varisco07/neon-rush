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

import {
  SIZE,
  solid,
  surface,
  arenaFor,
  GRID_SLOTS,
  newPickups,
} from './map.js'
import {
  energyState,
  refreshPickups,
  collect,
  updatePower,
  moveVertical,
} from './energy.js'
export { SIZE }
export const STEP = 1 / 60
// User-facing speed limits in km/h. Physics and remote prediction use m/s.
export const KMH = { min: 90, max: 225, turbo: 324 }
export const SPEED = {
  min: KMH.min / 3.6,
  max: KMH.max / 3.6,
  turbo: KMH.turbo / 3.6,
}
export const turnRate = (boost) => (boost ? 2.95 : 3.42)
export const LIFE = 5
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
// A single rotation is chosen by the host and shared before countdown.
export function randomGrid(previous = -1, random = Math.random) {
  const count = GRID_SLOTS
  if (previous < 0) return Math.floor(random() * count)
  return (previous + 1 + Math.floor(random() * (count - 1))) % count
}
export function newMatch(roster, grid = randomGrid(), lives = 3) {
  const arena = arenaFor(roster.length)
  // In a crowd, bots follow their own lane before chasing another rider.
  // The usual look-ahead still lets them dodge an unexpected crossing.
  const launchTime = Math.min(2.5, (roster.length - 6) * 0.18)
  const riders = roster.map((p, i) => {
    const slot =
      (Math.floor((i * GRID_SLOTS) / roster.length) + grid) % GRID_SLOTS
    const start = arena.starts[slot]
    const goal =
      p.bot && launchTime > 0
        ? {
            x: start.x + Math.sin(start.a) * arena.size,
            z: start.z - Math.cos(start.a) * arena.size,
            until: launchTime,
          }
        : null
    return {
      ...p,
      slot,
      ...start,
      goal,
      ...energyState(),
      speed: 0,
      distance: 0,
      lives,
      kills: 0,
      deaths: 0,
      survival: 0,
      topSpeed: 0,
      powers: 0,
      retired: false,
      turn: 0,
      wait: 0,
      trail: [],
      life: 0,
    }
  })
  return {
    riders,
    arena,
    t: -3,
    finished: false,
    events: [],
    tick: 0,
    cells: new Map(),
    pickups: newPickups(),
  }
}
function spawn(p, s) {
  // Randomize among clear sectors, keeping a fallback if the arena is full.
  let best = -1,
    fallback
  const clear = []
  for (const [slot, option] of s.arena.starts.entries()) {
    if (slot === p.slot) continue
    let clearance = Infinity
    for (const other of s.riders) {
      if (other !== p && other.lives && !other.wait) {
        clearance = Math.min(clearance, dist(other, option) / 2)
      }
      // Even at turbo speed the gap between samples is at most 4.5 m.
      for (const pt of other.trail) {
        const dx = option.x - pt.x,
          dz = option.z - pt.z
        if (Math.abs(dx) < 12 && Math.abs(dz) < 12)
          clearance = Math.min(clearance, Math.hypot(dx, dz))
      }
    }
    if (clearance >= 12) clear.push(slot)
    if (clearance > best) {
      best = clearance
      fallback = slot
    }
  }
  const slot = clear.length
    ? clear[Math.floor(Math.random() * clear.length)]
    : fallback
  Object.assign(p, s.arena.starts[slot], { slot })
  Object.assign(p, {
    speed: SPEED.min,
    turn: 0,
    ...energyState(),
    action: p.action,
    grace: 1.75,
    wait: 0,
    obstacle: null,
    life: p.life + 1,

    ai: null,
    goal: null,
  })
}
// The hit test uses the closest point of the segment, including the newest tip.
function hit(x, z, y, a, b, r) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const u = Math.max(
    0,
    Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
  )
  const height = (a.y || 0) * (1 - u) + (b.y || 0) * u
  if (y - height > 1.8 || height - y > 2.2) return false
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
          const key = x * 128 + z
          if (!s.cells.has(key)) s.cells.set(key, [])
          s.cells.get(key).push(owner, a, b)
        }
    }
  }
}
function danger(s, p, x, z, r = 1.28, y = p.y) {
  const obstacle = solid(x, z, r, s.arena.size)
  if (obstacle) return obstacle
  const bucket = s.cells.get(cell(x) * 128 + cell(z))
  if (!bucket) return
  for (let i = 0; i < bucket.length; i += 3) {
    const owner = bucket[i],
      a = bucket[i + 1],
      b = bucket[i + 2]
    // Only the ribbon still attached to the rear wheel is safe. Distance
    // keeps the safe zone the same length at every speed.
    if (owner === p && b.life === p.life && p.distance - b.distance < 2.6)
      continue
    if (
      owner === p &&
      s.t - p.bounceAt < 0.85 &&
      b.t <= p.bounceAt &&
      b.t > p.bounceAt - 1
    )
      continue
    if (hit(x, z, y, a, b, r)) return owner
  }
}
function autopilot(p, s) {
  if (!p.goal || p.goal.until < s.t) {
    const foes = s.riders.filter((q) => q !== p && q.lives && !q.wait)
    const target = foes[Math.floor(Math.random() * foes.length)]
    const closest = s.pickups
      .filter((e) => !e.until)
      .map((e) => s.arena.pads[e.pad])
      .sort((a, b) => dist(p, a) - dist(p, b))[0]
    const lead = target ? Math.random() * 43 : 0
    p.goal = {
      x: target ? target.x + Math.sin(target.a) * lead : 0,
      z: target ? target.z - Math.cos(target.a) * lead : 0,
      until: s.t + 0.6 + Math.random(),
    }
    if (!p.power && closest && dist(p, closest) < 80)
      p.goal = { ...closest, until: s.t + 0.8 }
  }
  let best = -Infinity,
    turn = 0
  const desired = Math.atan2(p.goal.x - p.x, p.z - p.goal.z)
  for (const dir of [0, -0.55, 0.55, -1, 1]) {
    let x = p.x,
      z = p.z,
      y = p.y,
      a = p.a,
      steps = 0
    for (; steps < 13; steps++) {
      if (steps < 7)
        a +=
          (dir * turnRate(p.boost) * 2.65) / (p.boost ? SPEED.turbo : SPEED.max)
      x += Math.sin(a) * 2.65
      z -= Math.cos(a) * 2.65
      // Project each sample onto the road, so a climb looks different
      // from striking a ramp side or crossing a trail during a jump.
      const next = surface(x, z, s.arena.launchers).height
      if (next > y + 0.65) break
      y = Math.max(next, y - 0.92)
      if (danger(s, p, x, z, 2.4, y)) break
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
  const risk = danger(s, p, p.x + Math.sin(p.a) * 11, p.z - Math.cos(p.a) * 11)
  const use =
    p.power === 'turbo' ? !turn && best > 10 : risk && typeof risk === 'object'
  return { turn, throttle: true, action: use ? p.action + 1 : p.action }
}
export function step(s, inputs) {
  if (s.finished) return
  s.t += STEP
  s.tick++
  if (s.t < 0) return
  refreshPickups(s)
  for (const p of s.riders) {
    while (p.trail.length && p.trail[0].t <= s.t - LIFE) p.trail.shift()
    if (!p.lives) continue
    p.survival = s.t
    if (p.wait > 0) {
      p.wait -= STEP
      if (p.wait <= 0) spawn(p, s)
      continue
    }
    if (p.bot && (!p.ai || s.tick % 9 === p.color % 9)) p.ai = autopilot(p, s)
    const input = (p.bot ? p.ai : inputs[p.id]) || {}
    p.turn = Math.max(-1, Math.min(1, input.turn || 0))
    if (updatePower(p, input.action, STEP)) p.powers++
    const from = surface(p.x, p.z, s.arena.launchers)
    const target = input.brake
      ? SPEED.min
      : p.boost
        ? SPEED.turbo
        : input.throttle
          ? SPEED.max
          : SPEED.min
    const rate = input.brake ? 0.17 : target > SPEED.min ? 0.105 : 0.038
    p.speed = Math.max(SPEED.min, p.speed)
    p.speed += (target - p.speed) * rate
    if (Math.abs(target - p.speed) < 0.01) p.speed = target
    p.a += p.turn * STEP * turnRate(p.boost)
    sampleTrail(p, s)
    p.topSpeed = Math.max(p.topSpeed, p.speed)
    p.distance += p.speed * STEP
    p.x += Math.sin(p.a) * p.speed * STEP
    p.z -= Math.cos(p.a) * p.speed * STEP
    // Reflect only the velocity component normal to each wall.
    const edge = s.arena.size - 1.3
    if (Math.abs(p.x) > edge || Math.abs(p.z) > edge) {
      let vx = Math.sin(p.a),
        vz = -Math.cos(p.a)
      if (Math.abs(p.x) > edge) {
        const side = Math.sign(p.x)
        p.x = side * edge
        vx = -side * Math.abs(vx) * 0.92
      }
      if (Math.abs(p.z) > edge) {
        const side = Math.sign(p.z)
        p.z = side * edge
        vz = -side * Math.abs(vz) * 0.92
      }
      // Deflect square hits slightly to clear the incoming trail.
      if (Math.abs(vx) < 0.12) vx = (vx < 0 ? -1 : 1) * 0.12
      if (Math.abs(vz) < 0.12) vz = (vz < 0 ? -1 : 1) * 0.12
      p.speed = Math.max(SPEED.min, p.speed * Math.min(1, Math.hypot(vx, vz)))
      p.a = Math.atan2(vx, -vz)
      // A perpendicular impact retraces the incoming ribbon.
      p.bounceAt = s.t
    }
    p.obstacle = moveVertical(p, from, STEP, s.arena.launchers)
    collect(p, s)
  }
  resolveCrashes(s)
  if (s.riders.filter((p) => p.lives > 0).length <= 1) s.finished = true
}

export function sampleTrail(p, s) {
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
      y: p.y,
      t: s.t,
      life: p.life,
      distance: p.distance,
    })
}

export function resolveCrashes(s) {
  indexTrails(s)
  const crashes = []
  for (const p of s.riders) {
    if (!p.lives || p.wait || p.finish) continue
    const source = p.obstacle || danger(s, p, p.x, p.z, 1.28)
    if (!source) {
      p.blocked = null
      continue
    }
    if (typeof source !== 'string') {
      if (p.grace > 0 || p.blocked === source.id) continue
      if (p.shield > 0) {
        p.shield = 0
        p.blocked = source.id
        continue
      }
    }
    crashes.push([p, source])
  }
  for (const [p, source] of crashes) {
    p.lives--
    p.deaths++
    const wall = typeof source === 'string'
    if (!wall && source !== p) source.kills++
    p.wait = p.lives ? 2.45 : 0
    p.boost = false
    p.power = null
    p.energy = p.shield = 0
    s.events.push({
      id: s.tick + '-' + p.id,
      who: p.id,
      by: wall ? p.id : source.id,
      wall,
      obstacle: wall ? source : null,
      x: p.x,
      y: p.y,
      z: p.z,
      t: s.t,
    })
  }
  s.events = s.events.filter((e) => e.t > s.t - 3)
}
