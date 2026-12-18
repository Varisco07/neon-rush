import { POWER, RAMP, surface, directionSlope } from './map.js'
const gravity = 38
export function energyState() {
  return {
    power: null,
    energy: 0,
    boost: false,
    shield: 0,
    grace: 0,
    blocked: null,
    y: 0,
    vy: 0,
    pitch: 0,
    air: false,
    action: 0,
  }
}

export function refreshPickups(s) {
  const { pads } = s.arena
  for (const pickup of s.pickups) {
    if (!pickup.until || pickup.until > s.t) continue
    if (s.arena.race) {
      pickup.until = 0
      continue
    }
    const available = pads
      .map((_, i) => i)
      .filter(
        (i) =>
          !s.pickups.some((other) => other.pad === i) &&
          !s.riders.some(
            (p) =>
              p.lives &&
              !p.wait &&
              Math.hypot(p.x - pads[i].x, p.z - pads[i].z) < 12,
          ),
      )
    if (available.length) {
      pickup.pad = available[Math.floor(Math.random() * available.length)]
      pickup.until = 0
    }
  }
}
export function collect(p, s) {
  if (p.power || p.air || p.shield > 0 || p.boost || p.blocked) return
  for (const item of s.pickups) {
    if (item.until) continue
    const pad = s.arena.pads[item.pad]
    if (
      Math.abs(p.y - pad.y) > 2 ||
      Math.hypot(p.x - pad.x, p.z - pad.z) > 3.75
    )
      continue
    p.power = item.type
    if (p.power === 'turbo') p.energy = 100
    item.until = s.t + (s.arena.race ? 2.8 : 18 + Math.random() * 14)
    return
  }
}
// Input carries a press counter. A quick tap between two simulation ticks
// is still delivered, and holding the key cannot fire a later pickup.
export function updatePower(p, action, dt) {
  p.grace = Math.max(0, p.grace - dt)
  p.shield = p.shield > dt + 1e-8 ? p.shield - dt : 0
  if (p.boost) {
    p.energy = Math.max(0, p.energy - (100 * dt) / POWER.turbo.duration)
    if (p.energy < 0.001) {
      p.energy = 0
      p.boost = false
    }
  }
  if (!action || action === p.action) return
  p.action = action
  if (!p.power || (p.power === 'jump' && p.air)) return
  if (p.power === 'shield') p.shield = POWER.shield.duration
  if (p.power === 'turbo') p.boost = true
  if (p.power === 'jump') {
    p.air = true
    p.vy = 20
  }
  p.power = null
  return true
}

export function moveVertical(p, from, dt, ramps) {
  const to = surface(p.x, p.z, ramps)
  const incline = directionSlope(from, p.a)
  // The sides of the launch ramps are solid.
  if (to.height > p.y + 0.36) return 'ramp'
  if (
    !p.air &&
    from.kicker &&
    !to.kicker &&
    incline > 0 &&
    p.y > RAMP.height - 0.7
  ) {
    p.air = true
    p.vy = Math.min(20, p.speed * 0.43)
  }
  if (p.air || p.y - to.height > 0.36) {
    p.air = true
    p.vy -= gravity * dt
    p.y += p.vy * dt
    if (p.y <= to.height) {
      p.air = false
      p.vy = 0
      p.y = to.height
    }
  } else p.y = to.height
  const target = p.air
    ? Math.atan2(p.vy, 50)
    : Math.atan(directionSlope(to, p.a))
  p.pitch += (target - p.pitch) * (1 - Math.exp(-dt * 17))
}
