import * as T from 'three'
import { SIZE } from './map.js'
const TAU = Math.PI * 2

// All solid scenery stays behind the pink boundary. Repeated pieces are
// batched by material so the number of draws stays small on mobile.
export function stadium(scene, glow, texture) {
  const colors = [0x37edff, 0xff51ab, 0xb889ff, 0x33ffcb]
  const dark = 0x080f28,
    steel = 0x28365c,
    white = 0xe6fbff
  const tower = new T.Object3D()
  const blocks = []
  const cube = new T.BoxGeometry()
  const beams = []
  const marquee = new T.Group()
  scene.add(marquee)
  const terraces = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
    varying vec2 v;uniform float time;
    float hash(vec2 p){return fract(sin(dot(p,vec2(23.13,77.17)))*4129.1);}
    void main(){
      vec2 uv=v*vec2(485.,29.);
      vec2 seat=floor(uv);
      float id=hash(seat);
      vec3 tint=mix(vec3(.095,.49,1.),vec3(.96,.15,.46),hash(seat+17.));
      float flash=pow(max(0.,cos(time*3.+id*54.)),8.);
      float spark=step(.49,id)*(.48+flash)*(1.-smoothstep(.06,.42,length(fract(uv)-.5)));
      float strip=step(.85,fract(v.y*3.));
      vec3 c=vec3(.009,.013,.047)+tint*spark*(1.-strip)*step(1.,mod(seat.x,31.));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  })
  const cone = new T.CylinderGeometry(11, 0.68, 84, 12, 1, true)
  cone.translate(0, 42, 0)
  const shaft = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `varying float h; varying float edge;void main(){
    vec4 eye=modelViewMatrix*vec4(position,1.);
    edge=abs(dot(normalize(normalMatrix*normal),normalize(eye.xyz)));
    h=uv.y;gl_Position=projectionMatrix*eye;
   }`,
    fragmentShader: `varying float h; varying float edge;
    void main(){gl_FragColor=vec4(.45,.7,1.,.32*edge*(1.-h)*(1.-h));}`,
  })
  for (let i = 0; i < 4; i++) {
    const yaw = (i * TAU) / 4
    const c = colors[i],
      side = new T.Group()
    side.rotation.y = yaw
    scene.add(side)
    const part = (x, y, z, w, h, d, color, roll = 0) => {
      tower.position.set(x, y, z)
      tower.rotation.z = roll
      tower.scale.set(w, h, d)
      tower.updateMatrix()
      blocks.push([
        new T.Matrix4().makeRotationY(yaw).multiply(tower.matrix),
        color,
      ])
    }
    const flare = (x, y, z, w, h, color) => {
      const f = new T.Sprite(
        new T.SpriteMaterial({
          map: glow,
          color,
          depthWrite: false,
          blending: T.AdditiveBlending,
          opacity: 0.93,
          fog: false,
        }),
      )
      f.scale.set(w, h, 1)
      f.position.set(x, y, z)
      side.add(f)
    }
    const crowd = new T.Mesh(new T.PlaneGeometry(330, 19), terraces)
    crowd.rotation.x = -0.86
    crowd.position.set(0, 9, -174)
    side.add(crowd)
    for (let j = 0; j < 4; j++) {
      const y = 4 + j * 4.05,
        z = -167 - j * 4.7
      part(0, y, z, 338, 0.97, 2, dark)
      part(0, y + 0.34, z + 1.05, 338, 0.16, 0.17, j === 3 ? white : c)
    }
    // Stepped canopy and repeating angled spars.
    for (let j = -4; j <= 4; j++) {
      const x = j * 36,
        h = 18 + Math.abs(j) * 1.6
      part(x, h, -181, 35, 1.75, 9, steel)
      part(x, h - 0.63, -176.38, 34, 0.34, 0.28, c)
      part(x, h + 0.68, -176.38, 34, 0.16, 0.28, white)
      for (const dir of [-1, 1]) {
        part(x + dir * 16.5, h * 0.5, -177, 1.2, h, 2, dark, -dir * 0.16)
        part(x + dir * 16.5, h * 0.5, -175.92, 0.17, h, 0.3, c, -dir * 0.16)
        for (let k = 0; k < 4; k++)
          part(x + dir * (9 + k * 1.76), h - 1.42, -177, 1.24, 0.63, 1.3, white)
        flare(x + dir * 11, h - 1.35, -175, 19, 6, 0x94dfff)
      }
      if (j % 2 === 0) {
        const light = new T.Mesh(cone, shaft)
        light.position.set(x, h + 1, -181)
        side.add(light)
        beams.push(light)
        flare(x, h + 1, -181, 12, 12, 0xc0eaff)
      }
    }
    for (const dir of [-1, 1]) {
      const x = dir * 121
      // Open angular pylons with inset stadium screens.
      for (const f of [-1, 1]) {
        part(x + f * 16, 24, -166, 3.8, 53, 6, dark, f * 0.22)
        part(x + f * 16, 24, -162.65, 0.53, 52, 0.56, c, f * 0.22)
        part(x + f * 17, 24, -162.68, 0.16, 49, 0.55, white, f * 0.22)
        part(x + f * 12, 39, -166, 6.1, 2.4, 6, steel)
      }
      part(x, 31, -168, 31, 16, 5, dark)
      for (const y of [23, 39]) part(x, y, -165.3, 31, 0.38, 0.35, c)
      const screen = texture(768, 384, (ctx, w, h) => {
        const css = '#' + c.toString(16).padStart(6, '0')
        ctx.fillStyle = '#05091b'
        ctx.fillRect(0, 0, w, h)
        ctx.shadowColor = css
        ctx.shadowBlur = 32
        ctx.font = '900 italic 202px Orbitron,sans-serif'
        ctx.fillStyle = '#f1ffff'
        ctx.textAlign = 'center'
        ctx.fillText('0' + (i + 1), w * 0.5, 241)
        ctx.fillStyle = css
        ctx.font = '700 54px Rajdhani,sans-serif'
        ctx.fillText('S  E  C  T  O  R', w * 0.5, 328)
        ctx.shadowBlur = 0
        ctx.fillStyle = '#03071c66'
        for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2)
      })
      const panel = new T.Mesh(
        new T.PlaneGeometry(30, 15),
        new T.MeshBasicMaterial({ map: screen, fog: false }),
      )
      panel.position.set(x, 31, -165.42)
      side.add(panel)
    }
    for (const x of [-73, 73]) {
      part(x, 11, -SIZE - 3, 3, 23, 3, dark)
      part(x, 11, -SIZE - 1.4, 0.42, 22, 0.55, c)
      part(x, 23, -SIZE - 3, 3, 0.6, 3, white)
      flare(x, 23, -SIZE - 2, 11, 11, c)
    }
  }
  const shell = new T.InstancedMesh(
    cube,
    new T.MeshBasicMaterial(),
    blocks.length,
  )
  blocks.forEach(([m, c], i) => {
    shell.setMatrixAt(i, m)
    shell.setColorAt(i, new T.Color(c))
  })
  scene.add(shell)
  // A split halo of light rotates high over the track, never on a riding line.
  for (let i = 0; i < 8; i++) {
    const arc = new T.Mesh(
      new T.TorusGeometry(136, 0.43, 6, 32, TAU / 8 - 0.054),
      new T.MeshBasicMaterial({ color: colors[i % 4], fog: false }),
    )
    arc.rotation.order = 'YXZ'
    arc.rotation.set(Math.PI / 2, (i * TAU) / 8, 0)
    marquee.add(arc)
    const casing = new T.Mesh(
      new T.TorusGeometry(136, 1.34, 6, 32, TAU / 8 - 0.05),
      new T.MeshBasicMaterial({ color: steel }),
    )
    casing.rotation.copy(arc.rotation)
    casing.position.y = 1.44
    marquee.add(casing)
    const rail = new T.Mesh(
      new T.TorusGeometry(133, 0.15, 5, 32, TAU / 8 - 0.073),
      new T.MeshBasicMaterial({ color: white }),
    )
    rail.rotation.copy(arc.rotation)
    marquee.add(rail)
  }
  marquee.position.y = 63
  return (t) => {
    terraces.uniforms.time.value = t
    beams.forEach((beam, i) => {
      beam.rotation.z = 0.51 * Math.sin(t * 0.42 + i * 2.35)
    })
    marquee.rotation.y = t * 0.048
  }
}
