import * as T from 'three'
import { bike } from './bike.js'
import { SIZE, COLORS, LIFE } from './sim.js'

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
function city(scene, sky, glow) {
  sky.colorSpace = T.SRGBColorSpace
  sky.wrapS = T.MirroredRepeatWrapping
  sky.repeat.x = 4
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
   c+=vec3(.55,.008,.24)*exp(-.65*(158.-max(abs(p.x),abs(p.y))));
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
  scene.add(new T.HemisphereLight(0xbdeeff, 0x692dcb, 2))
  for (const [x, y, z, c] of [
    [20, 16, -14, 0xb7eaff],
    [-9, 6, 6, 0xb190ff],
    [0, 2, -10, 0x31caff],
  ]) {
    const l = new T.DirectionalLight(c, 2.4)
    l.position.set(x, y, z)
    scene.add(l)
  }
}
// A ribbon has an illuminated edge, a translucent wall and a wide ground reflection.
function trail(scene, color) {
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
      const f =
        Math.max(0, Math.min(1, (LIFE - age) * 0.8)) * (p.local ? 0.7 : 1)
      const angle = previous
        ? Math.atan2(pt.x - previous.x, previous.z - pt.z)
        : p.a
      const dx = Math.cos(angle) * 1.8,
        dz = Math.sin(angle) * 1.8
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
      attr.setXYZ(k, pt.x - dx, 0.036, pt.z - dz)
      attr.setXYZ(k + 1, pt.x, 0.055, pt.z)
      attr.setXYZ(k + 2, pt.x + dx, 0.036, pt.z + dz)
      const height = p.local ? 0.88 : 1.72
      attr.setXYZ(k + 3, pt.x, 0.06, pt.z)
      attr.setXYZ(k + 4, pt.x, height * 0.52, pt.z)
      attr.setXYZ(k + 5, pt.x, height * 0.91, pt.z)
      attr.setXYZ(k + 6, pt.x, height, pt.z)
      attr.setXYZ(k + 7, pt.x, height * 1.22, pt.z)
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
  const glow = texture(96, 96, (ctx) => {
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.24, '#ffffff8a')
    g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 96, 96)
  })
  const sky = new T.TextureLoader().load('./art/sky.webp')
  city(scene, sky, glow)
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
        size: 0.52,
        transparent: true,
        blending: T.AdditiveBlending,
      }),
    )
    sparks.position.set(e.x, 1, e.z)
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
    const sx = Math.sin(yaw),
      cz = Math.cos(yaw)
    const d = innerWidth < innerHeight ? 11.8 : 8.6
    shake *= Math.exp(-dt * 5)
    camera.position.set(
      me.x - sx * d + shake * Math.random(),
      4.95 + shake * Math.random(),
      me.z + cz * d,
    )
    camera.lookAt(me.x + sx * 7, 1.32, me.z - cz * 7)
    camera.fov += ((me.boost ? 80 : 65) - camera.fov) * (1 - Math.exp(-dt * 5))
    camera.updateProjectionMatrix()
    for (const p of s.riders) {
      if (!racers.has(p.id)) {
        const c = COLORS[p.color],
          model = bike(c, glow)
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
        racers.set(p.id, { model, ribbon: trail(scene, c), plate })
      }
      const { model, ribbon, plate } = racers.get(p.id)
      model.visible =
        p.lives > 0 && !p.wait && (!p.shield || Math.floor(s.t * 9) % 3 !== 0)
      model.position.set(p.x, 0, p.z)
      model.rotation.order = 'YXZ'
      model.rotation.y = -p.a
      model.rotation.z +=
        (-p.turn * 0.48 - model.rotation.z) * (1 - Math.exp(-dt * 8))
      ribbon({ ...p, local: p.id === id }, s.t)
      plate.visible = p.id !== id && model.visible
      plate.position.set(p.x, 3.55, p.z)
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
    scene.traverse((o) => {
      o.geometry?.dispose()
      o.material?.map?.dispose()
      o.material?.dispose()
    })
    renderer.dispose()
    renderer.domElement.remove()
  }
  return { draw, dispose, explode }
}
