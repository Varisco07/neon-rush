import * as T from 'three'
import { POWER } from './map.js'

// The same transparent image supplies the world, minimap and touch control.
export const symbols = new Image()
symbols.src = new URL('../art/energies.webp', import.meta.url).href
export const cells = { shield: 0, turbo: 1, jump: 2 }
export function energyStations(scene, glow, layout) {
  const stations = []
  const types = layout.race
    ? layout.pads.map((p) => p.type)
    : ['turbo', 'shield', 'jump']
  for (const type of types) {
    const info = POWER[type]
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
    const map = new T.Texture(symbols)
    map.colorSpace = T.SRGBColorSpace
    map.repeat.set(1 / 3, 1)
    map.offset.set(cells[type] / 3, 0)
    if (symbols.complete) map.needsUpdate = true
    else
      symbols.addEventListener(
        'load',
        () => {
          map.needsUpdate = true
        },
        { once: true },
      )
    const emblem = new T.Sprite(
      new T.SpriteMaterial({
        map,
        depthWrite: false,
        transparent: true,
        fog: false,
      }),
    )
    emblem.renderOrder = 2
    core.add(emblem)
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
    stations.push({ group, core, emblem, g })
  }
  return (s, camera) => {
    for (const [i, { group, core, emblem, g }] of stations.entries()) {
      const pickup = s.pickups[i]
      group.visible = !!pickup && !pickup.until
      if (!group.visible) continue
      const pad = s.arena.pads[pickup.pad]
      group.position.set(pad.x, pad.y, pad.z)
      const distance = group.position.distanceTo(camera.position)
      if (layout.race && distance > 160) {
        group.visible = false
        continue
      }
      const size = T.MathUtils.clamp(distance * 0.086, 5.25, 10)
      emblem.scale.setScalar(size)
      emblem.material.opacity = T.MathUtils.smoothstep(distance, 7, 13)
      core.position.y = size * 0.51 + 0.8 + 0.23 * Math.sin(s.t * 3)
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

// Short streaks sweep past the edge of the chase camera. The center is kept
// clear for reading riders, trails and pickups even at full turbo.
export function slipstream(camera) {
  const seeds = []
  for (let i = 0; i < 88; i++) {
    const angle = i * 2.399963
    for (const end of [0, 1]) seeds.push(angle, (i * 0.61803) % 1, end)
  }
  const lines = new T.BufferGeometry()
  lines.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const uniforms = { power: { value: 0 }, elapsed: { value: 0 } }
  const shader = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.AdditiveBlending,
    uniforms,
    vertexShader: `
    uniform float power,elapsed;
    varying float opacity;
    void main(){
      float t=fract(elapsed+position.y);
      float angle=position.x;
      float radius=.73+.64*t+position.z*(.04+power*.22);
      vec2 dir=vec2(cos(angle),sin(angle));
      gl_Position=vec4(dir*radius,0.,1.);
      opacity=sin(t*3.14159)*power*(1.-position.z)*.59;
    }`,
    fragmentShader: `
    varying float opacity;
    void main(){gl_FragColor=vec4(.55,.88,1.,opacity);}`,
  })
  const streaks = new T.LineSegments(lines, shader)
  streaks.frustumCulled = false
  streaks.renderOrder = 10
  streaks.layers.set(1)
  camera.add(streaks)
  return (fast, dt) => {
    streaks.visible = fast > 0.08
    uniforms.elapsed.value =
      (uniforms.elapsed.value + dt * (1 + fast * 1.6)) % 1
    uniforms.power.value = fast * fast
  }
}
