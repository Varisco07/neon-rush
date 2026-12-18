import { newMatch, sampleTrail, SPEED, STEP } from './sim.js'
import { energyState, updatePower, collect, moveVertical } from './energy.js'
import { circuit, LAPS, LIMIT, GRID_TIME, boosts, gridSpot } from './circuit.js'

const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x))
function place(p, { track }) {
  const { x, z, a } = track(p.progress, p.lane)
  p.x = x
  p.z = z
  p.a = a + Math.atan2(p.slide, p.speed || SPEED.min)
}

export function newRace(roster, grid = 0, laps = LAPS, index = 0) {
  const s = newMatch(roster, grid)
  s.arena = circuit(index)
  s.laps = laps
  s.qualifying = true
  s.pickups = []
  for (const p of s.riders) {
    Object.assign(p, {
      progress: 0,
      lane: 0,
      slide: 0,
      qual: null,
      finish: null,
      grid: 0,
      lapStart: 0,
      best: null,
      kick: 0,
      pace: 0.83 + ((p.color * 7 + grid) % 13) * 0.009,
    })
    place(p, s.arena)
  }
  return s
}

export function raceOrder(riders) {
  return [...riders].sort(
    (a, b) =>
      Number(a.retired) - Number(b.retired) ||
      (a.finish ?? Infinity) - (b.finish ?? Infinity) ||
      b.progress - a.progress ||
      a.grid - b.grid ||
      a.color - b.color,
  )
}
function formGrid(s) {
  const order = raceOrder(s.riders)
  for (const [i, p] of order.entries()) {
    if (p.retired) continue
    Object.assign(p, energyState(), gridSpot(i), {
      completed: 0,
      grid: i + 1,
      qual: p.finish,
      finish: null,
      slide: 0,
      speed: 0,
      turn: 0,
      trail: [],
      distance: 0,
      topSpeed: 0,
      life: p.life + 1,
      grace: 0,
      lapStart: 0,
      kick: 0,
    })
    place(p, s.arena)
  }
  s.pickups = s.arena.pads.map(({ type }, pad) => ({ type, pad, until: 0 }))
  s.qualifying = false
  s.t = -GRID_TIME
}

function bot(p, s) {
  const { track, wrap, LENGTH } = s.arena
  const d = wrap(p.progress)
  const ahead = track(d + 24).bend
  let target =
    clamp(ahead * 350, 8) * p.pace + Math.sin(d * 0.017 + p.color * 3) * 3
  if (!s.qualifying) {
    const next = s.arena.pads.find((k) => k.d > d && k.d < d + 64)
    if (next && !p.power)
      target = (((p.color + Math.floor(p.progress / LENGTH)) % 3) - 1) * 10
    // Leave the line of the rider ahead instead of following their ribbon.
    for (const q of s.riders) {
      if (q === p || !q.lives || q.finish || q.wait) continue
      const gap = wrap(q.progress - p.progress)
      if (
        gap > 55 ||
        gap < 1 ||
        (Math.abs(q.lane - target) > 4 && Math.abs(q.lane - p.lane) > 3)
      )
        continue
      target = clamp(
        q.lane + (q.lane > 8 || (q.lane > -8 && p.color % 2) ? -7 : 7),
        14,
      )
    }
    if (s.t < 3) target = -14 + ((p.grid * 7) % 20) * 1.45
  }
  return {
    throttle: true,
    turn: clamp((target - p.lane) * 0.4, 1),
    action:
      p.power && (p.power !== 'turbo' || Math.abs(ahead) < 0.011)
        ? p.action + 1
        : p.action,
  }
}

