import * as T from 'three'
import { road } from './road.js'
import { angle } from './circuit.js'
import { solid, surface, RAMP } from './map.js'
import { energyStations, forceField, slipstream } from './effects.js'
import { bike, loadWeave } from './bike.js'
import { stadium } from './stadium.js'
import { raceDeck } from './deck.js'
import { trail } from './trail.js'
import { explosions } from './burst.js'
import { COLORS, SPEED } from './sim.js'
const sky = new T.TextureLoader().load(
  new URL('../art/sky.webp', import.meta.url).href,
)
sky.colorSpace = T.SRGBColorSpace
sky.wrapS = T.MirroredRepeatWrapping
sky.repeat.x = 4
const weave = loadWeave()

function texture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  return t
}
function arena(scene, sky, glow, metal, layout) {
  const { size, scale, launchers } = layout
  const bg = new T.Mesh(
    new T.CylinderGeometry(630, 630, 420, 120, 1, true),
    new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false }),
  )
  // Extend the top of the panorama into a dark canopy for high jumps.
  const cap = new T.Mesh(
    new T.CircleGeometry(630, 120),
    new T.ShaderMaterial({
      uniforms: { sky: { value: sky } },
      vertexShader: `varying vec2 p;void main(){p=position.xy/630.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p; uniform sampler2D sky;
      void main(){
        float u=atan(p.x,p.y)*.63661977+2.;
        vec3 col=texture2D(sky,vec2(u,1.)).rgb;
        gl_FragColor=vec4(mix(vec3(.001,.002,.013),col,smoothstep(.72,1.,length(p))),1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  cap.rotation.x = Math.PI / 2
  cap.position.y = 210
  bg.add(cap)
  bg.scale.setScalar(scale)
  bg.position.y = 115 * scale
  bg.rotation.y = 0.95
  scene.add(bg)
  function box(parent, w, h, d, x, y, z, c) {
    const mesh = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshBasicMaterial({ color: c }),
    )
    mesh.position.set(x, y, z)
    parent.add(mesh)
  }
  const ad = texture(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = '#080c22'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#48ebff'
    ctx.font = '900 italic 53px Orbitron, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('NEON RUSH', 512, 84)
    ctx.fillStyle = '#fc2caa'
    for (let i = 0; i < 12; i++) {
      const x = i < 6 ? i * 45 : 754 + (i - 6) * 45
      ctx.beginPath()
      ctx.moveTo(x, 100)
      ctx.lineTo(x + 31, 28)
      ctx.lineTo(x + 50, 28)
      ctx.lineTo(x + 19, 100)
      ctx.fill()
    }
  })
  ad.wrapS = T.RepeatWrapping
  ad.repeat.x = Math.round(12 * scale)
  for (let side = 0; side < 4; side++) {
    const group = new T.Group()
    group.rotation.y = (side * Math.PI) / 2
    scene.add(group)
    const wall = new T.Mesh(
      new T.PlaneGeometry(size * 2, 3.8),
      new T.MeshBasicMaterial({ map: ad }),
    )
    wall.position.set(0, 1.9, -size)
    group.add(wall)
    for (const y of [0.14, 3.85])
      box(group, size * 2, 0.21, 0.24, 0, y, -size, 0xff3193)
  }

  // Each jump has a luminous runway facing its low end and a striped back.
  const { halfWidth: w, halfLength: l, height: h } = RAMP
  const profile = new T.Shape()
  profile.moveTo(-l, 0)
  profile.lineTo(l, 0)
  profile.lineTo(l, h)
  profile.closePath()
  const wedge = new T.ExtrudeGeometry(profile, {
    depth: 2 * w,
    bevelEnabled: false,
  })
  wedge.translate(0, 0, -w)
  const span = Math.hypot(2 * l, h)
  const body = new T.MeshBasicMaterial({ color: 0x151934 })
  for (const ramp of launchers) {
    const base = new T.Group()
    base.position.set(ramp.x, 0, ramp.z)
    base.rotation.y =
      (ramp.cross ? Math.PI / 2 : 0) + (ramp.sign < 0 ? Math.PI : 0)
    scene.add(base)
    const mesh = new T.Mesh(wedge, body)
    mesh.rotation.y = Math.PI / 2
    base.add(mesh)
    const slope = new T.Group()
    slope.position.y = h / 2
    slope.rotation.x = Math.atan2(h, 2 * l)
    base.add(slope)
    const deck = new T.Mesh(
      new T.PlaneGeometry(2 * w, span),
      new T.MeshBasicMaterial({ map: metal, color: 0x425c98 }),
    )
    deck.rotation.x = -Math.PI / 2
    deck.position.y = 0.018
    slope.add(deck)
    for (const side of [-1, 1]) {
      box(slope, 0.36, 0.15, span, side * (w - 0.2), 0.06, 0, 0xc96bff)
      box(slope, 0.11, 0.08, span, side * (w - 1), 0.05, 0, 0xeccfff)
      for (const z of [-8, -2, 4, 10]) {
        const stripe = new T.Mesh(
          new T.BoxGeometry(5, 0.1, 0.76),
          new T.MeshBasicMaterial({ color: 0xd986ff }),
        )
        stripe.position.set(side * 2.14, 0.08, z)
        stripe.rotation.y = -side * 0.53
        slope.add(stripe)
      }
    }
    for (const y of [0.35, h - 0.35])
      box(base, 2 * w, 0.22, 0.11, 0, y, -l, 0xff3293)
  }
  return bg
}
export function createWorld(parent, quality, layout) {
  const mobile = matchMedia('(pointer: coarse)').matches
  const adaptive = mobile && quality === 'auto'
  if (adaptive) quality = 'low'
  let resolution = 1.15,
    frameTime = 0,
    frames = 0
  const renderer = new T.WebGLRenderer({
    antialias: quality !== 'low',
    powerPreference: 'high-performance',
  })
  parent.replaceChildren(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(67, 1, 0.1, 1100 * layout.scale)
  scene.background = new T.Color(0x04081b)
  scene.fog = new T.FogExp2(0x32366d, 0.0036 / layout.scale)
  scene.add(camera)
  const wind = slipstream(camera)
  const glow = createGlow()
  const deck = raceDeck(scene, camera, quality, sky, layout)
  const bg = arena(scene, sky, glow, deck.metal, layout)
  // Scale only the stadium shell. Bikes, ramp geometry and trails retain their dimensions.
  const stands = new T.Group()
  stands.scale.setScalar(layout.scale)
  scene.add(stands)
  const animate = stadium(stands, glow, texture)
  if (layout.race) road(scene, texture)
  const stations = energyStations(scene, glow, layout)
  const racers = new Map(),
    bursts = explosions(scene, glow, quality)
  let yaw,
    follow,
    life,
    retreat = 0,
    shake = 0
  function resize() {
    // The old canvas can be wider than the new viewport during rotation.
    const width = parent.clientWidth || document.documentElement.clientWidth
    const height = parent.clientHeight || document.documentElement.clientHeight
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        adaptive
          ? Math.min(resolution, Math.sqrt(1000000 / (width * height)))
          : quality === 'low'
            ? 0.75
            : quality === 'high'
              ? 2
              : 1.25,
      ),
    )
    renderer.setSize(width, height, false)
    deck.resize(width, height)
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(parent)
  function explode(e, color, own, rider) {
    bursts.trigger(e, color, rider)
    if (own) shake = 0.62
  }
  function draw(s, id, dt) {
    // Keep UI text at native resolution. Only the 3D canvas adapts to load.
    if (adaptive && dt > 0 && s.t > 0) {
      frameTime += dt
      if (++frames === 60) {
        const next =
          frameTime > 1.85
            ? Math.max(0.75, resolution - 0.2)
            : frameTime < 1.17
              ? Math.min(1.15, resolution + 0.1)
              : resolution
        if (next !== resolution) {
          resolution = next
          resize()
        }
        frameTime = frames = 0
      }
    }
    const me = s.riders.find((p) => p.id === id) || s.riders[0]
    if (follow !== id || life !== me.life) {
      retreat = 0
      yaw = me.a
      follow = id
      life = me.life
    }
    yaw += angle(me.a - yaw) * (1 - Math.exp(-dt * 12))
    const fast = T.MathUtils.smoothstep(me.speed, SPEED.min, SPEED.turbo)
    animate(s.t)
    wind(me.wait || !me.lives ? 0 : fast, dt)
    const portrait = camera.aspect < 1
    const reveal = T.MathUtils.smootherstep(-s.t, 0.28, 3)
    const phase = T.MathUtils.smoothstep(-s.t, 0.38, 3)
    // The fly-around settles into the chase view before the controls unlock.
    const orbit = yaw + phase * 2.51
    const sx = Math.sin(orbit),
      cz = Math.cos(orbit)
    // Keep the explosion centered and pull back until the rider returns.
    const crashed = me.wait > 0 || !me.lives
    retreat = crashed ? 1 - (1 - retreat) * Math.exp(-dt * 5) : 0
    const d =
      5.7 * retreat +
      T.MathUtils.lerp(portrait ? 11.45 : 8.15, portrait ? 7.4 : 5.48, reveal)
    const offset = (portrait ? 0.79 : 1.98) * (1 - phase) * (1 - retreat)
    shake *= Math.exp(-dt * 5)
    camera.position.set(
      me.x - sx * d + cz * offset + shake * Math.random(),
      me.y +
        T.MathUtils.lerp(4.35 + fast * 0.78 + retreat * 2.35, 1.61, reveal) +
        shake * Math.random(),
      me.z + cz * d + sx * offset,
    )
    // Shorten the boom when the boundary or a ramp is between bike and camera.
    const eye = me.y + 2.35
    for (let i = 1; i <= 16; i++) {
      const f = i / 16,
        x = me.x + (camera.position.x - me.x) * f,
        z = me.z + (camera.position.z - me.z) * f
      const y = eye + (camera.position.y - eye) * f
      if (
        solid(x, z, 0.25, layout.size) ||
        surface(x, z, layout.launchers).height > y - 0.12
      ) {
        camera.position.lerp(new T.Vector3(me.x, eye, me.z), 1 - (i - 1) / 16)
        break
      }
    }
    const look = (1 - phase) * (1 - retreat) * (portrait ? 6.6 : 5.2)
    camera.lookAt(
      me.x + sx * look + cz * offset * 0.11,
      me.y + 1.53 - 0.11 * reveal + Math.sin(me.pitch) * look * 0.86,
      me.z - cz * look + sx * offset * 0.11,
    )
    camera.fov += (63 + fast * 12 - camera.fov) * (1 - Math.exp(-dt * 5))
    camera.fov = T.MathUtils.lerp(camera.fov, portrait ? 63 : 44, reveal)
    camera.updateProjectionMatrix()
    bg.position.x = camera.position.x
    bg.position.z = camera.position.z
    stations(s, camera)
    for (const p of s.riders) {
      if (s.qualifying && p.id !== id) continue
      if (!racers.has(p.id)) {
        const c = COLORS[p.color],
          model = bike(c, glow, sky, weave, p.id === id)
        const field = forceField()
        model.add(field)
        scene.add(model)
        const label = texture(512, 80, (ctx) => {
          ctx.font = 'bold 54px Rajdhani,sans-serif'
          ctx.textAlign = 'center'
          ctx.lineWidth = 7
          ctx.strokeStyle = '#010212'
          ctx.strokeText(p.name, 256, 61)
          ctx.fillStyle = c
          ctx.fillText(p.name, 256, 61)
        })
        const plate = new T.Sprite(
          new T.SpriteMaterial({ map: label, depthWrite: false }),
        )
        plate.layers.set(1)
        scene.add(plate)
        racers.set(p.id, {
          model,
          field,
          ribbon: trail(
            scene,
            c,
            s.riders.length > 10,
            quality === 'low',
            layout.life,
          ),
          plate,
        })
      }
      const { model, field, ribbon, plate } = racers.get(p.id)
      model.visible = p.lives > 0 && !p.wait && (!p.finish || p.id === id)
      field.visible = p.shield > 0 || (p.grace > 0 && s.t >= 0)
      model.position.set(p.x, p.y, p.z)
      model.rotation.order = 'YXZ'
      model.rotation.x = p.pitch
      model.rotation.y = -p.a
      const distance = model.position.distanceTo(camera.position)
      if (mobile && distance > 150 && p.id !== id) model.visible = false
      if (model.visible) model.update(p, dt, distance)
      ribbon({ ...p, local: p.id === id }, s.t)
      plate.visible =
        p.id !== id &&
        model.visible &&
        distance < 245 &&
        (s.riders.length < 11 || distance < 96)
      plate.position.set(p.x, p.y + 3.55, p.z)
      const scale = Math.max(
        6,
        plate.position.distanceTo(camera.position) * 0.19,
      )
      plate.scale.set(scale, scale / 6.4, 1)
    }
    bursts.update(dt)
    deck.render(renderer, s.t)
    renderer.render(scene, camera)
  }
  function dispose() {
    observer.disconnect()
    bursts.dispose()
    deck.dispose()
    const resources = new Set([weave])
    scene.traverse((o) => {
      if (o.isInstancedMesh) resources.add(o)
      if (o.geometry) resources.add(o.geometry)
      if (!o.material) return
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        resources.add(m)
        if (m.map) resources.add(m.map)
      }
    })
    for (const resource of resources) resource.dispose()
    renderer.dispose()
    renderer.domElement.remove()
  }
  return { draw, dispose, explode }
}

function createGlow() {
  const glow = texture(96, 96, (ctx) => {
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.24, '#ffffff8a')
    g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 96, 96)
  })
  return glow
}

// Inspect the same model and shader used by the player's chase camera.
export function garage(parent, color) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.1, 80)
  const glow = createGlow()
  const model = bike(color, glow, sky, weave, true)
  scene.add(model)
  parent.replaceChildren(renderer.domElement)
  camera.position.set(0, 2, 6.1)
  camera.lookAt(0, 1.31, 0)
  model.rotation.y = 2.23
  const draw = () => renderer.render(scene, camera)
  function resize() {
    const w = parent.clientWidth,
      h = parent.clientHeight
    if (!w || !h) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(2, Math.max(1.5, window.devicePixelRatio)))
    renderer.setSize(w, h)
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(parent)
  let x
  parent.onpointerdown = (e) => {
    parent.setPointerCapture(e.pointerId)
    x = e.clientX
  }
  parent.onpointermove = (e) => {
    if (x == null) return
    model.rotation.y += (e.clientX - x) * 0.014
    x = e.clientX
    draw()
  }
  parent.onlostpointercapture = () => {
    x = null
  }
  resize()
  return {
    paint(c) {
      model.paint(c)
      draw()
    },
    dispose() {
      observer.disconnect()
      scene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
      glow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
