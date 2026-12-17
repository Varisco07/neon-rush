import * as T from 'three'
import { solid, surface, launchers, RAMP } from './map.js'
import { energyStations, forceField } from './effects.js'
import { bike, loadWeave } from './bike.js'
import { SIZE, COLORS, LIFE } from './sim.js'
const sky = new T.TextureLoader().load('./art/sky.webp')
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
const TAU = Math.PI * 2
function arena(scene, sky, glow) {
  const bg = new T.Mesh(
    new T.CylinderGeometry(630, 630, 420, 120, 1, true),
    new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false }),
  )
  bg.position.y = 115
  bg.rotation.y = 0.34
  scene.add(bg)
  const floor = new T.Mesh(
    new T.PlaneGeometry(SIZE * 2, SIZE * 2),
    new T.ShaderMaterial({
      uniforms: { city: { value: sky } },
      vertexShader: `varying vec3 pos;
  void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
      fragmentShader: `varying vec3 pos;
  uniform sampler2D city;
  float grid(vec2 p, float thickness){
    vec2 d=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.0001));
    return 1.-min(min(d.x,d.y)/thickness,1.);
  }
  void main(){
   vec3 dir=normalize(pos-cameraPosition);
   vec2 p=pos.xz;
   float d=distance(cameraPosition,pos);
   float noise=fract(sin(dot(floor(p*8.),vec2(12.9898,78.233)))*43758.54);
   float u=atan(dir.x,dir.z)/6.2831853*4.+2.;
   vec3 reflection=texture2D(city,vec2(u+.006*noise,.18-.85*dir.y),3.).rgb;
   vec3 c=vec3(.004,.008,.024)+reflection*.16;
   c+=grid(p/8.,1.4)*vec3(.025,.19,.31)*min(1.,20./d);
   c+=grid(p/40.,1.9)*vec3(.12,.22,.33)*min(1.,30./d);
   c+=grid(p/2.,1.)*.014*min(1.,15./d);
   c+=.006*noise;
   float ring=abs(length(p)-42.);
   c+=vec3(.06,.32,.5)*(1.-smoothstep(.02,.21,ring));
   c+=vec3(.55,.008,.24)*exp(-.65*(${SIZE}.0-max(abs(p.x),abs(p.y))));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,
    }),
  )
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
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
  ad.repeat.x = 12
  for (let side = 0; side < 4; side++) {
    const group = new T.Group()
    group.rotation.y = (side * Math.PI) / 2
    scene.add(group)
    const wall = new T.Mesh(
      new T.PlaneGeometry(SIZE * 2, 3.8),
      new T.MeshBasicMaterial({ map: ad }),
    )
    wall.position.set(0, 1.9, -SIZE)
    group.add(wall)
    for (const y of [0.14, 3.85])
      box(group, SIZE * 2, 0.21, 0.24, 0, y, -SIZE, 0xff3193)
    for (let j = -4; j <= 4; j++) {
      const x = j * 36,
        h = 12 + (j % 3) ** 2 * 2
      box(group, 2, h, 3, x, h / 2, -SIZE - 1, 0x151d3d)
      box(group, 0.26, h, 0.3, x, h / 2, -SIZE + 0.58, 0x68fbff)
      const light = new T.Sprite(
        new T.SpriteMaterial({
          map: glow,
          blending: T.AdditiveBlending,
          color: 0x00caff,
          depthWrite: false,
        }),
      )
      light.position.set(x, h, -SIZE + 1)
      light.scale.set(10, 10, 1)
      group.add(light)
    }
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
// A ribbon has an illuminated edge, a translucent wall and a wide ground reflection.
function trail(scene, color, crowded) {
  const g = new T.BufferGeometry(),
    positions = new Float32Array(220 * 8 * 3),
    values = new Float32Array(220 * 8)
  const attr = new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage)
  const alpha = new T.BufferAttribute(values, 1).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position', attr)
  g.setAttribute('strength', alpha)
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      depthWrite: false,
      uniforms: { tint: { value: new T.Color(color) } },
      vertexShader: `attribute float strength;varying float v;void main(){v=strength;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float v;uniform vec3 tint;void main(){
    gl_FragColor=vec4(tint+vec3(max(0.,v-1.)),min(v,1.));
    #include <colorspace_fragment>
  }`,
    }),
  )
  mesh.frustumCulled = false
  scene.add(mesh)
  const indices = []
  for (let i = 1; i < 220; i++) {
    const k = i * 8
    for (const j of [0, 1, 3, 4, 5, 6])
      indices.push(k + j - 8, k + j, k + j + 1, k + j - 8, k + j + 1, k + j - 7)
  }
  g.setIndex(indices)
  return (p, time) => {
    let n = 0,
      previous
    const pts = p.trail
    for (let i = 0; i <= pts.length; i++) {
      const pt = i === pts.length ? p : pts[i]
      if (pt === p && (!p.lives || p.wait)) break
      const age = pt === p ? 0 : time - pt.t
      const wheelFade =
        p.local && pt.life === p.life
          ? T.MathUtils.smoothstep(
              Math.hypot(p.x - pt.x, p.z - pt.z),
              1.66,
              3.18,
            )
          : 1
      const f =
        Math.max(0, Math.min(1, (LIFE - age) * 0.8)) *
        (p.local ? 0.9 : crowded ? 0.76 : 1) *
        wheelFade
      const angle = previous
        ? Math.atan2(pt.x - previous.x, previous.z - pt.z)
        : p.a
      const dx = Math.cos(angle) * 1.8,
        dz = Math.sin(angle) * 1.8
      const Y = pt.y || 0
      const k = n++ * 8
      if (previous && previous.life !== pt.life) {
        for (let j = 0; j < 8; j++) {
          attr.setXYZ(k + j, pt.x, 0.04, pt.z)
          alpha.setX(k + j, 0)
          alpha.setX(k + j - 8, 0)
        }
        previous = pt
        continue
      }
      attr.setXYZ(k, pt.x - dx, Y + 0.036, pt.z - dz)
      attr.setXYZ(k + 1, pt.x, Y + 0.055, pt.z)
      attr.setXYZ(k + 2, pt.x + dx, Y + 0.036, pt.z + dz)
      const height = p.local ? 0.54 : 1.72
      attr.setXYZ(k + 3, pt.x, Y + 0.06, pt.z)
      attr.setXYZ(k + 4, pt.x, Y + height * 0.52, pt.z)
      attr.setXYZ(k + 5, pt.x, Y + height * 0.91, pt.z)
      attr.setXYZ(k + 6, pt.x, Y + height, pt.z)
      attr.setXYZ(k + 7, pt.x, Y + height * 1.22, pt.z)
      values.set([0, 0.72 * f, 0, 0.92 * f, 0.25 * f, 0.58 * f, 1.74 * f, 0], k)
      previous = pt
    }
    g.setDrawRange(0, Math.max(0, n - 1) * 36)
    attr.needsUpdate = alpha.needsUpdate = true
  }
}
export function createWorld(parent, quality) {
  const renderer = new T.WebGLRenderer({
    antialias: quality !== 'low',
    powerPreference: 'high-performance',
  })
  parent.replaceChildren(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(67, 1, 0.1, 1100)
  scene.background = new T.Color(0x04081b)
  scene.fog = new T.FogExp2(0x32366d, 0.0036)
  const glow = createGlow()
  const bg = arena(scene, sky, glow)
  const stations = energyStations(scene, glow)
  const racers = new Map(),
    bursts = []
  let yaw,
    follow,
    life,
    shake = 0
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        quality === 'low' ? 0.75 : quality === 'high' ? 2 : 1.25,
      ),
    )
    renderer.setSize(innerWidth, innerHeight)
  }
  resize()
  window.addEventListener('resize', resize)
  function explode(e, c, own) {
    const particles = new Float32Array(96 * 3),
      velocity = []
    for (let i = 0; i < particles.length; i += 3) {
      const a = Math.random() * TAU,
        r = 4 + Math.random() * 16
      velocity.push(Math.cos(a) * r, Math.random() * 16, Math.sin(a) * r)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(particles, 3))
    const sparks = new T.Points(
      g,
      new T.PointsMaterial({
        color: c,
        size: 0.68,
        map: glow,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
      }),
    )
    sparks.position.set(e.x, e.y + 1, e.z)
    sparks.frustumCulled = false
    const flash = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color: c,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    flash.position.copy(sparks.position)
    scene.add(sparks, flash)
    bursts.push({ sparks, flash, velocity, age: 0 })
    if (own) shake = 1
  }
  function draw(s, id, dt) {
    const me = s.riders.find((p) => p.id === id) || s.riders[0]
    if (follow !== id || life !== me.life) {
      yaw = me.a
      follow = id
      life = me.life
    }
    yaw += (me.a - yaw) * (1 - Math.exp(-dt * 9))
    const portrait = innerWidth < innerHeight
    const reveal = T.MathUtils.smootherstep(-s.t, 0.28, 3)
    const phase = T.MathUtils.smoothstep(-s.t, 0.38, 3)
    // The fly-around settles into the chase view before the controls unlock.
    const orbit = yaw + phase * 2.51
    const sx = Math.sin(orbit),
      cz = Math.cos(orbit)
    const d = T.MathUtils.lerp(
      portrait ? 9.8 : 6.96,
      portrait ? 7.4 : 5.48,
      reveal,
    )
    const offset = (portrait ? 0.79 : 1.98) * (1 - phase)
    shake *= Math.exp(-dt * 5)
    camera.position.set(
      me.x - sx * d + cz * offset + shake * Math.random(),
      me.y + T.MathUtils.lerp(3.88, 1.61, reveal) + shake * Math.random(),
      me.z + cz * d + sx * offset,
    )
    // Shorten the boom when the boundary or a ramp is between bike and camera.
    const eye = me.y + 2.35
    for (let i = 1; i <= 16; i++) {
      const f = i / 16,
        x = me.x + (camera.position.x - me.x) * f,
        z = me.z + (camera.position.z - me.z) * f
      const y = eye + (camera.position.y - eye) * f
      if (solid(x, z, 0.25) || surface(x, z).height > y - 0.12) {
        camera.position.lerp(new T.Vector3(me.x, eye, me.z), 1 - (i - 1) / 16)
        break
      }
    }
    const look = (1 - phase) * (portrait ? 6.6 : 5.2)
    camera.lookAt(
      me.x + sx * look + cz * offset * 0.11,
      me.y + 1.53 - 0.11 * reveal + Math.sin(me.pitch) * look * 0.86,
      me.z - cz * look + sx * offset * 0.11,
    )
    camera.fov += ((me.boost ? 75 : 63) - camera.fov) * (1 - Math.exp(-dt * 5))
    camera.fov = T.MathUtils.lerp(camera.fov, portrait ? 63 : 44, reveal)
    camera.updateProjectionMatrix()
    bg.position.x = camera.position.x
    bg.position.z = camera.position.z
    stations(s, camera)
    for (const p of s.riders) {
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
        scene.add(plate)
        racers.set(p.id, {
          model,
          field,
          ribbon: trail(scene, c, s.riders.length > 10),
          plate,
        })
      }
      const { model, field, ribbon, plate } = racers.get(p.id)
      model.visible = p.lives > 0 && !p.wait
      field.visible = p.shield > 0 || p.grace > 0
      model.position.set(p.x, p.y, p.z)
      model.rotation.order = 'YXZ'
      model.rotation.x = p.pitch
      model.rotation.y = -p.a
      const distance = model.position.distanceTo(camera.position)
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
    for (const b of [...bursts]) {
      const { sparks, flash, velocity } = b,
        t = (b.age += dt)
      const pos = sparks.geometry.attributes.position
      for (let i = 0; i < velocity.length; i++)
        pos.array[i] = velocity[i] * t - (i % 3 === 1 ? 10 * t * t : 0)
      pos.needsUpdate = true
      sparks.material.opacity = Math.max(0, 1 - t * 0.84)
      flash.scale.setScalar(10 + 25 * t)
      flash.material.opacity = 2 * Math.exp(-t * 6)
      if (t > 1.3) {
        scene.remove(sparks, flash)
        sparks.geometry.dispose()
        sparks.material.dispose()
        flash.material.dispose()
        bursts.splice(bursts.indexOf(b), 1)
      }
    }
    renderer.render(scene, camera)
  }
  function dispose() {
    window.removeEventListener('resize', resize)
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
