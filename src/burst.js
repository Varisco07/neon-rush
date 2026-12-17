import * as T from 'three'

// Shared geometry and programs. Each concurrent impact needs only a
// transform and its own clock/tint. No per-frame particle uploads.
const END = 1.65
const additive = {
  transparent: true,
  blending: T.AdditiveBlending,
  depthWrite: false,
}
const shared = `
 uniform float age;
 uniform vec3 tint;
`
const plane = `
 varying vec2 v;
 void main(){
   v=uv*2.-1.;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`
const wave = `
 varying vec2 v;
 void main(){
   float d=length(v);
   float angle=atan(v.y,v.x);
   float f=1.-exp(-age*3.1);
   float ripple=sin(angle*19.+age*13.)*.0025+sin(angle*41.-age*7.)*.0015;
   float ring=abs(d-f*.89+ripple);
   float shock=exp(-ring*74.)+.82*exp(-ring*290.);
   float arc=abs(d-f*.79+ripple*4.);
   shock+=exp(-arc*165.)*(.44+.36*sin(angle*8.+age*15.));
   float inner=abs(d-f*.68);
   float ribs=step(.27,fract(angle*13.37+age*1.4));
   float tail=(.21+.53*ribs)*exp(-inner*115.);
   float light=1.64*exp(-d*5.)*exp(-age*4.);
   float fade=1.-smoothstep(.06,.89,age);
   vec3 col=tint*(shock+tail+light)+.54*exp(-ring*250.);
   gl_FragColor=vec4(col,fade);
   #include <colorspace_fragment>
 }`
const fireVertex = `
 varying vec2 v;
 void main(){
   v=uv*2.-1.;
   float diameter=2.1+5.6*(1.-exp(-age*13.))+age*2.3;
   vec4 center=modelViewMatrix*vec4(0.,1.03+.151*diameter+age*1.33,0.,1.);
   center.xy+=position.xy*diameter;
   gl_Position=projectionMatrix*center;
 }`
const fire = `
 varying vec2 v;
 uniform sampler2D plasma;
 void main(){
   float d=length(v);
   float life=1.-smoothstep(.17,.95,age);
   float flare=exp(-age*8.);
   vec2 p=v*.5;
   vec2 detail=texture2D(plasma,p*.62+vec2(.5,.46+age*.06)).rg;
   vec2 drift=(detail-.3)*vec2(.041,.094)*age;
   float cloud=texture2D(plasma,p+drift+.5).r;
   float flame=texture2D(plasma,vec2(-p.x,p.y)*(.63+.45*age)+.5-drift).r;
   float heat=cloud*.95+flame*.27+flare*exp(-d*6.)*1.7;
   float hot=smoothstep(.57,1.04,heat);
   vec3 color=mix(tint*(.14+heat*.97),vec3(1.,.98,.93),hot);
   float rim=smoothstep(.045,.42,heat);
   float edge=(1.-smoothstep(.6,.95,d))*smoothstep(-.57,-.25,v.y);
   gl_FragColor=vec4(color,edge*life*rim);
   #include <colorspace_fragment>
 }`

// Drag on the initial radial impulse, then ballistic fall with one short
// rebound. Sparks and tumbling metal use the same local coordinate frame.
const trajectories = `
 attribute vec4 impulse;
 uniform vec2 momentum;
 varying float alpha;
 varying float heat;
 vec3 path(float t){
   vec3 vel=impulse.xyz;
   vec2 p=(vel.xz+momentum)*(1.-exp(-t*2.1))/2.1;
   float h=1.25+t*(vel.y-13.*t);
   if(h<0.){
     float arrival=(vel.y+sqrt(vel.y*vel.y+65.))/26.;
     float dt=t-arrival;
     h=max(.04,dt*(.31*(26.*arrival-vel.y)-13.*dt));
   }
   return vec3(p.x,h,p.y);
 }`
const sparkVertex =
  trajectories +
  `
 varying vec2 v;
 void main(){
   float seed=impulse.w;
   float t=max(0.,age-seed*.093);
   float lifetime=.38+seed*.99;
   float progress=t/lifetime;
   alpha=(1.-smoothstep(.31,1.,progress))*step(seed*.093,age);
   vec3 tip=path(t);
   vec3 tail=path(max(0.,t-(.019+.123*pow(1.-seed,2.))));
   vec4 a=modelViewMatrix*vec4(tail,1.);
   vec4 b=modelViewMatrix*vec4(tip,1.);
   vec2 delta=b.xy-a.xy;
   vec2 across=vec2(-delta.y,delta.x)/max(.001,length(delta));
   vec4 eye=mix(a,b,uv.x);
   float w=(.012+.036*seed)*(.19+.81*uv.x);
   eye.xy+=across*(uv.y*2.-1.)*w;
   heat=uv.x*uv.x;
   v=uv;
   gl_Position=projectionMatrix*eye;
 }`
const sparkFragment = `
 varying float heat,alpha;
 varying vec2 v;
 void main(){
  float core=1.-abs(v.y*2.-1.);
  gl_FragColor=vec4(tint+vec3(core*heat),alpha*v.x*min(1.,1.62*core)*(1.-smoothstep(.94,1.,v.x)));
  #include <colorspace_fragment>
 }`
