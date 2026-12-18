import * as T from 'three'
import { LIFE } from './sim.js'

// Three strips follow each sample: light spilling onto the ground, the
// standing plasma sheet and a narrow horizontal cap visible from above.
const VERTICES = 6
const layers = {
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
}
const vertexShader = `
 attribute vec3 band;
 attribute float intensity;
 varying float alpha;
 varying vec3 v;
 void main(){
   v=band;alpha=intensity;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`
const fragmentShader = `
 varying float alpha;
 uniform vec3 tint;
 uniform float duration, gain;
 varying vec3 v;
 // Alternating rows of hexagonal energy cells. A cell dissolves as a
 // unit while both rails keep indicating the actual collision surface.
 vec2 honeycomb(vec2 p){
   vec2 repeatSize=vec2(1.73205,1.);
   vec2 a=mod(p,repeatSize)-repeatSize*.5;
   vec2 b=mod(p+repeatSize*.5,repeatSize)-repeatSize*.5;
   vec2 q=dot(a,a)<dot(b,b)?a:b;
   float randomCell=fract(sin(dot(floor((p-q)*4.+.5),vec2(17.31,8.73)))*146.37);
   vec2 w=abs(q);
   float edge=max(w.y,dot(w,vec2(.866025,.5)));
   return vec2(smoothstep(.43,.5,edge),randomCell);
 }
 float stripe(float x,float width){
   float aa=min(.12,max(.001,fwidth(x)*.55));
   return 1.-smoothstep(width-aa,width+aa,abs(x));
 }
 void main(){
   float age=max(0.,v.z);
   float t=clamp(age/duration,0.,1.);
   // Retain a continuous spine right up to the physics expiry.
   float fade=1.-smoothstep(.22,1.,t);
   float fresh=exp(-age*3.);
   float surge=pow(max(0.,cos(age*9.5)),14.);
   float heat=(.63+.29*fade+.17*surge+.15*fresh)*gain*alpha;
   float x=v.x;
   float light,white;
   if(v.y<.5){
     // Horizontal light pool and twin moving filaments.
     float side=abs(x);
     float spread=1.-smoothstep(0.,1.,side);
     float fins=stripe(side-.21-.035*sin(age*23.),.014);
     light=spread*spread*.32+fins*(.21+.53*surge)+stripe(x,.058);
     white=stripe(x,.02)*.63;
   } else if(v.y<1.5){
     float y=x;
     float rail=stripe(y-.775,.027);
     float lower=stripe(y-.082,.023);
     float ribs=stripe(y-.628,.009)+stripe(y-.22,.009);
     float bands=cos(y*85.+age*4.);
     float cells=smoothstep(.57,.61,fract(age*4.8+y*.43));
     float waves=.65+.35*sin(age*19.-y*6.);
     vec2 facet=honeycomb(vec2(age*58.,y*4.8));
     float intact=smoothstep(facet.y*.73,facet.y*.73+.27,fade);
     float close=1.-smoothstep(.013,.072,fwidth(y));
     float fill=(.029+.014*bands+.05*cells*waves+.077*facet.x*close)*(.12+.88*intact)*(1.-smoothstep(.71,.82,y));
     float pulse=stripe(y-.43-.052*sin(age*34.),.014)*surge;
     fill+=pulse*.43;
     float halo=exp(-abs(y-.775)*11.)+.53*exp(-abs(y-.082)*12.);
     light=(fill+.38*halo+.35*ribs*(.4+cells))*(.13+.87*fade)
           +(rail+lower*.82)*(.42+.68*fade);
     white=(rail*.61+lower*.16)*(.34+.66*fade)+pulse*.29;
   } else {
     light=exp(-abs(x)*4.5)*.81+stripe(x,.12)*.51;
     white=stripe(x,.05)*.54;
   }
   float strength=v.y>.5&&v.y<1.5?1.:.24+.76*fade;
   vec3 color=tint*light+vec3(white);
   gl_FragColor=vec4(color,heat*strength);
   #include <colorspace_fragment>
 }`

function dynamic(geometry, name, size, count) {
  const attr = new T.BufferAttribute(
    new Float32Array(count * size),
    size,
  ).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute(name, attr)
  return attr
}

