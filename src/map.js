// One coordinate system for the simulation, minimap and Three.js scenery.
export const SIZE = 400
export const DECK = 12
export const HALF_WIDTH = 11
export const FLAT = 37
export const END = 91
export const SLOPE = DECK / (END - FLAT)
export const bridges = [
  { x: 0, z: 0 },
  { x: 200, z: 0 },
  { x: -200, z: 0 },
  { x: 0, z: 200, cross: true },
  { x: 0, z: -200, cross: true },
]
export const tunnels = []
export const buildings = []
export const walls = []
export const launchers = []
for (const side of [-1, 1]) {
  for (const sign of [-1, 1]) {
    const x = side * 100,
      z = sign * 150
    tunnels.push({ x, z })
    for (const flank of [-1, 1])
      walls.push({ x: x + flank * 19, z, w: 8, d: 64 })
  }
  // Kicker on each outer boulevard. The high end faces the junction.
  launchers.push(
    { x: side * 300, z: side * 48, sign: side },
    { x: -side * 48, z: side * 300, sign: -side, cross: true },
  )
}
for (let i = 0; i < 8; i++)
  for (let j = 0; j < 8; j++) {
    const x = i * 100 - 350,
      z = j * 100 - 350
    const seed = (i * 127 + j * 379 + i * j * 47) % 97
    const central = Math.abs(x) === 50 && Math.abs(z) === 50
    buildings.push({
      x,
      z,
      w: central ? 44 : 46 + (seed % 7) * 2,
      d: central ? 44 : 46 + (seed % 5) * 3,
      h: central ? 100 + seed : 48 + seed * 1.72,
      seed,
      id: i * 8 + j,
    })
  }
export function solid(x, z, r = 0) {
  if (Math.max(Math.abs(x), Math.abs(z)) > SIZE - r) return 'wall'
  const b =
    buildings[Math.floor((x + SIZE) / 100) * 8 + Math.floor((z + SIZE) / 100)]
  if (b && Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r)
    return 'tower'
  if (
    Math.abs(Math.abs(x) - 100) < 24 + r &&
    Math.abs(Math.abs(z) - 150) < 32 + r
  )
    for (const w of walls)
      if (Math.abs(x - w.x) < w.w / 2 + r && Math.abs(z - w.z) < w.d / 2 + r)
        return 'tower'
}
export function surface(x, z, y = 0) {
  for (const b of bridges) {
    const u = b.cross ? x - b.x : z - b.z
    const side = b.cross ? z - b.z : x - b.x
    if (Math.abs(side) > HALF_WIDTH || Math.abs(u) > END) continue
    if (Math.abs(u) <= FLAT) {
      if (y < DECK - 3.5) return { height: 0, under: true }
      return { height: DECK, deck: true }
    }
    return {
      height: (END - Math.abs(u)) * SLOPE,
      slope: -Math.sign(u) * SLOPE,
      cross: b.cross,
      deck: true,
    }
  }
  for (const k of launchers) {
    const u = (k.cross ? x - k.x : z - k.z) * k.sign
    const side = k.cross ? z - k.z : x - k.x
    if (Math.abs(side) <= 8 && Math.abs(u) <= 13)
      return {
        height: (13 - u) * 0.2,
        slope: -0.2 * k.sign,
        cross: k.cross,
        kicker: true,
      }
  }
  return street
}
const street = { height: 0 }
export function directionSlope(ground, a) {
  return (ground.slope || 0) * (ground.cross ? Math.sin(a) : -Math.cos(a))
}

export const STARTS = [
  [0, 161, 0],
  [0, -161, 2],
  [164, 0, 3],
  [-164, 0, 1],
  [100, 203, 0],
  [-100, -203, 2],
  [-100, 203, 0],
  [100, -203, 2],
  [300, 150, 0],
  [-300, -150, 2],
  [150, -300, 3],
  [-150, 300, 1],
  [203, 200, 3],
  [-203, -200, 1],
  [203, -200, 3],
  [-203, 200, 1],
  [200, 150, 0],
  [-200, -150, 2],
  [200, -150, 2],
  [-200, 150, 0],
].map(([x, z, quarter]) => ({ x, z, a: (quarter * Math.PI) / 2 }))

export const POWER = {
  shield: { name: 'Scudo', color: '#32e7ff', duration: 15 },
  turbo: { name: 'Turbo', color: '#ffbb32', duration: 4 },
  jump: { name: 'Salto', color: '#d378ff', duration: 1 },
}
export const PADS = [
  [0, 119],
  [96, 0],
  [-96, 0],
  [0, -119],
  [100, 150],
  [-100, -150],
  [100, -150],
  [-100, 150],
  [-200, 115],
  [200, -115],
  [205, 205],
  [-205, -205],
  [125, 200],
  [-125, -200],
  [200, 0],
  [-200, 0],
  [0, 200],
  [0, -200],
  [305, 0],
  [-305, 0],
  [0, 305],
  [0, -305],
].map(([x, z]) => ({ x, z, y: surface(x, z, DECK).height }))
export function newPickups() {
  return ['turbo', 'shield', 'jump'].map((type, pad) => ({
    type,
    pad,
    until: 0,
  }))
}