const shardVertex =
  trajectories +
  `
 varying vec3 normalView;
 void main(){
   float seed=impulse.w;
   float t=max(0.,age-.025);
   float phase=seed*48.+t*(7.+seed*13.);
   mat2 rot=mat2(cos(phase),sin(phase),-sin(phase),cos(phase));
   vec3 p=position*vec3(.16,.51,.092)*(.35+seed);
   vec3 n=normal;
   p.xy=rot*p.xy;
   p.yz=rot*p.yz;
   n.xy=rot*n.xy;
   n.yz=rot*n.yz;
   normalView=normalMatrix*n;
   alpha=1.-smoothstep(.65+seed*.39,1.23+seed*.41,t);
   heat=exp(-age*2.8);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(path(t)+p*alpha,1.);
 }`
const shardFragment = `
 varying float heat,alpha;
 varying vec3 normalView;
 void main(){
  vec3 n=normalize(normalView);
  float glint=pow(abs(dot(n,normalize(vec3(.3,.72,.54)))),10.);
  float edge=pow(1.-abs(n.z),2.);
  vec3 c=vec3(.029,.044,.08)+tint*(heat*.86+.68*edge)+glint*vec3(.69,.92,1.);
  gl_FragColor=vec4(c,alpha);
  #include <colorspace_fragment>
 }`

function debris(geometry, count, shards) {
  const g = new T.InstancedBufferGeometry().copy(geometry)
  const impulses = new T.InstancedBufferAttribute(
    new Float32Array(count * 4),
    4,
  )
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996323
    const speed = (shards ? 10 : 15) + Math.random() * (shards ? 17 : 29)
    const lift = Math.random() ** 1.65 * (shards ? 16 : 23) - 2
    impulses.setXYZW(
      i,
      speed * Math.cos(a),
      lift,
      speed * Math.sin(a),
      Math.random(),
    )
  }
  g.setAttribute('impulse', impulses)
  g.instanceCount = count
  return g
}

export function explosions(scene, glow, quality) {
  const plasma = new T.TextureLoader().load(
    new URL('../art/plasma.webp', import.meta.url).href,
  )
  const quad = new T.PlaneGeometry()
  const sparks = debris(quad, quality === 'low' ? 65 : 154, false)
  const shards = debris(
    new T.OctahedronGeometry(1),
    quality === 'low' ? 16 : 38,
    true,
  )
  const pool = []
  function create() {
    const group = new T.Group()
    scene.add(group)
    const uniforms = {
      age: { value: 0 },
      tint: { value: new T.Color() },
      momentum: { value: new T.Vector2() },
      plasma: { value: plasma },
    }
    function mesh(g, vs, fs, options = {}) {
      const m = new T.Mesh(
        g,
        new T.ShaderMaterial({
          ...additive,
          uniforms,
          vertexShader: shared + vs,
          fragmentShader: shared + fs,
          ...options,
        }),
      )
      m.frustumCulled = false
      m.material.forceSinglePass = true
      group.add(m)
      return m
    }
    const ring = mesh(quad, plane, wave, { side: T.DoubleSide })
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.12
    ring.scale.setScalar(27)
    const core = mesh(quad, fireVertex, fire, { blending: T.NormalBlending })
    core.renderOrder = 3
    const streaks = mesh(sparks, sparkVertex, sparkFragment, {
      side: T.DoubleSide,
    })
    streaks.renderOrder = 4
    mesh(shards, shardVertex, shardFragment, {
      blending: T.NormalBlending,
      side: T.DoubleSide,
    })
    const flash = new T.Sprite(
      new T.SpriteMaterial({ ...additive, map: glow, fog: false }),
    )
    flash.position.y = 2.1
    const flare = flash.clone()
    flare.material = flash.material.clone()
    group.add(flash, flare)
    group.visible = false
    const slot = { group, uniforms, flash, flare, core, ring, streaks }
    pool.push(slot)
    return slot
  }
  return {
    trigger(e, color, p) {
      const slot = pool.find((b) => !b.group.visible) || create()
      const { group, uniforms, flash, flare } = slot
      group.position.set(e.x, e.y, e.z)
      group.visible = true
      group.rotation.y = Math.random() * Math.PI * 2
      uniforms.age.value = 0
      uniforms.tint.value.set(color)
      const dir = p.a + group.rotation.y
      uniforms.momentum.value
        .set(Math.sin(dir), -Math.cos(dir))
        .multiplyScalar(Math.min(p.speed * 0.15, 9))
      flash.material.color.set(color)
      flare.material.color.set(color).lerp(new T.Color(0xffffff), 0.46)
    },
    update(dt) {
      for (const {
        group,
        uniforms,
        flash,
        flare,
        core,
        ring,
        streaks,
      } of pool) {
        if (!group.visible) continue
        const t = (uniforms.age.value += dt)
        if (t >= END) {
          group.visible = false
          continue
        }
        ring.visible = t < 0.89
        core.visible = t < 1.05
        streaks.visible = t < 1.42
        flash.scale.set(10 + 14 * (1 - Math.exp(-7 * t)), 6.2, 1)
        flash.material.opacity = 0.95 * Math.exp(-t * 8)
        flash.visible = t < 1
        flare.scale.set(23 + 17 * t, 0.18 + 1.37 * Math.exp(-t * 14), 1)
        flare.material.opacity = 1.9 * Math.exp(-t * 8)
        flare.visible = t < 0.7
      }
    },
    dispose() {
      for (const { group } of pool) {
        scene.remove(group)
        for (const object of group.children) object.material.dispose()
      }
      pool.length = 0
      plasma.dispose()
      quad.dispose()
      sparks.dispose()
      shards.dispose()
    },
  }
}
