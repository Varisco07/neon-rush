// The entire central square is open. The four jump ramps follow the perimeter.
export const SIZE = 158
export const launchers = [
  { x: 125, z: 60, sign: 1 },
  { x: -125, z: -60, sign: -1 },
  { x: -60, z: 125, sign: -1, cross: true },
  { x: 60, z: -125, sign: 1, cross: true },
]
export const RAMP = { halfWidth: 8, halfLength: 13, height: 5.2 }
export function solid(x, z, r = 0) {
  if (Math.max(Math.abs(x), Math.abs(z)) > SIZE - r) return 'wall'
}
const floor = { height: 0 }
export function surface(x, z) {
  for (const k of launchers) {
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

// Fill opposite sectors first. Offset the approach so the riders pass
// close to one another without an automatic head-on crash in a duel.
export const GRID_ORDER = [
  0, 10, 15, 5, 3, 13, 18, 8, 1, 11, 6, 16, 4, 14, 9, 19, 2, 12, 7, 17,
]
export const STARTS = Array.from({ length: GRID_ORDER.length }, (_, n) => {
  const a = (n * Math.PI) / 10
  return {
    x: 12 * Math.cos(a) - 120 * Math.sin(a),
    z: 120 * Math.cos(a) + 12 * Math.sin(a),
    a,
  }
})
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