export function trail(scene, color, crowded, simple = false, life = LIFE) {
  // Reserve only the active history plus space for extra network samples.
  const capacity = life === LIFE ? 220 : Math.ceil(life * 22) + 6
  const g = new T.BufferGeometry()
  const positions = dynamic(g, 'position', 3, capacity * VERTICES)
  const bands = dynamic(g, 'band', 3, capacity * VERTICES)
  const intensity = dynamic(g, 'intensity', 1, capacity * VERTICES)
  const indices = new T.BufferAttribute(
    new Uint16Array((capacity - 1) * 18),
    1,
  ).setUsage(T.DynamicDrawUsage)
  g.setIndex(indices)
  const uniforms = {
    tint: { value: new T.Color(color) },
    duration: { value: life },
    gain: { value: crowded ? 0.81 : 1 },
  }
  const mat = new T.ShaderMaterial({
    ...layers,
    side: T.DoubleSide,
    uniforms,
    vertexShader,
    fragmentShader,
  })
  mat.forceSinglePass = true
  const mesh = new T.Mesh(g, mat)
  mesh.frustumCulled = false
  scene.add(mesh)

  // Stray ions drift up from the newest and dissolving sections. Sampling
  // existing trail points keeps their positions stable as the bike turns.
  const motes = new T.BufferGeometry()
  const centers = dynamic(motes, 'position', 3, capacity)
  const seeds = dynamic(motes, 'seed', 2, capacity)
  const dots = new T.Points(
    motes,
    new T.ShaderMaterial({
      ...layers,
      uniforms,
      vertexShader: `
    attribute vec2 seed;
    uniform float duration;
    varying float alpha;
    void main(){
      float life=seed.x/duration;
      float f=fract(seed.y+seed.x*1.35);
      vec3 p=position;
      p.xz+=vec2(sin(seed.y*74.),cos(seed.y*74.))*f*.58;
      p.y+=1.46+f*(.36+1.04*seed.y);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(72./max(1.,-mv.z),1.,6.);
      alpha=sin(3.14159*f)*(.19+.7*exp(-seed.x*1.9)+.6*smoothstep(.68,.9,life))*(1.-smoothstep(.9,1.,life));
    }`,
      fragmentShader: `
    uniform vec3 tint;
    varying float alpha;
    void main(){
      gl_FragColor=vec4(tint+.22,alpha*(1.-smoothstep(.2,.52,length(gl_PointCoord-.5))));
      #include <colorspace_fragment>
    }`,
    }),
  )
  dots.frustumCulled = false
  if (!simple && !crowded) scene.add(dots)
  else dots.visible = false

  return (p, time) => {
    const pts = p.trail
    const alive = p.lives > 0 && !p.wait
    const count = Math.min(capacity, pts.length + Number(alive))
    const offset = pts.length + Number(alive) - count
    let prev = null,
      idx = 0,
      n = 0
    for (let i = 0; i < count; i++) {
      const pt = pts[offset + i] || p
      const next = pts[offset + i + 1] || (alive ? p : pt)
      const link = prev && pt.life === prev.life
      const start = link ? prev : pt,
        end = next.life === pt.life ? next : pt
      const dx = end.x - start.x,
        dz = end.z - start.z
      const inv = 1 / (Math.hypot(dx, dz) || 1)
      const nx = -dz * inv,
        nz = dx * inv
      const k = i * VERTICES,
        y = pt.y || 0
      const age = pt === p ? 0 : Math.max(0, time - pt.t)
      const near =
        alive && pt.life === p.life
          ? Math.hypot(pt.x - p.x, pt.z - p.z)
          : Infinity
      // Keep the tip behind the rear tire, without hiding older loops of
      // the local player's own trail as they approach a crossing.
      const tip = age < 0.34 ? T.MathUtils.smoothstep(near, 1.35, 2.38) : 1
      const height =
        p.local && age < 0.42
          ? 0.46 + 1.7 * T.MathUtils.smoothstep(near, 4, 10)
          : 2.16
      const width = p.boost && age < 0.16 ? 2.45 : 1.9
      intensity.array.fill(tip, k, k + VERTICES)
      for (let side = 0; side < 2; side++) {
        const sign = side * 2 - 1
        positions.setXYZ(
          k + side,
          pt.x + sign * width * nx,
          y + 0.047,
          pt.z + sign * width * nz,
        )
        positions.setXYZ(k + 2 + side, pt.x, y + 0.05 + height * side, pt.z)
        positions.setXYZ(
          k + 4 + side,
          pt.x + sign * 0.36 * nx,
          y + 0.05 + height * 0.775,
          pt.z + sign * 0.36 * nz,
        )
        bands.setXYZ(k + side, sign, 0, age)
        bands.setXYZ(k + 2 + side, side, 1, age)
        bands.setXYZ(k + 4 + side, sign, 2, age)
      }
      if (link) {
        for (let j = k; j < k + 6; j += 2) {
          const a = j - VERTICES
          const out = indices.array
          out[idx++] = a
          out[idx++] = j
          out[idx++] = a + 1
          out[idx++] = a + 1
          out[idx++] = j
          out[idx++] = j + 1
        }
      }
      if (dots.visible && pt !== p && near > 6) {
        centers.setXYZ(n, pt.x, y, pt.z)
        seeds.setXY(n++, age, Math.abs(Math.sin(pt.t * 127.1) * 178.99) % 1)
      }
      prev = pt
    }
    g.setDrawRange(0, idx)
    positions.needsUpdate =
      bands.needsUpdate =
      indices.needsUpdate =
      intensity.needsUpdate =
        true
    if (dots.visible) {
      motes.setDrawRange(0, n)
      centers.needsUpdate = seeds.needsUpdate = true
    }
  }
}