function drive(s, p, input) {
  const { track, wrap, LENGTH } = s.arena
  const prev = p.progress,
    d = wrap(prev)
  const { bend } = track(d)
  const turn = clamp(input.turn || 0, 1)
  if (updatePower(p, input.action, STEP)) {
    p.powers++
    if (p.air) p.kick = 1.6
  }
  p.kick = Math.max(0, p.kick - STEP)
  for (const [at, lane] of boosts) {
    if (
      d >= at * LENGTH &&
      d < at * LENGTH + 12 &&
      Math.abs(p.lane - lane) < 4.5 &&
      !p.air
    )
      p.kick = 0.85
  }
  const target = input.brake
    ? 0
    : p.boost
      ? SPEED.turbo
      : p.kick
        ? 77
        : input.throttle
          ? SPEED.max * (p.bot ? p.pace : 1)
          : 0
  p.speed +=
    (target - p.speed) * (input.brake ? 0.16 : target > p.speed ? 0.054 : 0.035)
  if (p.speed < 0.05) p.speed = 0
  if (p.bot) {
    const drift = clamp(bend * p.speed * p.speed * 0.115, 18)
    // Pull away from the rail when the steering control is released.
    const assist = (p.lane - clamp(p.lane, 13.4)) * 1.75 * (1 - Math.abs(turn))
    p.slide +=
      (turn * (input.brake ? 17 : 23) - drift - assist - p.slide) * 0.16
    p.slide = clamp(p.slide, p.speed * 0.8)
    p.lane += p.slide * STEP
    if (Math.abs(p.lane) >= LIMIT) {
      p.lane = clamp(p.lane, LIMIT)
      p.slide = 0
      p.speed = Math.max(SPEED.min, p.speed * 0.94)
    }
    const forward = Math.sqrt(Math.max(0, p.speed ** 2 - p.slide ** 2))
    // An inside line travels fewer metres through the same bend.
    p.progress += (forward * STEP) / Math.max(0.58, 1 - bend * p.lane)
    p.turn = clamp(turn * 0.7 + bend * p.speed * 0.53, 1)

    place(p, s.arena)
  } else {
    // Only steering and impacts change the heading. Project the velocity onto the
    // road frame for timing, without rotating the bike along the centreline.
    p.turn = turn
    p.a += turn * STEP * 2.35
    const heading = p.a - track(prev).a
    const lateral = Math.sin(heading) * p.speed * STEP
    const next = p.lane + lateral
    p.lane = clamp(next, LIMIT)
    if (Math.abs(next) > LIMIT) {
      // Reflect the normal velocity, preserving momentum along the rail.
      const side = Math.sign(next)
      const normal = Math.abs(Math.sin(heading))
      const protectedHit = p.shield > 0
      const restitution = protectedHit ? 1 : 0.92
      const rebound = -side * normal * restitution
      const tangent = Math.cos(heading)
      p.a = track(prev).a + Math.atan2(rebound, tangent)
      p.speed *= Math.hypot(rebound, tangent)
      p.lane = side * (LIMIT - Math.abs(next - side * LIMIT) * restitution)
      p.progress += (tangent * p.speed * STEP) / (1 - bend * p.lane)
      if (protectedHit) {
        p.shield = 0
        p.kick = 1.6
      }
    } else {
      p.progress += (Math.cos(heading) * p.speed * STEP) / (1 - bend * p.lane)
    }
    const pos = track(p.progress, p.lane)
    p.x = pos.x
    p.z = pos.z
  }
  p.distance += p.speed * STEP
  p.topSpeed = Math.max(p.topSpeed, p.speed)
  p.survival = s.t
  moveVertical(p, { height: 0 }, STEP, s.arena.launchers)
  if (!s.qualifying) collect(p, s)
  const lap = Math.floor(p.progress / LENGTH)
  if (lap > (p.completed || 0) && lap > Math.floor(prev / LENGTH)) {
    p.completed = lap
    const crossed =
      s.t - (STEP * (p.progress - lap * LENGTH)) / (p.progress - prev)
    if (!s.qualifying) {
      p.best = Math.min(p.best ?? Infinity, crossed - p.lapStart)
      p.lapStart = crossed
    }
    if (s.qualifying || lap === s.laps) {
      p.energy = p.shield = p.grace = 0
      p.boost = false
      p.power = null
      p.finish = crossed
      if (!s.qualifying)
        s.deadline = Math.min(s.deadline ?? Infinity, crossed + 30)
      p.speed = 0
      p.turn = 0
    }
  }
}

export function raceStep(s, inputs) {
  if (s.finished) return
  s.t += STEP
  s.tick++
  if (s.t < 0) return
  if (s.deadline && s.t >= s.deadline) {
    s.finished = true
    return
  }
  for (const p of s.riders) {
    while (p.trail.length && p.trail[0].t <= s.t - s.arena.life) p.trail.shift()
    if (!p.lives || p.finish) continue
    if (!s.qualifying) sampleTrail(p, s)
    drive(s, p, p.bot ? bot(p, s) : inputs[p.id] || {})
  }

  if (s.riders.every((p) => p.retired || p.finish)) {
    if (s.qualifying) formGrid(s)
    else s.finished = true
  }
}
