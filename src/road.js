import * as T from 'three'
import { HALF, boosts, gridSpot } from './circuit.js'

// Batch the continuous barriers, kerbs, grid boxes and light strips. The metal
// deck underneath still shows its city reflections between the markings.
export function road(scene, texture, { track, LENGTH, index, name }) {
  const positions = [],
    colors = []
  const ink = new T.Color()
  function point(d, lane, h) {
    const p = track(d, lane)
    return [p.x, h, p.z]
  }
  function quad(a, b, c, d, color) {
    ink.setHex(color)
    for (const p of [a, b, c, a, c, d]) {
      positions.push(...p)
      colors.push(ink.r, ink.g, ink.b)
    }
  }
  function strip(d, end, l, r, h, color, top = h) {
    quad(
      point(d, l, h),
      point(end, l, h),
      point(end, r, top),
      point(d, r, top),
      color,
    )
  }
  const ice = [0x63f9ff, 0x52ffbf, 0xffdc60][index],
    pink = [0xff248f, 0x9476ff, 0xff571c][index],
    gold = 0xffba24,
    night = 0x11162e
  for (let d = 0; d < LENGTH; d += 3) {
    const end = Math.min(d + 3, LENGTH)
    const bend = track(d).bend
    for (const side of [-1, 1]) {
      const edge = side * HALF
      const c = side === 1 ? pink : ice
      strip(d, end, edge, edge, 0, night, 1.18)
      strip(d, end, edge, edge + 0.52 * side, 1.18, c)
      strip(d, end, edge, edge, 0.19, c, 0.29)
      strip(d, end, edge, edge - side * 1.35, 0.032, d % 6 ? 0xd9eeff : c)
      strip(d, end, edge - side * 1.52, edge - side * 1.65, 0.038, c)
      if (d % 12 === 0) strip(d, end, side * 6.05, side * 6.19, 0.035, 0x829acd)
      if (d % 24 === 0) {
        strip(d, d + 0.6, edge, edge, 0, 0x19204a, 4.2)
        strip(d, d + 0.6, edge - side * 0.05, edge - side * 0.05, 2, c, 4.2)
      }
      if (bend * side < -0.009 && d % 9 === 0) {
        // Direction markers on the outside of tight bends.
        for (const dy of [-1, 1]) {
          quad(
            point(d, edge, 3.8 + dy * 1.45),
            point(d + 0.92, edge, 3.8 + dy * 1.45),
            point(d + 3, edge, 3.8),
            point(d + 2.08, edge, 3.8),
            gold,
          )
        }
      }
    }
  }
  for (const [fraction, lane] of boosts) {
    const d = fraction * LENGTH
    for (const sign of [-1, 1]) {
      strip(d, d + 12, lane + sign * 4.4, lane + sign * 4.6, 0.045, gold)
      for (let j = 0; j < 4; j++) {
        const t = d + j * 3
        quad(
          point(t, lane + sign * 4, 0.05),
          point(t + 1.28, lane + sign * 4, 0.05),
          point(t + 2.9, lane, 0.05),
          point(t + 1.62, lane, 0.05),
          j === 3 ? 0xfff0a2 : gold,
        )
      }
    }
  }
  for (let i = 0; i < 20; i++) {
    const { progress: d, lane: l } = gridSpot(i)
    strip(d + 2, d + 2.25, l - 2, l + 2, 0.055, 0xeafaff)
    for (const sign of [-1, 1])
      strip(d - 0.5, d + 2, l + sign * 2, l + sign * 1.8, 0.055, 0xeafaff)
  }
  for (let x = -16; x < 16; x++)
    for (let i = 0; i < 3; i++)
      strip(i, i + 1, x, x + 1, 0.055, (x + i) % 2 ? 0x04081b : 0xf9fcff)
  for (const [i, t] of [0, 0.17, 0.33, 0.52, 0.73, 0.92].entries()) {
    const d = t * LENGTH,
      c = i % 2 ? pink : ice
    for (const sign of [-1, 1]) {
      const x = sign * (HALF + 0.8)
      strip(d - 1.6, d + 1.6, x, x, 0, night, 13)
      strip(d - 0.25, d + 0.25, x - sign * 0.12, x - sign * 0.12, 0, c, 13)
      quad(
        point(d - 1.6, x, 7),
        point(d - 1.6, x - sign * 5, 12),
        point(d - 1.6, x - sign * 4, 12),
        point(d - 1.6, x, 8),
        c,
      )
    }
    strip(d - 1.6, d + 1.6, -19, 19, 12, night)
    strip(d - 1.65, d - 1.4, -19, 19, 11.94, c)
    strip(d + 1.4, d + 1.65, -19, 19, 11.94, c)
    const signMap = texture(1024, 128, (ctx, w, h) => {
      ctx.fillStyle = '#06102b'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = i % 2 ? '#ff419f' : '#45ffff'
      ctx.fillRect(0, 0, w, 5)
      ctx.fillRect(0, h - 5, w, 5)
      ctx.textAlign = 'center'
      ctx.font = '900 italic 56px Orbitron, sans-serif'
      ctx.fillText(
        i ? name.toUpperCase() + ' // 0' + i : 'NEON  RUSH     •     GP',
        512,
        86,
      )
      ctx.fillStyle = '#e7fcff'
      for (let x = 0; x < 5; x++)
        for (let y = 0; y < 4; y++)
          if ((x + y) % 2) {
            ctx.fillRect(18 + x * 24, 16 + y * 24, 24, 24)
            ctx.fillRect(w - 42 - x * 24, 16 + y * 24, 24, 24)
          }
    })
    const panel = new T.Mesh(
      new T.PlaneGeometry(32, 4),
      new T.MeshBasicMaterial({ map: signMap }),
    )
    const p = track(d - 1.6)
    panel.position.set(p.x, 14, p.z)
    panel.rotation.y = -p.a
    scene.add(panel)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const marks = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  scene.add(marks)
}
