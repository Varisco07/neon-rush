import * as T from 'three'
import {
  SIZE,
  bridges,
  tunnels,
  buildings,
  launchers,
  HALF_WIDTH,
  FLAT,
  END,
  DECK,
} from './map.js'
const facade = new T.TextureLoader().load('./art/facade.webp')
facade.colorSpace = T.SRGBColorSpace
facade.wrapS = facade.wrapT = T.RepeatWrapping
const PI = Math.PI
const circuits = [0x31eaff, 0xff48b4, 0xb193ff, 0xffad48]
const ink = 0x091126,
  trim = 0x22335a

// Bake static architecture into a handful of instanced draws. All structure
// dimensions come from the same world data as the track physics.
export function buildCity(scene, texture, glow, elevated) {
  const layers = []
  function batch(material) {
    const pool = { material, matrices: [], colors: [] }
    layers.push(pool)
    return (x, y, z, w, h, d, c = 0xffffff, rx = 0, ry = 0, rz = 0) => {
      pool.matrices.push(
        new T.Matrix4().compose(
          new T.Vector3(x, y, z),
          new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
          new T.Vector3(w, h, d),
        ),
      )
      pool.colors.push(new T.Color(c))
    }
  }
  const pavement = batch(elevated)
  const block = batch(new T.MeshBasicMaterial())
  const glassMaterial = new T.MeshBasicMaterial({ map: facade })
  glassMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
    #include <uv_vertex>
    vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vMapUv*=vec2((abs(normal.x)>.5?size.z:size.x)/36.,size.y/42.);
    `,
    )
  }
  const glass = batch(glassMaterial)
  const halo = batch(
    new T.MeshBasicMaterial({
      map: glow,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.FrontSide,
    }),
  )
  const advert = (text, c, sub, vertical = false) => {
    const map = texture(
      vertical ? 256 : 1024,
      vertical ? 1024 : 256,
      (ctx, w, h) => {
        ctx.fillStyle = '#05091b'
        ctx.fillRect(0, 0, w, h)
        const col = '#' + c.toString(16).padStart(6, '0')
        const g = ctx.createLinearGradient(0, 0, w, h)
        g.addColorStop(0, col + '66')
        g.addColorStop(0.51, col + '06')
        g.addColorStop(1, col + '38')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
        ctx.textAlign = 'center'
        ctx.shadowColor = col
        ctx.shadowBlur = 15
        ctx.fillStyle = col
        if (vertical) {
          ctx.font = '900 166px Orbitron, sans-serif'
          for (let i = 0; i < text.length; i++)
            ctx.fillText(text[i], w / 2, 258 + 180 * i)
          ctx.fillRect(42, 40, 172, 8)
          ctx.fillRect(42, h - 65, 172, 8)
        } else {
          ctx.font = '900 italic 113px Orbitron, sans-serif'
          ctx.fillStyle = '#e7fcff'
          ctx.fillText(text, w / 2, 143, 950)
          ctx.font = '700 51px Rajdhani,sans-serif'
          ctx.fillStyle = col
          ctx.fillText(sub, w / 2, 213)
        }
        ctx.shadowBlur = 0
        ctx.fillStyle = '#02071955'
        for (let i = 0; i < h; i += 6) ctx.fillRect(0, i, w, 2)
      },
    )
    return batch(new T.MeshBasicMaterial({ map }))
  }
  const signs = ['NOVA', 'KAI', 'ION', 'ECHO'].map((name, i) =>
    advert(name, circuits[i], '', true),
  )
  const banner = advert(
    'NEO TOKYO',
    0x2aeaff,
    'N  I  G  H  T     /     D  I  S  T  R  I  C  T',
  )
  const tunnelSign = advert(
    'TUNNEL',
    0xbfa1ff,
    '▼       U N D E R P A S S       ▼',
  )
  const bridgeSign = advert(
    'SKYWAY',
    0x48ffce,
    '▲       E L E V A T E D       ▲',
  )
  const launchSign = advert('AIR', 0xc175ff, '▲       J U M P       ▲')
  const ads = ['rush', 'pilot'].map((name) => {
    const map = new T.TextureLoader().load('./art/' + name + '.webp')
    map.colorSpace = T.SRGBColorSpace
    return batch(new T.MeshBasicMaterial({ map, color: 0xb8cdef }))
  })
  for (const b of buildings) {
    const { x, z, w, d, h, seed, id } = b
    const district = (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)
    const style = (district + (seed % 5 === 1 ? 1 : 0)) % 4
    const color = circuits[style]
    const stone = [0xaecbf6, 0xc799e5, 0xc3bbff, 0xd7e3ff][style]
    const base = 9 + (seed % 5)
    block(x, base / 2, z, w, base, d, ink)
    glass(x, base + (h - base) * 0.5, z, w - 1, h - base, d - 1, stone)
    for (const y of [0.6, base - 0.5, h]) {
      block(x, y, z, w + 0.4, 1.05, d + 0.4, trim)
      block(x, y + 0.34, z, w + 0.6, 0.18, d + 0.6, color)
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const X = x + sx * (w / 2 - 0.65),
          Z = z + sz * (d / 2 - 0.65)
        block(X, h / 2, Z, 1.65, h, 1.65, ink)
        block(
          X + sx * 0.75,
          h * 0.44,
          Z + sz * 0.75,
          0.34,
          h * 0.88,
          0.34,
          color,
        )
      }
    const cap = 12 + (seed % 34)
    glass(x, h + cap / 2, z, w * 0.73, cap, d * 0.73, stone)
    block(x, h + cap, z, w * 0.75, 0.7, d * 0.75, color)
    block(x, h + cap + 2, z, w * 0.52, 4, d * 0.52, trim)
    block(x, h + cap + 11, z, 0.58, 21, 0.58, 0xb5c6e8)
    block(x, h + cap + 21, z, 0.88, 1, 0.88, 0xff1657)
    for (let y = base + 16; y < h - 5; y += 17 + (seed % 15)) {
      block(x, y, z, w + 0.22, 1.05, d + 0.22, ink)
      if (seed % 3) block(x, y + 0.42, z, w + 0.29, 0.17, d + 0.29, color)
    }
    for (let f = 0; f < 4; f++) {
      const a = (f * PI) / 2,
        W = f % 2 ? d : w,
        D = f % 2 ? w : d
      const face = (fn, u, y, dz, width, height, depth, c) =>
        fn(
          x + Math.sin(a) * (D / 2 + dz) + Math.cos(a) * u,
          y,
          z + Math.cos(a) * (D / 2 + dz) - Math.sin(a) * u,
          width,
          height,
          depth,
          c,
          0,
          a,
        )
      face(block, 0, base * 0.47, 0.05, W * 0.87, base * 0.68, 0.17, 0x111f39)
      face(glass, 0, 4, 0.18, W * 0.76, 4.8, 0.18, 0x80a1c0)
      face(block, 0, 7, 0.25, W * 0.87, 0.22, 0.33, color)
      for (let j = -2; j <= 2; j++) {
        face(block, W * 0.197 * j, 4.25, 0.25, 0.84, 7.5, 0.67, trim)
        face(block, W * 0.197 * j, 4.45, 0.62, 0.125, 4.23, 0.09, color)
      }
      face(halo, 0, 4, 1, W * 1.12, 12, 0.02, color)
      if ((id + f) % 3 !== 0) {
        const shift = ((f + id) % 2 ? 1 : -1) * W * 0.304
        face(block, shift, base + 19, 0.46, 9.3, 36.8, 1.6, ink)
        face(signs[(id + f) % 4], shift, base + 19, 1.34, 8.7, 36, 0.2)
      } else if (seed % 2) {
        face(banner, 0, base + 7, 0.4, 33, 8, 0.28)
      } else {
        const type = (f + seed) % 2
        face(ads[type], 0, base + 11, 0.34, type ? 18 : 32, 18, 0.24)
        face(block, 0, base + 1.6, 0.38, type ? 18 : 32, 0.24, 0.31, color)
      }
      // Strip lights reflected along the pavement.
      const k = D / 2 + 2
      halo(
        x + Math.sin(a) * k,
        0.035,
        z + Math.cos(a) * k,
        W * 1.75,
        0.012,
        28,
        color,
        0,
        a,
      )
    }
  }
  for (const { x, z } of tunnels) {
    const color = x * z > 0 ? 0x9b6aff : 0x24f7ff
    for (const s of [-1, 1]) {
      block(x + s * 19, 7, z, 8, 14, 64, ink)
      glass(x + s * 14.94, 4.76, z, 0.15, 5.1, 64, 0x929fdf)
      for (const y of [1, 8.35, 10.05])
        block(x + s * 14.94, y, z, 0.22, 0.52, 64, trim)
      for (let j = -28; j <= 28; j += 8) {
        block(x + s * 14.77, 4.76, z + j, 0.16, 5.6, 0.24, trim)
        block(x + s * 14.72, 1.4, z + j, 0.18, 0.23, 4.5, 0xeaffff)
        halo(x + s * 14.59, 6, z + j, 0.04, 14, 13, color)
      }
      for (const offset of [2.4, 6.8, 10.4]) {
        block(x + s * offset, 12.95, z, 0.67, 0.29, 64, trim)
        block(x + s * offset, 12.79, z, 0.12, 0.08, 64, color)
      }
      for (const y of [0.5, 2.1, 7.6, 11.8])
        block(x + s * 14.81, y, z, 0.27, 0.15, 64, color)
      tunnelSign(
        x,
        16,
        z + s * 32.38,
        26,
        6,
        0.45,
        0xffffff,
        0,
        s === 1 ? 0 : PI,
      )
    }
    block(x, 16, z, 46, 6, 64, ink)
    glass(x, 43, z, 45, 48, 59, 0xb1aaff)
    block(x, 67, z, 45, 0.8, 59, color)
    block(x, 71, z, 38, 7, 48, trim)
    for (let i = -32; i <= 32; i += 8) {
      block(x, 12.76, z + i, 30, 0.56, 0.78, trim)
      block(x, 12.39, z + i, 29, 0.28, 0.44, i % 16 ? color : 0xffffff)
      for (const s of [-1, 1]) {
        block(x + s * 14.65, 6, z + i, 0.47, 12, 0.45, color)
        block(
          x + s * 13.02,
          10.64,
          z + i,
          0.45,
          5,
          0.44,
          color,
          0,
          0,
          (s * PI) / 4,
        )
      }
      halo(x, 0.046, z + i, 34, 0.02, 11, color)
    }
  }
  // Local coordinates: u across the road, v along it. A shared transform
  // keeps transverse and longitudinal structures geometrically identical.
  function road(b) {
    const yaw = b.cross ? PI / 2 : 0
    return (fn, u, y, v, w, h, d, c, pitch = 0, roll = 0, turn = 0) => {
      fn(
        b.x + (b.cross ? v : u),
        y,
        b.z + (b.cross ? -u : v),
        w,
        h,
        d,
        c,
        pitch,
        yaw + turn,
        roll,
      )
    }
  }
  function slope(b, start, end, height, width, c) {
    const place = road(b),
      len = end - start,
      mid = (end + start) / 2
    const tilt = -Math.atan(height / len),
      span = Math.hypot(len, height)
    const top = (u, v, w, d, y, col) =>
      place(
        block,
        u,
        (height * (v - start)) / len + y,
        v,
        w,
        0.07,
        d,
        col,
        tilt,
      )
    place(pavement, 0, height * 0.5, mid, width, 0.07, span, c, tilt)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 20; j++) {
        const k = (j + 0.5) / 20
        place(
          block,
          side * (width / 2 - 0.16),
          (k * height) / 2 - 0.08,
          start + k * len,
          0.32,
          k * height,
          Math.abs(len) / 20 + 0.02,
          ink,
        )
      }
      top(side * (width / 2 - 0.26), mid, 0.45, span, 0.11, c)
      top(side * (width / 2 - 1.11), mid, 0.12, span, 0.085, 0xdfffff)
      for (let j = 1; j <= 6; j++) {
        const v = start + (len * j) / 7
        top(side * 4, v, 0.14, 1.8, 0.08, 0x89b0d7)
      }
    }
    for (let j = 1; j <= 3; j++)
      for (const side of [-1, 1]) {
        const v = start + (len * j) / 5
        place(
          block,
          side * 1.38,
          (height * (v - start)) / len + 0.14,
          v,
          3.37,
          0.095,
          0.46,
          c,
          tilt,
          0,
          side * Math.sign(len) * 0.48,
        )
      }
  }
  for (const b of bridges) {
    const place = road(b),
      w = HALF_WIDTH * 2,
      c = 0x39ffe1
    place(pavement, 0, DECK - 0.72, 0, w, 1.44, FLAT * 2, c)
    for (const side of [-1, 1]) {
      slope(b, side * END, side * FLAT, DECK, w, c)
      place(
        block,
        side * (HALF_WIDTH - 0.26),
        DECK + 0.06,
        0,
        0.49,
        0.15,
        FLAT * 2,
        c,
      )
      place(
        block,
        side * HALF_WIDTH,
        DECK - 1.28,
        0,
        0.13,
        0.32,
        FLAT * 2,
        0x428fff,
      )
      place(block, 0, DECK / 2, side * (FLAT + 1), w, DECK, 2, ink)
      place(block, 0, DECK / 2, side * (FLAT - 0.08), w, 0.54, 0.23, c)
      for (const dir of [-1, 1]) {
        const u = dir * (HALF_WIDTH + 0.65)
        place(block, u, DECK + 7, side * 32, 1, 16, 1, trim)
        place(block, u - dir * 0.51, DECK + 7, side * 32, 0.21, 16, 1, c)
        place(block, u, DECK + 6, side * 16, 0.22, 0.32, 34.2, c, -side * 0.36)
      }
      place(block, 0, DECK + 14.7, side * 32, w + 2.3, 0.8, 0.93, trim)
      place(block, 0, DECK + 14.19, side * 32, w + 2, 0.2, 0.9, c)
      place(
        bridgeSign,
        0,
        DECK + 16.9,
        side * 32,
        16,
        4,
        0.55,
        0xffffff,
        0,
        0,
        side > 0 ? 0 : PI,
      )
    }
    for (let v = -30; v <= 30; v += 6) {
      place(block, 0, DECK - 1.52, v, w, 0.24, 0.38, 0x5691eb)
      for (const side of [-1, 1])
        place(block, side * 4, DECK + 0.06, v, 0.14, 0.08, 2, 0xdaefff)
    }
  }
  for (const b of launchers) {
    const place = road(b)
    slope(b, 13 * b.sign, -13 * b.sign, 5.2, 16, 0xdf72ff)
    place(block, 0, 2.58, -13 * b.sign, 16, 5.2, 0.26, ink)
    place(
      launchSign,
      0,
      2.62,
      -13.21 * b.sign,
      13,
      3.5,
      0.18,
      0xffffff,
      0,
      0,
      b.sign > 0 ? PI : 0,
    )
  }
  // Elevated transit lines link upper floors above the racing streets.
  for (const x of [-250, 150, 250])
    for (const z of [-200, 100, 300]) {
      const y = 30 + (Math.abs(x + z) % 21)
      glass(x, y, z, 9, 6.6, 62, 0x869bff)
      for (const v of [-1, 1])
        block(x, y + 3.33 * v, z, 9.3, 0.32, 62, 0x3aa6ff)
    }
  for (const side of [-1, 1])
    for (const cross of [true, false]) {
      const place = road({ x: 0, z: 0, cross })
      place(block, 0, 2.3, SIZE * side, SIZE * 2, 4.6, 0.6, ink)
      for (const h of [0.35, 2.2, 4.6])
        place(block, 0, h, SIZE * side, SIZE * 2, 0.24, 0.72, 0xff2589)
      for (let i = -375; i < 400; i += 50) {
        place(block, i, 4, SIZE * side, 1, 8, 1.8, 0xff358b)
      }
    }
  const cube = new T.BoxGeometry()
  for (const { material, matrices, colors } of layers) {
    const mesh = new T.InstancedMesh(cube, material, matrices.length)
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, colors[i])
    })
    scene.add(mesh)
  }
}
