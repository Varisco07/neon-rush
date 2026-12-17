import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const V = (...xyz) => new T.Vector3(...xyz)
export function bike(color, glow) {
  const root = new T.Group(),
    parts = [],
    lights = []
  const alloy = 0x465577,
    carbon = 0x171c2b,
    black = 0x090b14,
    plate = 0x283145
  function part(g, c, x, y, z, angles = [0, 0, 0], lit = false) {
    if (g.index) g = g.toNonIndexed()
    g.applyMatrix4(
      new T.Matrix4().makeRotationFromEuler(new T.Euler(...angles)),
    )
    g.translate(x, y, z)
    const rgb = new T.Color(c)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    g.deleteAttribute('uv')
    ;(lit ? lights : parts).push(g)
  }
  function oval(c, x, y, z, w, h, d, rot = 0, lit = false) {
    part(
      new T.SphereGeometry(1, 20, 12).scale(w, h, d),
      c,
      x,
      y,
      z,
      [rot, 0, 0],
      lit,
    )
  }
  function rod(c, a, b, r1, r2 = r1, lit = false) {
    const axis = V(...b).sub(V(...a))
    const center = V(...a)
      .add(V(...b))
      .multiplyScalar(0.5)
    const g = new T.CylinderGeometry(r2, r1, axis.length(), 12)
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize()),
    )
    part(g, c, ...center.toArray(), undefined, lit)
  }
  function shell(c, sections, lit = false) {
    const vertices = []
    let last
    for (const [z, y, w, h] of sections) {
      const ring = [
        [-0.62, 1],
        [0.62, 1],
        [1, 0.22],
        [0.72, -1],
        [-0.72, -1],
        [-1, 0.22],
      ].map(([u, v]) => [u * w, y + v * h, z])
      if (last)
        for (let i = 0; i < 6; i++) {
          const j = (i + 1) % 6
          vertices.push(
            ...last[i],
            ...ring[i],
            ...last[j],
            ...last[j],
            ...ring[i],
            ...ring[j],
          )
        }
      last = ring
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.computeVertexNormals()
    part(g, c, 0, 0, 0, undefined, lit)
  }
  for (const z of [-1.22, 1.22]) {
    part(
      new T.TorusGeometry(0.472, 0.195, 16, 44).scale(
        1,
        1,
        z > 0 ? 1.64 : 1.35,
      ),
      black,
      0,
      0.68,
      z,
      [0, Math.PI / 2, 0],
    )
    rod(alloy, [-0.215, 0.68, z], [0.215, 0.68, z], 0.41)
    for (const s of [-1, 1]) {
      for (const [r, t, m, x] of [
        [0.47, 0.038, color, 0.296],
        [0.39, 0.015, 0xffffff, 0.253],
        [0.23, 0.035, color, 0.228],
        [0.327, 0.057, carbon, 0.22],
      ]) {
        part(
          new T.TorusGeometry(r, t, 8, 36),
          m,
          s * x,
          0.68,
          z,
          [0, Math.PI / 2, 0],
          m !== carbon,
        )
      }
      rod(black, [s * 0.22, 0.68, z], [s * 0.31, 0.68, z], 0.165)
      rod(plate, [s * 0.32, 0.68, z], [s * 0.39, 1.07, 0], 0.115, 0.17)
      rod(
        color,
        [s * 0.405, 0.71, z],
        [s * 0.465, 0.95, z * 0.45],
        0.023,
        0.04,
        true,
      )
    }
    for (const x of [-0.12, 0.12])
      part(new T.TorusGeometry(0.66, 0.012, 6, 40), plate, x, 0.68, z, [
        0,
        Math.PI / 2,
        0,
      ])
  }
  shell(plate, [
    [-1.97, 1.12, 0.02, 0.02],
    [-1.12, 1.31, 0.45, 0.28],
    [-0.54, 1.03, 0.58, 0.67],
    [0.26, 0.91, 0.39, 0.61],
    [0.9, 1.22, 0.37, 0.09],
  ])
  shell(black, [
    [-1.83, 1.15, 0.06, 0.02],
    [-0.95, 1.54, 0.4, 0.32],
    [-0.48, 1.44, 0.44, 0.28],
    [0.29, 1.33, 0.33, 0.13],
    [0.73, 1.4, 0.38, 0.095],
    [1.68, 1.62, 0.08, 0.015],
  ])
  shell(
    color,
    [
      [0.68, 1.26, 0.3, 0.04],
      [1.42, 1.51, 0.425, 0.052],
      [1.7, 1.59, 0.08, 0.016],
    ],
    true,
  )
  shell(carbon, [
    [0.34, 1.34, 0.33, 0.05],
    [1.27, 1.52, 0.46, 0.115],
    [1.71, 1.64, 0.06, 0.02],
  ])
  for (const s of [-1, 1]) {
    const X = (x, y, z) => [x * s, y, z]
    rod(color, X(0.16, 1.64, 1.65), X(0.41, 1.56, 1.25), 0.036, 0.05, true)
    rod(
      0xeaffff,
      X(0.12, 1.23, -1.89),
      X(0.395, 1.43, -1.27),
      0.052,
      0.06,
      true,
    )
    rod(alloy, X(0.25, 0.72, -1.22), X(0.34, 1.58, -0.83), 0.09)
    for (let i = 0; i < 3; i++)
      rod(
        color,
        X(0.54, 0.65 + i * 0.135, -0.61),
        X(0.5, 0.75 + i * 0.135, -0.23),
        0.033,
        0.021,
        true,
      )
    rod(plate, X(0.31, 0.64, 0.06), X(0.48, 0.98, 1.24), 0.135, 0.19)
    rod(black, X(0.48, 0.98, 1.24), X(0.49, 1, 1.32), 0.153)
    rod(color, X(0.49, 1, 1.32), X(0.5, 1.02, 1.35), 0.12, 0.086, true)
    rod(black, X(0.17, 1.49, 0.53), X(0.48, 1.06, -0.045), 0.23, 0.18)
    oval(plate, ...X(0.48, 1.08, -0.05), 0.19, 0.25, 0.23)
    rod(carbon, X(0.49, 1.06, -0.04), X(0.47, 0.67, 0.61), 0.155, 0.115)
    oval(black, ...X(0.47, 0.65, 0.53), 0.14, 0.135, 0.29, -0.25)
    rod(color, X(0.58, 1.24, 0.05), X(0.395, 1.54, 0.49), 0.028, 0.04, true)
    rod(carbon, X(0.31, 2.01, -0.33), X(0.63, 1.65, 0.03), 0.17, 0.145)
    rod(plate, X(0.63, 1.65, 0.03), X(0.48, 1.56, -0.88), 0.14, 0.09)
    oval(plate, ...X(0.34, 2, -0.31), 0.225, 0.195, 0.25)
    oval(color, ...X(0.425, 2, -0.26), 0.17, 0.08, 0.19, 0, true)
    oval(black, ...X(0.49, 1.57, -0.88), 0.12, 0.12, 0.17)
    rod(color, X(0.69, 1.71, 0.045), X(0.61, 1.62, -0.54), 0.022, 0.03, true)
  }
  oval(carbon, 0, 1.77, 0.06, 0.414, 0.36, 0.78, 0.62)
  oval(plate, 0, 1.96, 0.14, 0.348, 0.24, 0.68, 0.64)
  for (const s of [-1, 1]) {
    rod(
      color,
      [s * 0.052, 1.77, 0.662],
      [s * 0.23, 2.163, 0.09],
      0.036,
      0.042,
      true,
    )
    rod(
      color,
      [s * 0.23, 2.163, 0.09],
      [s * 0.35, 2.165, -0.23],
      0.042,
      0.016,
      true,
    )
  }
  oval(black, 0, 2.26, -0.64, 0.327, 0.36, 0.406, 0.23)
  oval(color, 0, 2.303, -0.65, 0.337, 0.093, 0.422, 0.155, true)
  oval(plate, 0, 2.41, -0.625, 0.323, 0.224, 0.394, 0.18)
  oval(black, 0, 2.434, -0.61, 0.297, 0.21, 0.359, 0.22)
  for (const s of [-1, 1])
    rod(
      color,
      [s * 0.215, 2.41, -0.35],
      [s * 0.09, 2.38, -0.226],
      0.015,
      0.025,
      true,
    )
  const body = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshPhongMaterial({
      vertexColors: true,
      specular: 0x9ca6c8,
      shininess: 27,
      side: T.DoubleSide,
    }),
  )
  const trim = new T.Mesh(
    mergeGeometries(lights),
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
  root.add(body, trim)
  const pool = new T.Mesh(
    new T.PlaneGeometry(5, 7),
    new T.MeshBasicMaterial({
      map: glow,
      transparent: true,
      color,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: 0.76,
    }),
  )
  pool.rotation.x = -Math.PI / 2
  pool.position.y = 0.045
  root.add(pool)
  for (const z of [-1.35, 1.51]) {
    const flare = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color,
        transparent: true,
        opacity: 0.55,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    flare.position.set(0, 1.25, z)
    flare.scale.set(2.85, 1.55, 1)
    root.add(flare)
  }
  return root
}
