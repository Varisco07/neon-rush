import * as T from 'three'

// The reference plane is y = 0. Reflect the camera and its aim, then flip
// screen Y when sampling. The floor and floating name tags use layer 1.
export function raceDeck(scene, camera, quality, sky, layout) {
  const metal = new T.TextureLoader().load(
    new URL('../art/deck.webp', import.meta.url).href,
  )
  metal.wrapS = metal.wrapT = T.RepeatWrapping
  metal.anisotropy = 4
  const mirror = new T.PerspectiveCamera()
  const target =
    quality === 'low'
      ? null
      : new T.WebGLRenderTarget(1, 1, {
          generateMipmaps: true,
          minFilter: T.LinearMipmapLinearFilter,
        })
  const uniforms = {
    city: { value: sky },
    deck: { value: metal },
    clockTime: { value: 0 },
    reflected: { value: target?.texture ?? null },
    edge: { value: layout.size },
    dialRadius: { value: layout.dialRadius },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    defines: target ? { MIRROR: 1 } : {},
    vertexShader: `
    varying vec3 pos;
    varying vec4 clipPos;
    void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz;
      clipPos=projectionMatrix*viewMatrix*vec4(pos,1.);
      gl_Position=clipPos;
    }`,
    fragmentShader: `
  varying vec3 pos;
  varying vec4 clipPos;
  uniform sampler2D city,deck,reflected;
  uniform float clockTime,edge,dialRadius;
  float line(float delta,float width){
    float aa=max(.008,fwidth(delta)*.65);
    return 1.-smoothstep(width-aa,width+aa,abs(delta));
  }
  float stripe(float x,float repeatDistance){
    return abs(mod(x+repeatDistance*.5,repeatDistance)-repeatDistance*.5);
  }
  void main(){
   vec2 p=pos.xz;
   vec3 view=pos-cameraPosition;
   float d=length(view);
   float graze=1.-abs(view.y/d);
   float closeFade=1.-smoothstep(20.,95.,d);
   float rough=texture2D(deck,p/8.).r;
   float grain=texture2D(deck,p*.52).g;
   float scuff=clamp(.24+rough*2.15+(grain-.26)*.55,.14,1.15);
   vec2 noise=vec2(rough-.268,grain-.268);
   #ifdef MIRROR
     vec2 st=clipPos.xy/clipPos.w*vec2(.5,-.5)+.5;
     st+=noise*vec2(.035,.095);
     float blur=1.15+.93*closeFade;
     vec3 env=texture2D(reflected,st,blur).rgb;
     env+=.35*(texture2D(reflected,st+vec2(0.,.019),blur+.65).rgb+
       texture2D(reflected,st-vec2(0.,.019),blur+.65).rgb);
     env*=.59;
   #else
     float u=(atan(view.x,view.z)-.95)*.63662+2.;
     vec3 env=texture2D(city,vec2(u,.2-.95*view.y/d)+noise*.06,2.4).rgb;
   #endif
   vec3 base=vec3(.007,.013,.032)*scuff*scuff;
   vec3 c=base+env*(.117+.28*pow(graze,4.))*scuff;
   vec3 ice=vec3(.038,.58,1.);
   vec3 violet=vec3(.58,.095,1.);
   // Inset panel seams, corner studs and a travelling pulse of light.
   vec2 q=abs(mod(p+4.,8.)-4.);
   float seam=min(q.x,q.y);
   float stud=max(q.x,q.y);
   float pulse=pow(.5+.5*cos(.081*length(p)-clockTime*1.35),8.);
   c*=1.-line(seam,.034)*.77*closeFade;
   c+=ice*line(seam,.013)*(.12+pulse*.11)*closeFade;
   c+=vec3(.39,.8,1.)*line(stud,.105)*closeFade;
   c+=ice*exp(-seam*6.)*.017*closeFade;
   float avenue=min(stripe(p.x,40.),stripe(p.y,40.));
   c+=ice*line(avenue,.026)*.12*closeFade;
   // Flat, concentric dial. Break the arcs into sectors so they never
   // resemble a continuous upright trail at the rider's eye level.
   float radius=length(p);
   float angle=atan(p.y,p.x);
   float sector=step(.16,fract(angle*1.27324+.08));
   float r=radius-dialRadius;
   vec3 accent=mix(ice,violet,.5+.5*sin(angle*4.));
   float ticks=step(.71,fract(angle*22.91831));
   float arcs=line(r,.12)+.48*line(r+2.25,.04)+.33*line(r-.55,.04);
   arcs+=.32*ticks*line(r+1.23,.54);
   float sweep=pow(max(0.,cos(angle*2.-clockTime*.8)),14.);
   c+=accent*sector*(.29+.48*sweep)*(arcs+.08*exp(-abs(r)*1.5))*(.2+.8*closeFade);
   c+=ice*(line(radius-11.,.09)*sector+line(radius-12.,.24)*ticks)*.32*closeFade;
   // Animated warning strip, always on the ground inside the pink wall.
   float border=edge-max(abs(p.x),abs(p.y));
   float warn=step(.48,fract((p.x+p.y)*.45));
   c+=vec3(1.,.017,.205)*(.39*exp(-.38*border)+.67*line(border-2.,.09)+.29*warn*line(border-3.1,.55));
   c+=vec3(1.,.09,.24)*line(border-8.,.045)*(.18+.21*sin(clockTime*3.));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,
  })
  const floor = new T.Mesh(
    new T.PlaneGeometry(layout.size * 2, layout.size * 2),
    mat,
  )
  floor.rotation.x = -Math.PI / 2
  floor.layers.set(1)
  camera.layers.enable(1)
  scene.add(floor)
  const aim = new T.Vector3()
  return {
    metal,
    resize(w, h) {
      if (!target) return
      const scale = Math.min(
        quality === 'high' ? 0.63 : 0.42,
        (quality === 'high' ? 1152 : 768) / Math.max(w, h),
      )
      target.setSize(Math.ceil(w * scale), Math.ceil(h * scale))
    },
    render(renderer, t) {
      uniforms.clockTime.value = t
      if (!target) return
      camera.getWorldDirection(aim)
      aim.y *= -1
      mirror.position.copy(camera.position)
      mirror.position.y *= -1
      mirror.lookAt(aim.add(mirror.position))
      mirror.projectionMatrix.copy(camera.projectionMatrix)
      renderer.setRenderTarget(target)
      renderer.render(scene, mirror)
      renderer.setRenderTarget(null)
    },
    dispose() {
      metal.dispose()
      target?.dispose()
    },
  }
}
