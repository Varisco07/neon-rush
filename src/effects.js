import * as T from 'three'
import { POWER, PADS } from './map.js'

export function energyStations(scene, glow, texture) {
  const stations = {}
  for (const [type, info] of Object.entries(POWER)) {
    const group = new T.Group()
    scene.add(group)
    const material = new T.MeshBasicMaterial({
      color: info.color,
      side: T.DoubleSide,
    })
    function ring(radius, width, y) {
      const mesh = new T.Mesh(
        new T.TorusGeometry(radius, width, 6, 48),
        material,
      )
      mesh.rotation.x = Math.PI / 2
      mesh.position.y = y
      group.add(mesh)
    }
    ring(3.55, 0.09, 0.13)
    ring(3.15, 0.04, 0.14)
    const pool = new T.Mesh(
      new T.PlaneGeometry(17, 17),
      new T.MeshBasicMaterial({
        color: info.color,
        map: glow,
        blending: T.AdditiveBlending,
        transparent: true,
        opacity: 0.93,
        depthWrite: false,
      }),
    )
    pool.position.y = 0.095
    pool.rotation.x = -Math.PI / 2
    group.add(pool)
    const core = new T.Group()
    group.add(core)
    const shell = new T.Mesh(
      new T.IcosahedronGeometry(2.32, 1),
      new T.MeshBasicMaterial({
        color: info.color,
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    core.add(shell)
    const edges = new T.LineSegments(
      new T.EdgesGeometry(shell.geometry, 19),
      new T.LineBasicMaterial({
        color: info.color,
        transparent: true,
        opacity: 0.45,
      }),
    )
    core.add(edges)
    const polygons = {
      shield: [
        [
          [-1, 1],
          [0, 1.35],
          [1, 1],
          [0.92, -0.22],
          [0.63, -0.83],
          [0, -1.36],
          [-0.63, -0.83],
          [-0.92, -0.22],
        ],
      ],
      turbo: [
        [
          [0.12, 1.55],
          [1, 1.55],
          [0.23, 0.27],
          [0.96, 0.27],
          [-0.6, -1.58],
          [-0.24, -0.26],
          [-0.92, -0.26],
        ],
      ],
      jump: [0, -1.07].map((y) => [
        [-1.28, y + 0.46],
        [0, 1.39 + y],
        [1.28, y + 0.46],
        [1.28, y - 0.27],
        [0, y + 0.61],
        [-1.28, y - 0.27],
      ]),
    }
    const glyph = new T.Group()
    for (const vertices of polygons[type]) {
      const outline = new T.Shape(vertices.map(([x, y]) => new T.Vector2(x, y)))
      if (type === 'shield') {
        const hole = new T.Path(
          vertices.map(([x, y]) => new T.Vector2(0.7 * x, 0.7 * y)),
        )
        outline.holes.push(hole)
      }
      const geo = new T.ExtrudeGeometry(outline, {
        depth: 0.18,
        bevelSize: 0.06,
        bevelThickness: 0.05,
        bevelSegments: 2,
      })
      glyph.add(
        new T.Mesh(geo, [
          new T.MeshBasicMaterial({ color: 0xffffff }),
          material,
        ]),
      )
    }
    core.add(glyph)
    const aura = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color: info.color,
        transparent: true,
        opacity: 0.87,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    aura.scale.setScalar(8)
    core.add(aura)
    const map = texture(384, 80, (ctx, w, h) => {
      ctx.fillStyle = '#061322ec'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = info.color
      ctx.fillRect(0, h - 6, w, 6)
      ctx.textAlign = 'center'
      ctx.font = '900 48px Orbitron, sans-serif'
      ctx.fillText(info.name.toUpperCase(), w / 2, 57)
    })
    const title = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }))
    group.add(title)
    const sparks = new Float32Array(26 * 3)
    for (let i = 0; i < 26; i++) {
      sparks[i * 3] = Math.sin(i * 2.4) * 3.3
      sparks[i * 3 + 2] = Math.cos(i * 2.4) * 3.3
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(sparks, 3))
    const particles = new T.Points(
      g,
      new T.PointsMaterial({
        color: info.color,
        size: 0.34,
        transparent: true,
        map: glow,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    group.add(particles)
    stations[type] = { group, core, edges, glyph, title, g }
  }
  return (s, camera) => {
    for (const pickup of s.pickups) {
      const { group, core, edges, glyph, title, g } = stations[pickup.type]
      group.visible = !pickup.until
      if (!group.visible) continue
      const pad = PADS[pickup.pad]
      group.position.set(pad.x, pad.y, pad.z)
      const distance = group.position.distanceTo(camera.position)
      const width = Math.max(5, Math.min(16, distance * 0.15))
      title.scale.set(width, width * 0.21, 1)
      title.position.y = 5.96 + width * 0.11
      title.visible = distance > 8 && distance < 155
      core.position.y = 3 + 0.37 * Math.sin(s.t * 3)
      glyph.quaternion.copy(camera.quaternion)
      edges.rotation.y = s.t * 1.6
      edges.rotation.x = s.t * 0.42
      for (let i = 0; i < 26; i++)
        g.attributes.position.setY(i, ((s.t + 3) * 2.65 + i * 1.94) % 5.1)
      g.attributes.position.needsUpdate = true
    }
  }
}
export function forceField() {
  const shell = new T.Mesh(
    new T.SphereGeometry(1, 32, 20),
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `varying float edge;
   void main(){
    vec4 pos=modelViewMatrix*vec4(position,1.);
    edge=pow(1.-abs(dot(normalize(normalMatrix*normal),normalize(pos.xyz))),2.);
    gl_Position=projectionMatrix*pos;
   }`,
      fragmentShader: `varying float edge;
    void main(){gl_FragColor=vec4(.15,.83,1.,.04+.95*edge);}`,
    }),
  )
  shell.position.y = 1.38
  shell.scale.set(1.76, 1.71, 2.7)
  return shell
}
