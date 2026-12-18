import { CatmullRomCurve3, Vector3 } from 'three'

export const LAPS = 5
export const HALF = 18
export const RACE_LIFE = 1
export const GRID_TIME = 8
export const LIMIT = HALF - 1.6
export const boosts = [
  [0.115, -8],
  [0.37, 7],
  [0.585, -6],
  [0.84, 5],
]
// A single distance coordinate drives the road mesh, timing line, AI and radar.
// Sample by arc length once so even the phone host can advance 20 riders at 60 Hz.
export const names = ['Neo Tokyo', 'Aurora Bay', 'Solar Ring']
export const angle = (n) => Math.atan2(Math.sin(n), Math.cos(n))
const courses = [
  [
    [-190, 0],
    [-190, -106],
    [-160, -185],
    [-85, -201],
    [-20, -148],
    [55, -145],
    [154, -204],
    [219, -151],
    [196, -60],
    [91, 14],
    [116, 78],
    [193, 139],
    [142, 207],
    [34, 196],
    [-38, 117],
    [-114, 158],
    [-177, 148],
    [-190, 95],
  ],
  [
    [-205, 0],
    [-205, -129],
    [-140, -210],
    [-45, -199],
    [52, -81],
    [146, -106],
    [210, -62],
    [205, 100],
    [120, 192],
    [17, 208],
    [-43, 160],
    [-46, 50],
    [-111, 22],
    [-144, 139],
    [-204, 116],
    [-205, 68],
  ],
  [
    [-209, 0],
    [-209, -101],
    [-160, -190],
    [-33, -222],
    [93, -186],
    [207, -82],
    [211, 70],
    [154, 171],
    [46, 202],
    [-70, 209],
    [-178, 162],
    [-209, 95],
  ],
]
function build(points) {
  const curve = new CatmullRomCurve3(
    points.map(([x, z]) => new Vector3(x, 0, z)),
    true,
  )
  curve.arcLengthDivisions = 3600
  // Smooth the tightest joins so the inner kerb cannot fold over itself.
  const smooth = new CatmullRomCurve3(
    Array.from({ length: 104 }, (_, i) => {
      const point = new Vector3()
      for (let j = -4; j <= 4; j++)
        point.add(curve.getPointAt(((i + j * 0.45 + 104) % 104) / 104))
      return point.divideScalar(9)
    }),
    true,
  )
  smooth.arcLengthDivisions = 3600
  const LENGTH = Math.round(smooth.getLength())
  const line = Array.from({ length: LENGTH }, (_, i) =>
    smooth.getPointAt(i / LENGTH),
  )
  const wrap = (n) => ((n % LENGTH) + LENGTH) % LENGTH

  for (let i = 0; i < LENGTH; i++) {
    const a = line[wrap(i - 1)],
      b = line[wrap(i + 1)]
    line[i].a = Math.atan2(b.x - a.x, a.z - b.z)
  }
  for (let i = 0; i < LENGTH; i++)
    line[i].bend = angle(line[wrap(i + 3)].a - line[wrap(i - 3)].a) / 6
  function track(d, lane = 0) {
    const u = wrap(d),
      i = Math.floor(u),
      f = u - i,
      p = line[i],
      q = line[(i + 1) % LENGTH]
    const a = p.a + angle(q.a - p.a) * f
    return {
      x: p.x + (q.x - p.x) * f + Math.cos(a) * lane,
      z: p.z + (q.z - p.z) * f + Math.sin(a) * lane,
      a,
      bend: p.bend + (q.bend - p.bend) * f,
    }
  }
  return { track, wrap, LENGTH }
}
const cache = [build(courses[0])]
export const { track, wrap, LENGTH } = cache[0]
export const gridSpot = (i) => ({ progress: -5 - i * 5, lane: i % 2 ? 5 : -5 })
export function circuit(index = 0) {
  const path = (cache[index] ??= build(courses[index]))
  const { track, LENGTH } = path
  const pads = []
  for (const t of [0.065, 0.26, 0.47, 0.68, 0.9]) {
    for (const lane of [-10, 0, 10]) {
      const d = t * LENGTH
      pads.push({
        ...track(d, lane),
        y: 0,
        d,
        lane,
        type: lane === 0 ? 'turbo' : lane < 0 ? 'shield' : 'jump',
      })
    }
  }
  return {
    race: true,
    ...path,
    index,
    name: names[index],
    radar: Array.from({ length: 220 }, (_, i) => track((i / 220) * LENGTH)),
    size: 280,
    scale: 280 / 158,
    dialRadius: 0,
    launchers: [],
    pads,
    life: RACE_LIFE,
  }
}
export function timeText(t) {
  if (t == null) return '—'
  const ms = Math.round(t * 1000)
  return (
    Math.floor(ms / 60000) +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
}
