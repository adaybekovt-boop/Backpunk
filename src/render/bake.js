import * as THREE from 'three'

// Light baked once on the GPU when a world loads.
// irradiance: floor-level irradiance from every lamp, with soft wall and column shadows.
// direction: weighted mean offset and height of the lamps that light each texel, so the
//   runtime can rebuild one virtual lamp per texel and keep normal maps and highlights.
// bounce: a wall-aware blur of reflected light, tinted by the floor below.
export const TINTS={
  fluorescent:[1.0,.86,.58,26],
  warm:[1.0,.70,.40,14],
  cool:[.72,.86,1.0,13],
  red:[1.0,.46,.34,13],
}
const tint=t=>TINTS[t]||TINTS.fluorescent

function occupancy(world,frame,k,width,height){
  const data=new Uint8Array(width*height)
  const fill=(cx,cz,w,d,v=255)=>{
    const i0=Math.max(0,Math.floor((cx-w/2-frame.x)*k)),i1=Math.min(width-1,Math.ceil((cx+w/2-frame.x)*k)-1)
    const j0=Math.max(0,Math.floor((cz-d/2-frame.y)*k)),j1=Math.min(height-1,Math.ceil((cz+d/2-frame.y)*k)-1)
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)data[j*width+i]=Math.max(data[j*width+i],v)
  }
  for(const w of world.walls)fill(w.x,w.z,w.axis==='x'?w.length+.3:.3,w.axis==='z'?w.length+.3:.3)
  // Lintels over doorways stop part of the light that reaches the next room.
  for(const p of world.passages)if(p.clearance)fill(p.x,p.z,p.axis==='x'?p.width:.3,p.axis==='z'?p.width:.3,p.kind==='crawl'?150:70)
  for(const o of world.obstacles){
    if(o.kind==='basin')continue
    if(o.kind==='cross'){fill(o.x,o.z,o.w,.49);fill(o.x,o.z,.49,o.d)}
    else if(o.kind==='chamfer')fill(o.x,o.z,o.w*.7,o.d*.7)
    else fill(o.x,o.z,o.w,o.d)
  }
  const tex=new THREE.DataTexture(data,width,height,THREE.RedFormat,THREE.UnsignedByteType)
  tex.magFilter=tex.minFilter=THREE.LinearFilter
  tex.needsUpdate=true
  return tex
}

function albedoPlan(world,frame,k,width,height,floorColor){
  const data=new Uint8Array(width*height*4)
  for(const r of world.rooms){
    const c=new THREE.Color(floorColor(r))
    const i0=Math.floor((r.x-frame.x)*k),j0=Math.floor((r.z-frame.y)*k)
    for(let j=j0;j<j0+r.d*k;j++)for(let i=i0;i<i0+r.w*k;i++){
      const p=(j*width+i)*4
      data[p]=c.r*255;data[p+1]=c.g*255;data[p+2]=c.b*255;data[p+3]=255
    }
  }
  const tex=new THREE.DataTexture(data,width,height)
  tex.magFilter=tex.minFilter=THREE.LinearFilter
  tex.needsUpdate=true
  return tex
}

const quad=`
  attribute vec4 lamp;      // x, y(height), z, reach
  attribute vec4 glow;      // rgb, axis (0 = along x, 1 = along z)
  uniform vec4 frame;
  varying vec2 p;
  varying vec4 vLamp;
  varying vec4 vGlow;
  void main(){
    vLamp=lamp; vGlow=glow;
    p=lamp.xz+position.xy*2.*lamp.w;
    vec2 uv=(p-frame.xy)/frame.zw;
    gl_Position=vec4(uv*2.-1.,0.,1.);
  }`

const direct=`
  uniform sampler2D occ;
  uniform vec4 frame;
  uniform float k;
  uniform float mode;
  varying vec2 p;
  varying vec4 vLamp;
  varying vec4 vGlow;
  float visible(vec2 a,vec2 b){
    vec2 d=b-a; float len=length(d);
    int n=int(min(len*k*1.5,140.));
    float v=1.;
    for(int i=1;i<140;i++){
      if(i>=n)break;
      vec2 q=a+d*(float(i)/float(n));
      v*=1.-texture2D(occ,(q-frame.xy)/frame.zw).r;
      if(v<.01)return 0.;
    }
    return v;
  }
  void main(){
    vec2 axis=mod(vGlow.a,2.)>.5?vec2(0.,1.):vec2(1.,0.);
    float H=vLamp.y;
    vec3 e=vec3(0.);
    for(int s=-1;s<=1;s++){
      vec2 l=vLamp.xz+axis*float(s)*.5;
      vec2 r=l-p;
      float d2=dot(r,r)+H*H;
      float c=H/sqrt(d2);
      float fall=c*c*(vGlow.a>1.5?1.:c)/d2;   // ceiling panels throw a tighter pool than wall lamps
      float edge=1.-smoothstep(vLamp.w*.7,vLamp.w,length(r));
      e+=vGlow.rgb*fall*edge*visible(p,l)/3.;
    }
    float w=dot(e,vec3(.3,.59,.11));
    gl_FragColor=mode<.5?vec4(e,1.):vec4((vLamp.xz-p)*w,H*w,w);
  }`

