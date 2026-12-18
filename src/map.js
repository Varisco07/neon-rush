// The entire central square is open. The four jump ramps follow the perimeter.
export const SIZE = 158
export const launchers = [
  { x: 125, z: 60, sign: 1 },
  { x: -125, z: -60, sign: -1 },
  { x: -60, z: 125, sign: -1, cross: true },
  { x: 60, z: -125, sign: 1, cross: true },
]
export const RAMP = { halfWidth: 8, halfLength: 13, height: 5.2 }
export function solid(x, z, r = 0, size = SIZE) {
  if (Math.max(Math.abs(x), Math.abs(z)) > size - r) return 'wall'
}
const floor = { height: 0 }
export function surface(x, z, ramps = launchers) {
  for (const k of ramps) {
    const u = (k.cross ? x - k.x : z - k.z) * k.sign
    const side = k.cross ? z - k.z : x - k.x
    const { halfWidth, halfLength, height } = RAMP
    if (Math.abs(side) <= halfWidth && Math.abs(u) <= halfLength) {
      const slope = height / (2 * halfLength)
      return {
        height: (halfLength - u) * slope,
        slope: -slope * k.sign,
        cross: k.cross,
        kicker: true,
      }
    }
  }
  return floor
}
export function directionSlope(ground, a) {
  return (ground.slope || 0) * (ground.cross ? Math.sin(a) : -Math.cos(a))
}

// A shared rotation selects the first of twenty evenly spaced lanes.
export const GRID_SLOTS = 20
function startingLanes(radius, offset) {
  return Array.from({ length: GRID_SLOTS }, (_, n) => {
    const a = (n * 2 * Math.PI) / GRID_SLOTS
    return {
      x: offset * Math.cos(a) - radius * Math.sin(a),
      z: radius * Math.cos(a) + offset * Math.sin(a),
      a,
    }
  })
}
export const POWER = {
  shield: { name: 'Scudo', color: '#32e7ff', duration: 15 },
  turbo: { name: 'Turbo', color: '#ffbb32', duration: 4 },
  jump: { name: 'Salto', color: '#d378ff', duration: 1 },
}
export const PADS = [
  [12, 60],
  [60, -12],
  [-12, -60],
  [-60, 12],
  [48, 48],
  [-48, -48],
  [48, -48],
  [-48, 48],
  [0, 0],
  [90, 55],
  [-90, -55],
  [-90, 55],
  [90, -55],
  [55, 90],
  [-55, -90],
  [-55, 90],
  [55, -90],
  [29, 0],
  [0, 29],
  [-29, 0],
  [0, -29],
].map(([x, z]) => ({ x, z, y: 0 }))
export function newPickups() {
  return ['turbo', 'shield', 'jump'].map((type, pad) => ({
    type,
    pad,
    until: 0,
  }))
}

// Half-width in metres. Keep small matches compact and expand faster as
// the grid fills, from a 316 m duel to 800 m with all twenty slots taken.
export function arenaSize(count) {
  const extra = Math.max(0, Math.min(count, GRID_SLOTS) - 2)
  return SIZE + Math.round(4 * extra + 170 * (extra / (GRID_SLOTS - 2)) ** 2)
}

// Derive once from the starting roster, never from the number of survivors.
// Widen the centre passing lanes too, so riders don't all aim at one point.
export function arenaFor(count) {
  const size = arenaSize(count)
  const scale = size / SIZE
  const offset = 12 * scale * scale
  const expand = (point) => ({
    ...point,
    x: point.x * scale,
    z: point.z * scale,
  })
  const pads = PADS.map(expand)
  // Keep the three opening pickups on their respective approach lanes.
  pads[0].x = offset
  pads[1].z = -offset
  pads[2].x = -offset
  return {
    size,
    scale,
    pads,
    dialRadius: 42 * scale,
    starts: startingLanes(120 * scale, offset),
    launchers: launchers.map(expand),
  }
}
