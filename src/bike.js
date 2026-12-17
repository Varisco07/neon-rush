import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const V = (...xyz) => new T.Vector3(...xyz)
const PI = Math.PI,
  TAU = 2 * PI
const paint = 0,
  carbon = 1,
  metal = 2,
  rubber = 3,
  glass = 4,
  led = 5,
  white = 6,
  edge = 7,
  suit = 8,
  accent = 9
const layouts = new Map()

// Each material is encoded in the mesh. The twenty liveries share the same buffers.
function geometry(detail) {
  if (layouts.has(detail)) return layouts.get(detail)
  const parts = []
  let rolling = 0,
    rider = false
  const fine = detail === 2,
    near = detail > 0
  const ringSteps = [18, 34, 64][detail] ?? 12
  function put(g, material, x = 0, y = 0, z = 0) {
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    g.translate(x, y, z)
    if (rider) {
      // Drop the rider into the tank recess, keeping footpegs and grips fixed.
      const pos = g.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const tuck = T.MathUtils.smoothstep(pos.getY(i), 1.44, 2.14)
        pos.setY(i, pos.getY(i) - 0.134 * tuck)
        pos.setZ(i, pos.getZ(i) - 0.098 * tuck)
      }
    }
    g.setAttribute(
      'surface',
      new T.BufferAttribute(
        new Float32Array(g.attributes.position.count).fill(material),
        1,
      ),
    )
    g.setAttribute(
      'axle',
      new T.BufferAttribute(
        new Float32Array(g.attributes.position.count).fill(rolling),
        1,
      ),
    )
    parts.push(g)
  }
  function oval(m, x, y, z, w, h, d, pitch = 0) {
    put(
      new T.SphereGeometry(1, near ? 24 : 10, near ? 14 : 7)
        .scale(w, h, d)
        .rotateX(pitch),
      m,
      x,
      y,
      z,
    )
  }
  function rod(m, a, b, r1, r2 = r1, n = near ? 10 : 5) {
    const axis = V(...b).sub(V(...a))
    const center = V(...a).addScaledVector(axis, 0.5)
    const g = new T.CylinderGeometry(r2, r1, axis.length(), n)
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize()),
    )
    put(g, m, ...center.toArray())
  }
  function tube(m, path, r) {
    const curve = new T.CatmullRomCurve3(path.map((a) => V(...a)))
    put(
      new T.TubeGeometry(
        curve,
        (path.length - 1) * (near ? 4 : 1),
        r,
        near ? 7 : 4,
      ),
      m,
    )
  }
  function ring(m, x, y, z, r, w, start = 0, length = TAU) {
    put(
      new T.TorusGeometry(
        r,
        w,
        near ? 8 : 4,
        Math.max(4, Math.round((ringSteps * length) / TAU)),
        length,
      )
        .rotateZ(start)
        .rotateY(PI / 2),
      m,
      x,
      y,
      z,
    )
  }
  // Sweep a closed, bevelled section along Z. Optional offsets form winglets.
  function panel(m, sections, side = 1) {
    const shape = [
      [-0.62, 1],
      [0.62, 1],
      [0.92, 0.68],
      [1, 0.23],
      [0.92, -0.42],
      [0.61, -1],
      [-0.61, -1],
      [-0.92, -0.42],
      [-1, 0.23],
      [-0.92, 0.68],
    ]
    const pos = [],
      indices = [],
      n = shape.length
    sections.forEach(([z, y, w, h, x = 0, bank = 0], i) => {
      for (const [u, v] of shape)
        pos.push(side * (x + w * u), y + v * h + bank * u, z)
      const k = i * n
      if (i)
        for (let j = 0; j < n; j++) {
          const a = k + j,
            b = k + ((j + 1) % n)
          indices.push(a - n, a, b - n, b - n, a, b)
        }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    put(g, m)
  }
  // At arena distances a rider can be fewer than 15 pixels tall. Preserve
  // the silhouette and luminous markings while skipping small mechanical parts.
  if (detail < 0) {
    for (const z of [-1.34, 1.34]) {
      rolling = z
      rod(rubber, [-0.3, 0.73, z], [0.3, 0.73, z], 0.73, 0.73, 12)
      for (const s of [-1, 1]) ring(led, 0.31 * s, 0.73, z, 0.51, 0.063)
    }
    rolling = 0
    panel(paint, [
      [-2, 1.35, 0.1, 0.05],
      [-1.2, 1.46, 0.52, 0.24],
      [-0.42, 1.06, 0.57, 0.72],
      [0.48, 1.01, 0.5, 0.5],
      [1.68, 1.63, 0.37, 0.09],
    ])
    rod(led, [-0.43, 1.68, 1.73], [0.43, 1.68, 1.73], 0.065)
    rod(led, [-0.33, 1.42, -1.92], [0.33, 1.42, -1.92], 0.054)
    rod(suit, [0, 1.44, 0.38], [0, 1.852, -0.52], 0.364, 0.44, 8)
    oval(paint, 0, 2.2, -0.81, 0.356, 0.368, 0.422)
    oval(led, 0, 2.18, -0.812, 0.377, 0.074, 0.444)
    for (const s of [-1, 1]) {
      rod(led, [s * 0.56, 0.72, -0.74], [s * 0.55, 1.2, -0.22], 0.066)
      rod(led, [s * 0.32, 2.09, -0.28], [s * 0.112, 1.79, 0.44], 0.045)
      rod(
        carbon,
        [s * 0.418, 1.959, -0.45],
        [s * 0.65, 1.5, -0.05],
        0.214,
        0.164,
      )
      rod(led, [s * 0.65, 1.545, -0.05], [s * 0.551, 1.46, -0.91], 0.044)
    }
    const g = mergeGeometries(parts)
    layouts.set(detail, g)
    return g
  }
  for (const z of [-1.34, 1.34]) {
    rolling = z
    const rear = z > 0,
      h = 0.735,
      w = rear ? 0.355 : 0.283
    // Broad, rounded tire with a recessed centre band and carved shoulder grooves.
    const profile = [
      [-1, 0.475],
      [-1.02, 0.546],
      [-0.97, 0.614],
      [-0.84, 0.674],
      [-0.65, 0.705],
      [-0.48, 0.718],
      [-0.45, 0.705],
      [-0.42, 0.721],
      [-0.2, 0.731],
      [-0.17, 0.719],
      [-0.14, 0.733],
      [0, 0.735],
    ]
    const tire = profile.concat(
      profile
        .slice(0, -1)
        .reverse()
        .map(([x, y]) => [-x, y]),
    )
    put(
      new T.LatheGeometry(
        tire.map(([x, r]) => new T.Vector2(r, x * w)),
        ringSteps,
      ).rotateZ(-PI / 2),
      rubber,
      0,
      h,
      z,
    )
    for (const s of [-1, 1]) {
      const X = (x, y, d) => [s * x, y, d]
      rolling = z
      const cap = (m, x, r, depth = 0.03) =>
        rod(m, X(x - depth, h, z), X(x, h, z), r, r, ringSteps)
      cap(paint, w - 0.055, 0.505, w)
      ring(led, s * w, h, z, 0.534, 0.029)
      ring(led, s * (w + 0.006), h, z, 0.475, 0.014)
      ring(metal, s * (w - 0.027), h, z, 0.41, 0.026)
      cap(metal, w - 0.033, 0.295)
      cap(rubber, w - 0.021, 0.266)
      cap(paint, w + 0.008, 0.216)
      ring(led, s * (w + 0.008), h, z, 0.191, 0.012)
      if (near) {
        for (let i = 0; i < 10; i++) {
          const a = (TAU * i) / 10
          const hub = (radius, angle, depth) =>
            X(
              w + depth,
              h + Math.sin(angle) * radius,
              z - Math.cos(angle) * radius,
            )
          rod(
            carbon,
            hub(0.247, a, -0.05),
            hub(0.429, a + 0.29, -0.06),
            0.039,
            0.061,
            6,
          )
          if (fine) {
            rod(metal, hub(0.233, a, -0.02), hub(0.233, a, 0), 0.014, 0.014, 6)
            ring(edge, s * (w + 0.006), h, z, 0.535, 0.009, a, 0.31)
          }
        }
        ring(paint, s * (w + 0.014), h, z, 0.578, 0.021)
        cap(metal, w + 0.055, 0.118, 0.1)
        cap(rubber, w + 0.063, 0.076)
        cap(led, w + 0.067, 0.032)
      }
      rolling = 0
      if (rear) {
        panel(
          carbon,
          [
            [0.04, 0.63, 0.03, 0.02, 0.4],
            [0.33, 0.75, 0.098, 0.165, 0.42],
            [1.22, 0.732, 0.074, 0.115, w + 0.065],
            [1.48, 0.735, 0.012, 0.02, w + 0.05],
          ],
          s,
        )
        tube(
          led,
          [X(0.51, 0.8, 0.25), X(0.51, 0.81, 0.56), X(0.451, 0.79, 1.19)],
          0.016,
        )
        if (near) {
          rod(metal, X(0.44, 0.8, 0.96), X(0.35, 1.2, 0.36), 0.058)
          rod(
            paint,
            X(0.399, 0.738, 1.34),
            X(0.513, 0.738, 1.34),
            0.129,
            0.098,
            8,
          )
          ring(metal, s * 0.514, h, z, 0.068, 0.011)
          for (let i = 0; i < 6; i++)
            rod(
              rubber,
              X(0.415, 0.887 + i * 0.036, 0.817 - i * 0.055),
              X(0.41, 0.9 + i * 0.036, 0.794 - i * 0.055),
              0.079,
            )
        }
      } else {
        rod(metal, X(0.326, h, z), X(0.313, 1.55, -0.89), 0.061)
        rod(paint, X(0.332, h, z), X(0.341, 1.13, -1.12), 0.113, 0.088)
        tube(
          led,
          [X(0.434, 0.77, -1.33), X(0.426, 0.91, -1.26), X(0.4, 1.05, -1.21)],
          0.013,
        )
      }
    }
  }
  // Monocoque, engine, front fairing and canopy
  panel(carbon, [
    [-1.04, 0.81, 0.06, 0.02],
    [-0.72, 0.92, 0.44, 0.53],
    [-0.35, 0.93, 0.55, 0.646],
    [0.38, 0.83, 0.493, 0.58],
    [0.79, 1.11, 0.27, 0.15],
    [1.06, 1.36, 0.017, 0.01],
  ])
  panel(paint, [
    [-2.038, 1.29, 0.018, 0.012],
    [-1.85, 1.412, 0.324, 0.083],
    [-1.41, 1.535, 0.503, 0.133],
    [-0.99, 1.424, 0.536, 0.332],
    [-0.59, 1.343, 0.49, 0.436],
    [-0.23, 1.36, 0.39, 0.267],
    [0.19, 1.313, 0.24, 0.055],
  ])
  panel(glass, [
    [-1.978, 1.377, 0.08, 0.008],
    [-1.64, 1.588, 0.283, 0.046],
    [-1.32, 1.706, 0.313, 0.105],
    [-1.02, 1.71, 0.271, 0.155],
    [-0.893, 1.667, 0.25, 0.084],
  ])
  panel(suit, [
    [-0.27, 1.313, 0.16, 0.026],
    [0.235, 1.28, 0.362, 0.084],
    [0.6, 1.365, 0.394, 0.095],
    [1.043, 1.49, 0.32, 0.067],
  ])
  // Forked tail lights and integrated exhausts
  panel(carbon, [
    [0.39, 1.285, 0.3, 0.03],
    [0.96, 1.476, 0.5, 0.122],
    [1.39, 1.573, 0.476, 0.095],
    [1.78, 1.664, 0.17, 0.036],
    [1.839, 1.68, 0.016, 0.006],
  ])
  for (const s of [-1, 1]) {
    const X = (x, y, z) => [x * s, y, z]
    const strip = (m, points, r) =>
      tube(
        m,
        points.map((p) => X(...p)),
        r,
      )
    panel(
      carbon,
      [
        [-1.914, 1.39, 0.01, 0.01, 0.238],
        [-1.485, 1.426, 0.142, 0.077, 0.382, 0.063],
        [-1.101, 1.363, 0.143, 0.177, 0.46, 0.104],
        [-0.71, 0.995, 0.133, 0.366, 0.484, 0.133],
        [-0.45, 0.619, 0.13, 0.177, 0.472, 0.06],
        [-0.22, 0.45, 0.065, 0.028, 0.391],
      ],
      s,
    )
    panel(
      paint,
      [
        [-1.89, 1.451, 0.03, 0.006, 0.173],
        [-1.548, 1.591, 0.139, 0.034, 0.32, 0.018],
        [-1.14, 1.683, 0.182, 0.075, 0.439, 0.054],
        [-0.91, 1.613, 0.117, 0.034, 0.492, 0.032],
        [-0.72, 1.548, 0.028, 0.008, 0.52],
      ],
      s,
    )
    strip(
      white,
      [
        [0.032, 1.39, -1.99],
        [0.239, 1.464, -1.86],
        [0.405, 1.526, -1.68],
        [0.512, 1.565, -1.518],
      ],
      0.029,
    )
    strip(
      led,
      [
        [0.058, 1.351, -2.015],
        [0.315, 1.39, -1.81],
        [0.522, 1.486, -1.57],
      ],
      0.012,
    )
    strip(
      metal,
      [
        [0.078, 1.396, -1.975],
        [0.261, 1.618, -1.613],
        [0.289, 1.794, -1.239],
      ],
      0.012,
    )
    for (let i = 0; i < 3; i++) {
      const y = 0.685 + i * 0.127
      panel(
        rubber,
        [
          [-0.975, y + 0.035, 0.01, 0.01, 0.489],
          [-0.806, y + 0.036, 0.055, 0.063, 0.563],
          [-0.359, y + 0.223, 0.045, 0.06, 0.539],
          [-0.185, y + 0.266, 0.006, 0.005, 0.508],
        ],
        s,
      )
      strip(
        led,
        [
          [0.61, y + 0.03, -0.83],
          [0.613, y + 0.125, -0.567],
          [0.585, y + 0.19, -0.373],
        ],
        0.024,
      )
    }
    panel(
      paint,
      [
        [0.547, 1.321, 0.027, 0.039, 0.368],
        [0.936, 1.503, 0.146, 0.114, 0.421, 0.047],
        [1.412, 1.634, 0.119, 0.087, 0.433, 0.024],
        [1.826, 1.753, 0.016, 0.014, 0.489],
      ],
      s,
    )
    strip(
      led,
      [
        [0.041, 1.648, 1.829],
        [0.279, 1.676, 1.712],
        [0.48, 1.759, 1.818],
      ],
      0.033,
    )
    strip(
      led,
      [
        [0.557, 1.54, 0.904],
        [0.543, 1.621, 1.407],
        [0.485, 1.739, 1.797],
      ],
      0.021,
    )
    strip(
      edge,
      [
        [0.043, 1.652, 1.856],
        [0.277, 1.68, 1.738],
        [0.478, 1.763, 1.845],
      ],
      0.009,
    )
    if (near) {
      panel(
        metal,
        [
          [0.659, 1.211, 0.035, 0.01, 0.388],
          [0.92, 1.254, 0.091, 0.065, 0.435],
          [1.535, 1.443, 0.098, 0.048, 0.449],
          [1.611, 1.454, 0.013, 0.003, 0.449],
        ],
        s,
      )
      strip(
        led,
        [
          [0.527, 1.282, 0.936],
          [0.545, 1.415, 1.399],
          [0.516, 1.456, 1.546],
        ],
        0.015,
      )
      rod(
        carbon,
        X(0.395, 0.916, 0.39),
        X(0.478, 1.18, 1.521),
        0.096,
        0.124,
        10,
      )
      rod(metal, X(0.478, 1.18, 1.51), X(0.481, 1.192, 1.57), 0.121, 0.099, 10)
      rod(
        rubber,
        X(0.481, 1.192, 1.57),
        X(0.481, 1.196, 1.587),
        0.088,
        0.084,
        10,
      )
      rod(led, X(0.481, 1.196, 1.587), X(0.481, 1.199, 1.598), 0.064, 0.061)
      for (let i = 0; i < 5; i++) {
        const z = 1.09 + i * 0.075
        strip(
          rubber,
          [
            [0.486, 1.598 + i * 0.024, z],
            [0.54, 1.609 + i * 0.025, z + 0.06],
          ],
          0.014,
        )
      }
      for (let i = 0; i < 4; i++)
        rod(
          metal,
          X(0.48, 0.53 + i * 0.085, 0.084),
          X(0.49, 0.53 + i * 0.085, 0.32),
          0.025,
        )
      rod(paint, X(0.4, 0.96, 0.29), X(0.57, 0.96, 0.29), 0.215, 0.186, 16)
      ring(metal, s * 0.57, 0.96, 0.29, 0.145, 0.018)
      ring(led, s * 0.577, 0.96, 0.29, 0.116, 0.011)
      rod(metal, X(0.075, 1.53, -0.714), X(0.65, 1.5, -0.876), 0.047)
    }
  }
  // Outer fins frame the ram-air intake without covering the light blades.
  for (const s of [-1, 1]) {
    const X = (x, y, z) => [x * s, y, z]
    panel(
      paint,
      [
        [-1.71, 1.426, 0.005, 0.006, 0.441],
        [-1.275, 1.459, 0.039, 0.102, 0.573, 0.016],
        [-0.926, 1.334, 0.071, 0.174, 0.614, 0.056],
        [-0.524, 1.373, 0.055, 0.092, 0.606, 0.013],
        [-0.227, 1.481, 0.006, 0.005, 0.512],
      ],
      s,
    )
    panel(
      carbon,
      [
        [-1.35, 1.223, 0.01, 0.01, 0.543],
        [-0.986, 1.166, 0.134, 0.048, 0.566, 0.01],
        [-0.64, 1.139, 0.079, 0.023, 0.59, 0.029],
        [-0.435, 1.122, 0.013, 0.012, 0.501],
      ],
      s,
    )
    panel(
      paint,
      [
        [-0.934, 0.713, 0.008, 0.01, 0.477],
        [-0.631, 0.598, 0.068, 0.094, 0.515],
        [-0.121, 0.481, 0.062, 0.109, 0.511],
        [0.458, 0.652, 0.018, 0.023, 0.451],
      ],
      s,
    )
    tube(
      led,
      [X(0.536, 0.559, -0.71), X(0.573, 0.454, -0.287), X(0.515, 0.526, 0.133)],
      0.015,
    )
    if (near) {
      for (let j = 0; j < 4; j++)
        tube(
          rubber,
          [
            X(0.675, 1.344 + j * 0.046, -0.974),
            X(0.668, 1.394 + j * 0.043, -0.796),
            X(0.638, 1.439 + j * 0.034, -0.592),
          ],
          0.012,
        )
      tube(
        metal,
        [
          X(0.383, 1.528, -1.685),
          X(0.563, 1.551, -1.294),
          X(0.651, 1.53, -1.006),
        ],
        0.008,
      )
      panel(
        paint,
        [
          [0.411, 1.359, 0.029, 0.012, 0.377],
          [0.856, 1.422, 0.063, 0.078, 0.469],
          [1.405, 1.548, 0.061, 0.056, 0.473],
          [1.718, 1.618, 0.013, 0.007, 0.453],
        ],
        s,
      )
    }
  }
  rider = true
  // Racing tuck, with thighs alongside the tank and forearms on the bars.
  oval(suit, 0, 1.519, 0.418, 0.378, 0.251, 0.377, 0.18)
  panel(suit, [
    [-0.643, 1.989, 0.203, 0.142],
    [-0.434, 1.976, 0.449, 0.28],
    [-0.136, 1.885, 0.407, 0.289],
    [0.211, 1.721, 0.319, 0.242],
    [0.539, 1.553, 0.298, 0.137],
  ])
  panel(carbon, [
    [-0.561, 2.214, 0.157, 0.01],
    [-0.35, 2.197, 0.319, 0.104],
    [-0.045, 2.09, 0.315, 0.113],
    [0.214, 1.985, 0.239, 0.078],
    [0.513, 1.782, 0.161, 0.027],
  ])
  // Raised spine plates follow the curved back of the rider
  for (let i = 0; i < (near ? 6 : 3); i++) {
    const t = i / (near ? 6 : 3),
      z = -0.35 + 0.868 * t,
      y = 2.305 - 0.265 * t - 0.197 * t * t
    panel(i % 2 ? paint : metal, [
      [z, y, 0.103, 0.012],
      [z + 0.057, y - 0.004 - 0.02 * t, 0.129, 0.034],
      [z + 0.155, y - 0.054 - 0.074 * t, 0.075, 0.016],
    ])
    if (near)
      rod(
        led,
        [0, y + 0.021, z + 0.009],
        [0, y + 0.001 - 0.043 * t, z + 0.113],
        0.017,
        0.021,
      )
  }
  for (const s of [-1, 1]) {
    const X = (x, y, z) => [x * s, y, z]
    const strip = (m, points, r) =>
      tube(
        m,
        points.map((p) => X(...p)),
        r,
      )
    strip(
      led,
      [
        [0.337, 2.139, -0.394],
        [0.286, 2.191, -0.207],
        [0.228, 2.095, 0.071],
        [0.14, 1.953, 0.352],
        [0.124, 1.862, 0.464],
      ],
      0.022,
    )
    panel(
      paint,
      [
        [-0.423, 2.126, 0.091, 0.054, 0.27],
        [-0.197, 2.092, 0.128, 0.093, 0.254, -0.061],
        [0.132, 1.978, 0.087, 0.079, 0.208, -0.055],
        [0.352, 1.893, 0.035, 0.007, 0.176],
      ],
      s,
    )
    rod(suit, X(0.223, 1.514, 0.527), X(0.532, 1.015, -0.09), 0.215, 0.183)
    oval(carbon, ...X(0.43, 1.305, 0.23), 0.205, 0.178, 0.433, 0.662)
    strip(
      accent,
      [
        [0.605, 1.131, 0.024],
        [0.588, 1.316, 0.243],
        [0.475, 1.507, 0.528],
      ],
      0.044,
    )
    strip(
      led,
      [
        [0.633, 1.155, 0.054],
        [0.609, 1.335, 0.232],
        [0.488, 1.511, 0.513],
      ],
      0.014,
    )
    oval(paint, ...X(0.547, 1.032, -0.065), 0.185, 0.226, 0.237, 0.06)
    rod(suit, X(0.537, 1.027, -0.03), X(0.521, 0.739, 0.594), 0.159, 0.111)
    rod(carbon, X(0.547, 0.998, 0.117), X(0.54, 0.779, 0.581), 0.164, 0.132)
    oval(rubber, ...X(0.53, 0.626, 0.483), 0.152, 0.129, 0.297, -0.149)
    oval(paint, ...X(0.53, 0.717, 0.597), 0.153, 0.184, 0.153)
    strip(
      led,
      [
        [0.646, 0.668, 0.67],
        [0.559, 0.67, 0.759],
        [0.484, 0.67, 0.757],
      ],
      0.014,
    )
    rod(suit, X(0.383, 2.037, -0.388), X(0.692, 1.626, -0.044), 0.183, 0.144)
    oval(carbon, ...X(0.464, 2.03, -0.348), 0.23, 0.188, 0.243, 0.31)
    oval(paint, ...X(0.475, 2.109, -0.353), 0.227, 0.137, 0.239, 0.26)
    strip(
      led,
      [
        [0.355, 2.211, -0.246],
        [0.529, 2.174, -0.145],
        [0.686, 2.098, -0.274],
        [0.679, 2.088, -0.446],
      ],
      0.02,
    )
    rod(carbon, X(0.685, 1.64, -0.058), X(0.578, 1.525, -0.853), 0.151, 0.101)
    oval(paint, ...X(0.694, 1.655, -0.069), 0.154, 0.154, 0.174)
    strip(
      led,
      [
        [0.724, 1.655, 0.083],
        [0.842, 1.692, -0.089],
        [0.786, 1.652, -0.339],
        [0.699, 1.593, -0.661],
      ],
      0.017,
    )
    oval(suit, ...X(0.557, 1.525, -0.875), 0.133, 0.118, 0.157)
    if (near) {
      panel(
        carbon,
        [
          [-0.578, 2.127, 0.019, 0.011, 0.526],
          [-0.421, 2.136, 0.09, 0.092, 0.587, -0.035],
          [-0.149, 2.114, 0.09, 0.076, 0.57, -0.026],
          [-0.018, 2.042, 0.016, 0.009, 0.541],
        ],
        s,
      )
      strip(
        metal,
        [
          [0.69, 2.12, -0.349],
          [0.666, 2.114, -0.216],
          [0.57, 2.053, -0.019],
        ],
        0.009,
      )
      panel(
        carbon,
        [
          [-0.271, 1.048, 0.008, 0.013, 0.571],
          [-0.09, 1.04, 0.067, 0.178, 0.69],
          [0.109, 0.975, 0.061, 0.128, 0.665],
          [0.239, 0.937, 0.016, 0.019, 0.621],
        ],
        s,
      )
      strip(
        led,
        [
          [0.701, 1.168, -0.086],
          [0.757, 1.108, -0.038],
          [0.744, 1.024, 0.049],
        ],
        0.015,
      )
      for (let i = 0; i < 4; i++) {
        const t = i * 0.055
        rod(
          rubber,
          X(0.571 + t * 0.44, 1.202 + t, 0.013 - t * 0.55),
          X(0.589 + t * 0.44, 1.217 + t, 0.019 - t * 0.55),
          0.081,
          0.084,
        )
        rod(
          paint,
          X(0.457 + t, 1.543, -0.955),
          X(0.463 + t, 1.471, -0.956),
          0.031,
        )
        rod(
          metal,
          X(0.551, 0.839 + t * 0.53, 0.429 - t),
          X(0.55, 0.852 + t * 0.53, 0.404 - t),
          0.155,
          0.151,
        )
        strip(
          i === 0 ? accent : suit,
          [
            [0.126, 1.856 + t, 0.455 - t * 1.72],
            [0.264, 1.836 + t, 0.371 - t * 1.79],
            [0.346, 1.737 + t, 0.289 - t * 1.9],
          ],
          0.033,
        )
      }
      rod(metal, X(0.63, 1.56, -0.633), X(0.625, 1.55, -0.686), 0.119)
      rod(paint, X(0.478, 1.953, -0.244), X(0.616, 1.799, -0.091), 0.178, 0.157)
      strip(
        accent,
        [
          [0.593, 1.974, -0.162],
          [0.713, 1.848, -0.069],
          [0.741, 1.756, -0.018],
        ],
        0.034,
      )
      strip(
        led,
        [
          [0.571, 1.961, -0.115],
          [0.641, 1.876, -0.035],
          [0.71, 1.761, 0.046],
        ],
        0.013,
      )
      strip(
        metal,
        [
          [0.683, 1.15, -0.065],
          [0.74, 1.074, -0.063],
          [0.69, 0.963, -0.051],
        ],
        0.016,
      )
      for (let i = 0; i < 3; i++)
        strip(
          rubber,
          [
            [0.585, 2.174 - i * 0.024, -0.168 + i * 0.016],
            [0.644, 2.14 - i * 0.024, -0.196 + i * 0.013],
          ],
          0.009,
        )
    }
  }
  // Helmet, swept visor and recessed luminous brow
  oval(suit, 0, 2.129, -0.563, 0.243, 0.225, 0.245)
  oval(carbon, 0, 2.313, -0.72, 0.359, 0.365, 0.424, 0.167)
  oval(glass, 0, 2.319, -0.799, 0.373, 0.192, 0.409, -0.077)
  oval(paint, 0, 2.443, -0.721, 0.365, 0.266, 0.444, 0.09)
  panel(paint, [
    [-1.167, 2.157, 0.068, 0.017],
    [-1.128, 2.159, 0.201, 0.068],
    [-0.925, 2.129, 0.316, 0.114],
    [-0.613, 2.127, 0.31, 0.101],
    [-0.425, 2.16, 0.183, 0.029],
  ])
  for (const s of [-1, 1]) {
    const X = (x, y, z) => [x * s, y, z]
    const strip = (m, points, r) =>
      tube(
        m,
        points.map((p) => X(...p)),
        r,
      )
    const visor = [
      [0, 2.281, -1.212],
      [0.165, 2.317, -1.175],
      [0.294, 2.366, -1.046],
      [0.366, 2.398, -0.877],
      [0.36, 2.419, -0.72],
    ]
    strip(led, visor, 0.018)
    strip(
      edge,
      visor.map(([x, y, z]) => [x, y + 0.006, z - 0.014]),
      0.009,
    )
    panel(
      carbon,
      [
        [-1.13, 2.481, 0.014, 0.016, 0.122],
        [-0.911, 2.612, 0.078, 0.031, 0.18, -0.029],
        [-0.71, 2.637, 0.076, 0.033, 0.197, -0.037],
        [-0.416, 2.539, 0.058, 0.027, 0.199, -0.026],
        [-0.282, 2.439, 0.011, 0.017, 0.143],
      ],
      s,
    )
    strip(
      led,
      [
        [0.049, 2.402, -0.291],
        [0.164, 2.439, -0.331],
        [0.311, 2.441, -0.488],
        [0.351, 2.427, -0.602],
      ],
      0.015,
    )
    strip(
      metal,
      [
        [0.328, 2.356, -0.563],
        [0.269, 2.328, -0.421],
        [0.108, 2.347, -0.286],
      ],
      0.013,
    )
    if (near) {
      rod(
        paint,
        X(0.317, 2.301, -0.665),
        X(0.382, 2.301, -0.665),
        0.129,
        0.098,
        14,
      )
      ring(metal, s * 0.383, 2.301, -0.665, 0.079, 0.009)
      ring(led, s * 0.386, 2.301, -0.665, 0.05, 0.009)
      strip(
        paint,
        [
          [0.379, 2.276, -0.666],
          [0.32, 2.201, -0.922],
          [0.155, 2.159, -1.141],
        ],
        0.036,
      )
      for (let i = 0; i < 3; i++) {
        strip(
          metal,
          [
            [0.171, 2.118 + i * 0.022, -1.124],
            [0.23, 2.126 + i * 0.022, -1.07],
          ],
          0.006,
        )
        strip(
          carbon,
          [
            [0.058, 2.43 + i * 0.035, -0.299 - i * 0.011],
            [0.186, 2.47 + i * 0.035, -0.338 - i * 0.018],
          ],
          0.011,
        )
      }
    }
  }
  const g = mergeGeometries(parts)
  layouts.set(detail, g)
  return g
}

const vertexShader = `
 attribute float surface,axle;
 uniform float spin;
 varying vec3 vN,vWorld,vLocal;
 varying float vKind;
 void main(){
   vec3 p=position,n=normal;
   if(abs(axle)>0.1){
     mat2 rot=mat2(cos(spin),-sin(spin),sin(spin),cos(spin));
     vec2 hub=vec2(.735,axle);
     p.yz=rot*(p.yz-hub)+hub;
     n.yz=rot*n.yz;
   }
   vKind=surface;
   vLocal=position;
   vWorld=(modelMatrix*vec4(p,1.)).xyz;
   vN=mat3(modelMatrix)*n;
   gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
 }`
const fragmentShader = `
 uniform sampler2D city, weave;
 uniform vec3 tint;
 varying vec3 vN,vWorld,vLocal;
 varying float vKind;

 void main(){
   vec3 view=normalize(cameraPosition-vWorld);
   vec3 n=normalize(vN);
   if(dot(n,view)<0.)n=-n;
   float f=pow(1.-clamp(dot(view,n),0.,1.),3.);
   vec3 ray=reflect(-view,n);
   float horiz=atan(ray.x,ray.z)*.63662+2.;
   vec3 env=texture2D(city,vec2(horiz,.38+ray.y*.57),1.2).rgb;
   float pattern=texture2D(weave,vec2(vLocal.z+.58*vLocal.x,vLocal.y-.76*vLocal.x)*1.24).r;
   float soft=pow(max(0.,dot(ray,normalize(vec3(.4,.96,-.3)))),7.);
   float strip=exp(-abs(ray.y-.61)*39.)+.47*exp(-abs(ray.y-.26)*67.);
   float under=pow(max(0.,-n.y),3.);
   vec3 light=vec3(.69,.86,1.)*(strip*.62+soft*.17)+vec3(.59,.22,.85)*pow(max(0.,-ray.x),18.)*.32;
   vec3 rim=mix(vec3(.46,.51,.79),tint,.56)*f;
   float k=floor(vKind+.5);
   vec3 c=vec3(.006,.011,.021)+(.195+f*.54)*env+light+rim*.32;
   if(k==1.)c=c*.49+vec3(.011,.013,.022)*(pattern*3.2);
   if(k==2.)c=vec3(.038,.05,.083)+env*.43+light*1.35+rim;
   if(k==3.)c=vec3(.004,.006,.011)+(.025+.12*soft+.06*strip+f*.027)*vec3(.41,.44,.56)+env*.047;
   if(k==4.)c=vec3(.001,.003,.008)+env*.12+rim*.26+light*.43;
   if(k==8.)c=vec3(.008,.009,.015)*(.31+pattern*2.7)+env*.082+light*.09+rim*.26;
   if(k==9.)c=tint*.43+env*.34+light*.45;
   c+=tint*under*.022;
   if(k==5.)c=tint*1.8+vec3(.016);
   if(k==6.)c=vec3(.92,.98,1.);
   if(k==7.)c=mix(tint,vec3(1.),.67);
   float fog=1.-exp(-.000009*dot(cameraPosition-vWorld,cameraPosition-vWorld));
   gl_FragColor=vec4(mix(c,vec3(.052,.075,.19),fog),1.);
   #include <colorspace_fragment>
 }`

export function bike(color, glow, sky, weave, local = false) {
  const root = new T.Group(),
    chassis = new T.Group()
  root.add(chassis)
  const tint = new T.Color(color)
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: T.DoubleSide,
    uniforms: {
      spin: { value: 0 },
      tint: { value: tint },
      city: { value: sky },
      weave: { value: weave },
    },
  })
  const body = new T.Mesh(geometry(local ? 2 : -1), material)
  chassis.add(body)
  function pool(y, w, d, c, opacity, blending) {
    const plane = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        map: glow,
        transparent: true,
        color: c,
        depthWrite: false,
        blending,
        opacity,
      }),
    )
    plane.rotation.x = -PI / 2
    plane.position.y = y
    root.add(plane)
    return plane
  }
  const ground = pool(0.025, 4.2, 6.6, color, 0.65, T.AdditiveBlending)
  const shadow = pool(0.041, 2.1, 5.6, 0x000000, 1, T.NormalBlending)
  shadow.renderOrder = 1
  if (local)
    for (const z of [-1.34, 1.34]) {
      const contact = pool(0.044, 1.72, 2.52, 0x000000, 1.7, T.NormalBlending)
      contact.position.z = z
      contact.renderOrder = 2
    }
  const flares = []
  function flare(x, y, z, w, h, opacity, whiteLight = false) {
    const f = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color: whiteLight ? 0xecffff : color,
        transparent: true,
        opacity,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    f.position.set(x, y, z)
    f.scale.set(w, h, 1)
    f.userData = { opacity, whiteLight }
    flares.push(f)
    chassis.add(f)
  }
  flare(0, 1.42, -2.015, 2.4, 0.36, 0.95, true)
  flare(0, 1.69, 1.858, 2.02, 0.52, 0.67)
  if (local) {
    flare(0, 2.176, -1.323, 1.39, 0.31, 0.52)
    flare(0, 2.29, -0.375, 1.1, 0.24, 0.46)
    for (const s of [-1, 1]) {
      flare(0.483 * s, 1.203, 1.617, 0.63, 0.54, 0.59)
      flare(0.542 * s, 1.619, 1.36, 0.74, 0.57, 0.29)
      flare(0.647 * s, 1.03, -0.562, 0.7, 0.84, 0.35)
      flare(0.685 * s, 2.012, -0.378, 0.6, 0.34, 0.29)
      for (const z of [-1.34, 1.34]) flare(0.35 * s, 0.735, z, 2.82, 2.82, 0.14)
    }
  }
  root.paint = (c) => {
    tint.set(c)
    ground.material.color.copy(tint)
    for (const f of flares)
      if (!f.userData.whiteLight) f.material.color.copy(tint)
  }
  root.update = (p, dt, distance) => {
    body.geometry = geometry(
      local ? 2 : distance < 24 ? 1 : distance < 55 ? 0 : -1,
    )
    material.uniforms.spin.value =
      (material.uniforms.spin.value + (dt * p.speed) / 0.735) % TAU
    chassis.rotation.z +=
      (-p.turn * 0.46 * Math.min(1, p.speed / 16) - chassis.rotation.z) *
      (1 - Math.exp(-dt * 9))
    chassis.position.y = 0.36 * (1 - Math.cos(chassis.rotation.z))
    for (const f of flares) {
      f.visible = distance < 45
      f.material.opacity = f.userData.opacity * (p.boost ? 1.58 : 1)
    }
    ground.visible = shadow.visible = distance < 58
    ground.material.opacity = p.boost ? 1 : 0.56
  }
  return root
}

export function loadWeave() {
  const t = new T.TextureLoader().load(
    new URL('../art/weave.webp', import.meta.url).href,
  )
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  return t
}