const pass=`varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
const spread=`
  uniform sampler2D src,occ,albedo;
  uniform vec2 texel;
  uniform float stride,first;
  varying vec2 vUv;
  void main(){
    vec3 sum=vec3(0.); float wsum=0.;
    for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
      vec2 o=vec2(i,j)*stride*texel;
      float block=texture2D(occ,vUv+o*.5).r+texture2D(occ,vUv+o).r;
      float w=(1.-min(block,1.))*exp(-float(i*i+j*j)*.35);
      vec3 c=texture2D(src,vUv+o).rgb;
      if(first>.5)c*=texture2D(albedo,vUv+o).rgb;
      sum+=c*w; wsum+=w;
    }
    gl_FragColor=vec4(sum/max(wsum,1e-4),1.);
  }`

export function bakeLight(renderer,world,plan,floorColor){
  const frame=plan.frame
  const k=Math.min(4,2048/Math.max(frame.z,frame.w))
  const width=Math.round(frame.z*k),height=Math.round(frame.w*k)
  const occ=occupancy(world,frame,k,width,height)
  const albedo=albedoPlan(world,frame,k,width,height,floorColor)
  const target=()=>{
    const t=new THREE.WebGLRenderTarget(width,height,{type:THREE.HalfFloatType,depthBuffer:false})
    t.texture.magFilter=t.texture.minFilter=THREE.LinearFilter
    return t
  }
  const irradiance=target(),direction=target(),bounceA=target(),bounceB=target()

  const lamps=world.lamps
  const lampAttr=new Float32Array(lamps.length*4),glowAttr=new Float32Array(lamps.length*4)
  lamps.forEach((l,i)=>{
    let x=l.x,z=l.z
    if(l.mount){const a=l.turn*Math.PI/2;x+=Math.sin(a)*.4;z+=Math.cos(a)*.4}
    const [r,g,b,power]=tint(l.tint)
    const scale=l.mount?.55:1
    lampAttr.set([x,l.y,z,l.mount?7:10],i*4)
    glowAttr.set([r*power*scale,g*power*scale,b*power*scale,(l.axis==='x'?0:1)+(l.mount?2:0)],i*4)
  })
  const uniforms={occ:{value:occ},frame:{value:frame},k:{value:k},mode:{value:0}}
  const material=new THREE.ShaderMaterial({uniforms,vertexShader:quad,fragmentShader:direct,
    blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,
    depthTest:false,depthWrite:false})
  const camera=new THREE.Camera()
  // Splat lamps in chunks so one draw never runs long enough to stall the GPU.
  const chunk=400,scenes=[]
  for(let s=0;s<lamps.length;s+=chunk){
    const n=Math.min(chunk,lamps.length-s)
    const geo=new THREE.InstancedBufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3))
    geo.setIndex([0,1,2,0,2,3])
    geo.setAttribute('lamp',new THREE.InstancedBufferAttribute(lampAttr.slice(s*4,(s+n)*4),4))
    geo.setAttribute('glow',new THREE.InstancedBufferAttribute(glowAttr.slice(s*4,(s+n)*4),4))
    geo.instanceCount=n
    const mesh=new THREE.Mesh(geo,material)
    mesh.frustumCulled=false
    const scene=new THREE.Scene();scene.add(mesh);scenes.push(scene)
  }
  const prevTarget=renderer.getRenderTarget(),prevColor=renderer.getClearColor(new THREE.Color()),prevAlpha=renderer.getClearAlpha()
  const prevAuto=renderer.autoClear
  renderer.autoClear=false
  renderer.setClearColor(0x000000,0)
  for(const [rt,mode] of [[irradiance,0],[direction,1]]){
    uniforms.mode.value=mode
    renderer.setRenderTarget(rt);renderer.clear()
    for(const scene of scenes)renderer.render(scene,camera)
  }
  // Bounce: four widening blurs that never cross a wall.
  const blur=new THREE.ShaderMaterial({uniforms:{src:{value:null},occ:{value:occ},albedo:{value:albedo},
    texel:{value:new THREE.Vector2(1/width,1/height)},stride:{value:1},first:{value:1}},vertexShader:pass,fragmentShader:spread,
    depthTest:false,depthWrite:false})
  const full=new THREE.Mesh(new THREE.PlaneGeometry(2,2),blur)
  full.frustumCulled=false
  const blurScene=new THREE.Scene();blurScene.add(full)
  let src=irradiance,dst=bounceA
  for(const [i,stride] of [1,2,4,8].entries()){
    blur.uniforms.src.value=src.texture
    blur.uniforms.stride.value=stride
    blur.uniforms.first.value=i===0?1:0
    renderer.setRenderTarget(dst);renderer.render(blurScene,camera)
    src=dst;dst=dst===bounceA?bounceB:bounceA
  }
  renderer.autoClear=prevAuto
  renderer.setRenderTarget(prevTarget)
  renderer.setClearColor(prevColor,prevAlpha)
  for(const sc of scenes)sc.children[0].geometry.dispose()
  material.dispose();blur.dispose();full.geometry.dispose()
  ;(dst===bounceA?bounceA:bounceB).dispose()
  albedo.dispose()
  return {targets:{irradiance,direction,bounce:src},irradiance:irradiance.texture,direction:direction.texture,bounce:src.texture,occupancy:occ,frame,k,
    dispose(){irradiance.dispose();direction.dispose();src.dispose();occ.dispose()}}
}
